#!/usr/bin/env node
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, cpSync, lstatSync, readlinkSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePolicySections, syncAgentsMd, ROUTING_BEGIN, ROUTING_END } from './agents-md.mjs';
import { isSkillsCheckout, loadLiveBench, loadSnapshot, loadPolicy, pickTable, refreshModels } from './models.mjs';
import { runPick } from '../skills/scope/scripts/pick-model.mjs';
import { runCalibration } from './calibration.mjs';
import { readConsumers, updateProjects } from './consumers.mjs';
import { deadlineFromEnv, isOwnSource, staleAuditReport } from './stale-audits.mjs';
import { projectRulesReport } from './project-rules.mjs';
import { classifySkips, findSkips } from './installer-skips.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const CWD = process.cwd();
// Every npx call passes -y and needs no input. Closing its input keeps it from reading the rest
// of a `while read` loop's list, which would skip the projects after this one.
const NPX_OPTIONS = { stdio: ['ignore', 'inherit', 'inherit'], cwd: CWD };

/**
 * Runs npx with its input closed, as NPX_OPTIONS does, but copies its output to this process as
 * it arrives and also keeps it, so `update` can read what the installer printed. Resolves with
 * the output; rejects when npx cannot start or exits non-zero.
 */
function runNpxTee(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('npx', args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: CWD });
    const chunks = [];
    child.stdout.on('data', (chunk) => { process.stdout.write(chunk); chunks.push(chunk); });
    child.stderr.on('data', (chunk) => { process.stderr.write(chunk); chunks.push(chunk); });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) resolvePromise(Buffer.concat(chunks).toString('utf8'));
      else reject(new Error(`npx exited ${code ?? signal}`));
    });
  });
}

const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'skills.json'), 'utf8'));
const PROFILE_SOURCES = new Set(Object.values(MANIFEST.sources).map(({ repo }) => repo));

const c = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
};

function die(msg) {
  console.error(`${c.red('error')} ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------- manifest

/** Every `source/skill` a profile pulls in, following `extends`. */
export function resolveProfile(name, seen = new Set()) {
  const profile = MANIFEST.profiles[name];
  if (!profile) die(`unknown profile "${name}". Known: ${Object.keys(MANIFEST.profiles).join(', ')}`);
  if (seen.has(name)) return [];
  seen.add(name);
  const inherited = (profile.extends ?? []).flatMap((parent) => resolveProfile(parent, seen));
  return [...inherited, ...profile.skills];
}

/**
 * A skill is addressed by its declared `name:` on install, but by its directory
 * upstream. Those usually match; where they do not, the manifest maps them.
 */
function installName(source, skill) {
  return MANIFEST.sources[source]?.installNames?.[skill] ?? skill;
}

/** Group `source/skill` refs into one install per upstream repo. */
function groupBySource(refs) {
  const groups = new Map();
  for (const ref of refs) {
    const [source, skill] = ref.split('/');
    const meta = MANIFEST.sources[source];
    if (!meta) die(`"${ref}" names an unknown source "${source}"`);
    if (!groups.has(source)) groups.set(source, { repo: meta.repo, skills: [] });
    groups.get(source).skills.push(installName(source, skill));
  }
  return groups;
}

/**
 * What `update` installs and removes so a consumer matches its profile. A skill the
 * profile lists but the lockfile lacks is added. A skill from a source in the manifest is
 * removed when the profile omits it. A skill from an unlisted source stays.
 * A missing skill whose folder is already on disk is skipped, never overwritten: the
 * lockfile does not know it, so it may be the consumer's own.
 */
export function reconcile(lockSkills, refs, onDisk = new Set()) {
  const name = (ref) => installName(...ref.split('/'));
  const wanted = new Set(refs.map(name));
  const missing = refs.filter((ref) => !(name(ref) in lockSkills));
  const add = missing.filter((ref) => !onDisk.has(name(ref)));
  const skipped = missing.filter((ref) => onDisk.has(name(ref))).map(name);
  const remove = Object.entries(lockSkills)
    .filter(([n, entry]) => PROFILE_SOURCES.has(entry.source) && !wanted.has(n))
    .map(([n]) => n);
  return { add, remove, skipped };
}

/** The profile a consumer's AGENTS.md routing block records, or null when it records none. */
export function recordedProfile(agentsText) {
  return agentsText.match(/^Profile `([\w-]+)`\./m)?.[1] ?? null;
}

/** Everything the manifest has an opinion about, included or excluded. */
function declared() {
  const set = new Set(Object.keys(MANIFEST.exclude));
  for (const name of Object.keys(MANIFEST.profiles)) resolveProfile(name).forEach((r) => set.add(r));
  (MANIFEST.global?.skills ?? []).forEach((r) => set.add(r));
  return set;
}

// ---------------------------------------------------------------- install

function agentFlags(agents) {
  return agents.flatMap((a) => ['-a', a]);
}

function add(from, skills, { agents, global: isGlobal }) {
  const args = ['-y', 'skills@latest', 'add', from, ...skills.flatMap((s) => ['-s', s]), ...agentFlags(agents), '-y'];
  if (isGlobal) args.push('-g');
  execFileSync('npx', args, NPX_OPTIONS);
}

function install(groups, { agents, global: isGlobal, local }) {
  for (const [source, { repo, skills }] of groups) {
    console.log(`\n${c.cyan('→')} ${c.bold(source)} ${c.dim(repo)} ${c.dim(`(${skills.length})`)}`);

    // Own skills can come from this checkout, but the lockfile then records a
    // relative path that resolves on no other machine. Only for bootstrapping,
    // before the repo is pushed.
    if (source === 'mine' && local) {
      add(ROOT, skills, { agents, global: isGlobal });
      console.log(c.yellow('  bootstrap install — lockfile entry is machine-local until you re-run without --local'));
      continue;
    }

    try {
      add(repo, skills, { agents, global: isGlobal });
    } catch {
      if (source !== 'mine') {
        die(`installing from ${repo} failed. Re-run that one by hand:\n  npx skills add ${repo} ${skills.map((s) => `-s ${s}`).join(' ')}`);
      }
      console.log(c.yellow(`  ${repo} is not reachable — falling back to this checkout`));
      add(ROOT, skills, { agents, global: isGlobal });
      console.log(c.yellow('  push the repo, then re-run init to get a portable lockfile entry'));
    }
  }
}

// ---------------------------------------------------------------- routing block

/**
 * The dedup decisions are derived from the manifest, never hand-copied into a
 * project. Regenerated in place on every init and update.
 */
export function routingBlock(profileName) {
  const refs = resolveProfile(profileName);
  const installed = new Set(refs);
  const known = declared();
  const skillRefs = (text) => (text.match(/\b[a-z][\w-]*\/[\w-]+/g) ?? [])
    .filter((ref) => known.has(ref));
  const lines = [
    ROUTING_BEGIN,
    '',
    '## Installed skills',
    '',
    `Profile \`${profileName}\`. Generated from the skills manifest — edit there, not here.`,
    '',
    '### Who owns what',
    '',
  ];
  for (const rule of MANIFEST.routing) {
    const owners = skillRefs(rule.rule).filter((ref) => ref.startsWith(`${rule.owner}/`));
    if (owners.length && !owners.some((ref) => installed.has(ref))) continue;

    const passages = rule.rule.split(/(?<=\.) (?!(?:They share|Ignore its) )/);
    const text = passages.filter((part) => skillRefs(part).every((ref) => installed.has(ref))).join(' ');
    // A line whose owner has no skill here and that names no installed skill tells the agent nothing.
    if (!refs.some((ref) => ref.startsWith(`${rule.owner}/`)) && !skillRefs(text).length) continue;
    lines.push(`- **${rule.domain}** — ${MANIFEST.sources[rule.owner].label}. ${text}`);
  }
  lines.push('', `${refs.length} skills installed. Run \`skills-setup list\` to see them and the ones left out on purpose, with the reason for each.`, '', ROUTING_END);
  return lines.join('\n');
}

export function writeAgents(profileName) {
  const path = join(CWD, 'AGENTS.md');
  const template = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const previous = existsSync(path) ? readFileSync(path, 'utf8') : '# Agent instructions\n';
  const { body, notes, conflicts } = syncAgentsMd(previous, {
    sections: parsePolicySections(template),
    routing: routingBlock(profileName),
  });
  writeFileSync(path, body);
  for (const note of notes) {
    const local = note.includes('left alone');
    console.log(`${local ? c.dim('·') : c.green('✓')} AGENTS.md ${note}`);
  }
  console.log(`${c.green('✓')} AGENTS.md routing block`);
  for (const conflict of conflicts) {
    console.error(`${c.red('error')} AGENTS.md ${conflict}`);
  }
  if (conflicts.length) process.exitCode = 1;
}

// ---------------------------------------------------------------- template

function warnClaudeLink() {
  const claude = join(CWD, 'CLAUDE.md');
  if (!existsSync(claude)) {
    console.error(c.yellow('warn') + ' CLAUDE.md is missing, so Claude Code will not load AGENTS.md');
    return;
  }
  if (lstatSync(claude).isSymbolicLink()) {
    const target = readlinkSync(claude);
    if (target === 'AGENTS.md' || target.endsWith('/AGENTS.md')) return;
  } else if (readFileSync(claude, 'utf8').includes('@AGENTS.md')) {
    return;
  }
  console.error(c.yellow('warn') + ' CLAUDE.md does not import AGENTS.md (symlink or @AGENTS.md). Claude Code will not load the policy sections');
}

export function seedTemplate(cwd = CWD) {
  const pairs = [
    ['template/AGENTS.md', 'AGENTS.md'],
    ['template/claude/settings.json', '.claude/settings.json'],
    ['template/cursor/rules/engineering-policy.mdc', '.cursor/rules/engineering-policy.mdc'],
  ];
  for (const [from, to] of pairs) {
    const src = join(ROOT, from);
    const dest = join(cwd, to);
    if (!existsSync(src)) continue;
    if (existsSync(dest) && to === '.claude/settings.json') {
      applyTemplateSettings(cwd);
      continue;
    }
    if (existsSync(dest)) {
      console.log(`${c.dim('·')} ${to} ${c.dim('exists, left alone')}`);
      continue;
    }
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
    console.log(`${c.green('✓')} ${to}`);
  }

  // .gitignore is appended to rather than replaced — every project already has
  // one. Skipped when the project has already ruled on these paths, whichever
  // way it ruled.
  const snippet = join(ROOT, 'template/gitignore-snippet');
  const ignoreFile = join(cwd, '.gitignore');
  if (!existsSync(snippet)) return;
  const current = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '';
  if (current.includes('.claude/settings.json')) {
    console.log(`${c.dim('·')} .gitignore ${c.dim('already rules on .claude, left alone')}`);
    return;
  }
  writeFileSync(ignoreFile, `${current.trimEnd()}\n\n${readFileSync(snippet, 'utf8')}`);
  console.log(`${c.green('✓')} .gitignore ${c.dim('agent config block appended')}`);
}

// ---------------------------------------------------------------- settings file

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The parsed `.claude/settings.json` at `path`, or undefined when there is none. A file that holds
 * `null` comes back as null, so callers can report it. `outcome` ends the error.
 */
function readSettings(path, outcome) {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(`.claude/settings.json is not valid JSON, so ${outcome}. Fix the file, then run update again.`);
  }
}

/**
 * The template lists that reach a project which already has `.claude/settings.json`. Each one
 * only makes the project stricter. `permissions.allow` stays seed-only: adding to it would
 * loosen a project that removed an entry on purpose. `others` are the sibling lists where the
 * project may already have ruled on the same entry the other way.
 */
const MERGED_LISTS = [
  { path: ['permissions', 'deny'], others: ['allow', 'ask'] },
  { path: ['permissions', 'ask'], others: ['allow', 'deny'] },
  { path: ['sandbox', 'filesystem', 'denyWrite'], others: ['allowWrite'] },
];

/**
 * Add each entry of the template's merged lists that the project's settings lack, at the end of
 * its list. Nothing the project wrote is removed or moved. An entry the project already lists in
 * one of the sibling `others` lists stays there, because the project has ruled on it; it comes
 * back in `kept`. Throws, and changes nothing, when a list or its parent has the wrong type.
 */
export function mergeTemplateSettings(current, template, outcome = 'the template rules were not added') {
  const wrong = (path, kind) => new Error(`.claude/settings.json has a ${path.join('.')} that is not ${kind}, so ${outcome}. Fix the file, then run update again.`);
  if (!isObject(current)) throw new Error(`.claude/settings.json holds no object, so ${outcome}. Fix the file, then run update again.`);
  const lookup = (root, path) => path.reduce((node, key, i) => {
    if (node === undefined) return undefined;
    const value = node[key];
    if (value === undefined) return undefined;
    const last = i === path.length - 1;
    if (last ? !Array.isArray(value) : !isObject(value)) throw wrong(path.slice(0, i + 1), last ? 'a list' : 'an object');
    return value;
  }, root);

  const settings = structuredClone(current);
  const added = [];
  const kept = [];
  for (const { path, others } of MERGED_LISTS) {
    const wanted = lookup(template, path) ?? [];
    const list = path.at(-1);
    const have = lookup(settings, path) ?? [];
    const entries = [];
    for (const entry of wanted) {
      if (have.includes(entry) || entries.includes(entry)) continue;
      const project = others.find((other) => lookup(settings, [...path.slice(0, -1), other])?.includes(entry));
      if (project) {
        kept.push({ entry, template: list, project });
        continue;
      }
      entries.push(entry);
    }
    if (!entries.length) continue;
    let node = settings;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    node[list] = [...have, ...entries];
    added.push({ list, entries });
  }
  return { settings, added, kept };
}

/**
 * Add the template's missing deny, ask and sandbox write rules to the project's
 * `.claude/settings.json`. A missing file stays missing: `init` seeds it whole. The file is
 * rewritten only when an entry was added.
 */
export function syncTemplateSettings(cwd = CWD) {
  const path = join(cwd, '.claude', 'settings.json');
  const outcome = 'the template rules were not added';
  const current = readSettings(path, outcome);
  if (current === undefined) return { missing: true };
  const template = JSON.parse(readFileSync(join(ROOT, 'template/claude/settings.json'), 'utf8'));
  const { settings, added, kept } = mergeTemplateSettings(current, template, outcome);
  if (added.length) writeFileSync(path, `${JSON.stringify(settings, null, 2)}\n`);
  return { added, kept };
}

function applyTemplateSettings(cwd = CWD) {
  const label = { deny: 'deny', ask: 'ask', denyWrite: 'sandbox denyWrite' };
  try {
    const { missing, added, kept } = syncTemplateSettings(cwd);
    if (missing) {
      console.log(`${c.dim('·')} .claude/settings.json ${c.dim('is missing, so no template rules were added. init seeds it')}`);
      return;
    }
    if (added.length) {
      const counts = added.map(({ list, entries }) => `${entries.length} ${label[list]}`);
      const joined = counts.length > 1 ? `${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}` : counts[0];
      console.log(`${c.green('✓')} .claude/settings.json ${c.dim(`${joined} rules added from the template`)}`);
    } else {
      console.log(`${c.dim('·')} .claude/settings.json ${c.dim('has every template rule')}`);
    }
    for (const { entry, template, project } of kept) {
      console.log(`${c.dim('·')} .claude/settings.json ${c.dim(`keeps ${entry} under ${project}; the template has it under ${template}`)}`);
    }
  } catch (err) {
    console.error(`${c.red('error')} ${err.message}`);
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------- skill overrides

const HIDDEN = 'user-invocable-only';

/** Every `source/skill` the manifest installs but keeps out of the model's skill list. */
export function userInvokedRefs() {
  return Object.keys(MANIFEST.userInvoked ?? {});
}

/**
 * The `skillOverrides` a consumer's `.claude/settings.json` should hold for a profile. Claude
 * Code leaves a skill set to `user-invocable-only` out of the skill list it loads on every
 * request, and still runs it when someone types its name. The setting lives outside the skill
 * folder, so `npx skills update` cannot undo it. The manifest owns that one value for every
 * skill it declares: it is set on each marked skill the profile installs and removed from every
 * other declared skill. On a marked skill only `off`, which hides more, stays. Other entries for
 * unmarked or undeclared skills stay.
 */
export function skillOverrides(current, profileName) {
  const name = (ref) => installName(...ref.split('/'));
  const marked = new Set(userInvokedRefs());
  const wanted = new Set(resolveProfile(profileName).filter((ref) => marked.has(ref)).map(name));
  const known = new Set([...declared()].map(name));
  const next = {};
  for (const [skill, value] of Object.entries(current ?? {})) {
    if (value === HIDDEN && known.has(skill) && !wanted.has(skill)) continue;
    next[skill] = value;
  }
  for (const skill of wanted) {
    if (next[skill] !== 'off') next[skill] = HIDDEN;
  }
  return next;
}

/** Write the profile's `skillOverrides` into `.claude/settings.json`. Returns whether the file changed. */
export function writeSkillOverrides(profileName, cwd = CWD) {
  const path = join(cwd, '.claude', 'settings.json');
  const read = readSettings(path, 'skillOverrides was not written');
  const settings = read === undefined ? {} : read;
  if (!isObject(settings) || !(settings.skillOverrides == null || isObject(settings.skillOverrides))) {
    throw new Error('.claude/settings.json holds no object, or a skillOverrides that is not an object, so skillOverrides was not written. Fix the file, then run update again.');
  }
  const current = settings.skillOverrides ?? {};
  const next = skillOverrides(current, profileName);
  if (JSON.stringify(next) === JSON.stringify(current)) return false;
  if (Object.keys(next).length) settings.skillOverrides = next;
  else delete settings.skillOverrides;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(settings, null, 2)}\n`);
  return true;
}

function applySkillOverrides(profileName) {
  try {
    if (writeSkillOverrides(profileName)) {
      console.log(`${c.green('✓')} .claude/settings.json skillOverrides ${c.dim('(skills the manifest marks user-invoked)')}`);
    }
  } catch (err) {
    console.error(`${c.red('error')} ${err.message}`);
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------- overwrites

const OVERWRITE_FIELDS = { Find: 'find', Replace: 'replace', Add: 'add' };

/**
 * The overwrites in one skill's `OVERWRITES.md`. Each `## <id>` section has a `Why:` line, a
 * `File:` line with a path inside the skill, and then a `Find:` block and a `Replace:` block, or
 * one `Add:` block that holds a whole file. Each block is fenced with `~~~`. Text before the first
 * section and other lines inside a section are notes. Throws, naming the skill and the id, on a
 * section that breaks the format.
 */
export function parseOverwrites(text, skill) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let current = null;
  let label = null;
  const fail = (message) => {
    throw new Error(`${skill} overwrite ${current?.id ?? '(before the first section)'}: ${message}`);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^(~{3,})[^~]*$/);
    if (fence) {
      if (!current || !label) fail(`the block at line ${i + 1} has no Find:, Replace: or Add: line before it`);
      const close = new RegExp(`^~{${fence[1].length},}[ \\t]*$`);
      const start = i + 1;
      const body = [];
      for (i = start; i < lines.length && !close.test(lines[i]); i++) body.push(lines[i]);
      if (i === lines.length) fail(`the block at line ${start} is never closed`);
      if (current[OVERWRITE_FIELDS[label]] !== undefined) fail(`it has two ${label} blocks`);
      current[OVERWRITE_FIELDS[label]] = body.join('\n');
      label = null;
      continue;
    }
    if (label && line.trim()) fail(`${label}: is not followed by a ~~~ block`);
    const heading = line.match(/^## +(.+?)[ \t]*$/);
    if (heading) {
      current = { id: heading[1].replace(/`/g, '') };
      sections.push(current);
      continue;
    }
    const field = line.match(/^(Why|File|Find|Replace|Add):[ \t]*(.*?)[ \t]*$/);
    if (!field || !current) continue;
    const [, key, value] = field;
    if (key === 'Why') current.why = value;
    else if (key === 'File') current.file = value.replace(/`/g, '');
    else if (value) fail(`${key}: has text after it; its text goes in the ~~~ block below it`);
    else label = key;
  }
  if (label) fail(`${label}: is not followed by a ~~~ block`);

  const ids = new Set();
  for (const section of sections) {
    current = section;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(section.id)) fail('the id is not lower-case letters, digits and hyphens');
    if (ids.has(section.id)) fail('the id is used twice');
    ids.add(section.id);
    if (!section.why) fail('it has no Why: line');
    if (!section.file) fail('it has no File: line');
    const file = section.file;
    if (file.startsWith('/') || file.includes('\\') || posix.normalize(file) !== file || file.split('/').includes('..')) {
      fail(`File: ${file} is not a plain path inside the skill folder`);
    }
    if (section.add !== undefined) {
      if (section.find !== undefined || section.replace !== undefined) fail('it has an Add: block and a Find: or Replace: block');
      continue;
    }
    if (section.find === undefined || section.replace === undefined) fail('it needs a Find: block and a Replace: block, or one Add: block');
    if (!section.find) fail('its Find: block is empty');
    // When one text holds the other, an applied overwrite cannot be told apart from a published one.
    if (section.find.includes(section.replace) || section.replace.includes(section.find)) {
      fail('its Find: and Replace: texts contain one another');
    }
  }
  return sections.map(({ id, why, file, find, replace, add }) => (add === undefined ? { id, why, file, find, replace } : { id, why, file, add }));
}

const exists = (path) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

const emptyReport = () => ({ applied: [], present: [], skipped: [], warnings: [] });

/**
 * Whether `file` stays inside `folder`, a real path, once every link on the way is followed. A
 * file that does not exist yet is judged by the nearest folder above it that does. A broken link
 * counts as outside.
 */
function staysInside(folder, file) {
  let probe = file;
  while (!exists(probe)) probe = dirname(probe);
  try {
    const real = realpathSync(probe);
    return real === folder || real.startsWith(folder + sep);
  } catch {
    return false;
  }
}

/**
 * Apply parsed overwrites to one skill folder, whose real path is `folder`, adding what happened
 * to `report`. An overwrite already in place is skipped, so a second run changes nothing. A Find
 * text that is missing or appears twice, or a file that a link takes outside the folder, is
 * reported and left alone, and the others still apply.
 */
function applySkillOverwrites(folder, overwrites, skill, report) {
  for (const o of overwrites) {
    try {
      applyOne(folder, o, `${skill} overwrite ${o.id}`, report);
    } catch (err) {
      report.warnings.push(`${skill} overwrite ${o.id}: ${o.file} could not be read or written (${err.code ?? err.message}), so it was not applied`);
    }
  }
}

/** Apply one overwrite to the skill folder whose real path is `folder`. */
function applyOne(folder, o, name, report) {
  const file = join(folder, o.file);
  if (!staysInside(folder, file)) {
    report.warnings.push(`${name}: ${o.file} leads outside the skill folder through a link, so it was not applied`);
    return;
  }
  if (o.add !== undefined) {
    const content = `${o.add}\n`;
    if (!exists(file)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
      report.applied.push(name);
    } else if (readFileSync(file, 'utf8') === content) {
      report.present.push(name);
    } else {
      report.warnings.push(`${name}: ${o.file} already exists with other text, so it was left alone`);
    }
    return;
  }
  if (!existsSync(file)) {
    report.warnings.push(`${name}: ${o.file} is missing, so it was not applied`);
    return;
  }
  const text = readFileSync(file, 'utf8');
  const finds = text.split(o.find).length - 1;
  if (finds === 0 && text.includes(o.replace)) {
    report.present.push(name);
  } else if (finds === 1) {
    const at = text.indexOf(o.find);
    writeFileSync(file, text.slice(0, at) + o.replace + text.slice(at + o.find.length));
    report.applied.push(name);
  } else {
    const why = finds ? `appears ${finds} times in ${o.file}` : `is missing from ${o.file}`;
    report.warnings.push(`${name}: its Find text ${why}, so it was not applied`);
  }
}

/**
 * The real path of `.agents/skills/<skill>/` under `cwd`, or null when it, or `.agents/skills/`
 * itself, resolves elsewhere, such as through a link into a skills checkout or another project.
 */
function installedFolder(cwd, skill) {
  const parent = join(realpathSync(cwd), '.agents', 'skills');
  const real = realpathSync(join(cwd, '.agents', 'skills', skill));
  return dirname(real) === parent ? real : null;
}

/** The parsed overwrites a project keeps for one skill, or null when it keeps none. Throws on a broken file. */
function projectOverwrites(cwd, skill) {
  const source = join(cwd, '.agents', 'overwrites', skill, 'OVERWRITES.md');
  return existsSync(source) ? parseOverwrites(readFileSync(source, 'utf8'), skill) : null;
}

/**
 * Copy `template/overwrites/` to `.agents/overwrites/` under `cwd`, only when the project has no
 * `.agents/overwrites/` at all, so a project's own folder is never changed. A skills checkout,
 * the one the CLI runs from or any other, gets nothing: its skills are the published source.
 * Returns whether it copied.
 */
export function seedOverwrites(cwd = CWD, root = ROOT) {
  const seeds = join(root, 'template', 'overwrites');
  const dest = join(cwd, '.agents', 'overwrites');
  if (!existsSync(seeds) || exists(dest)) return false;
  if (realpathSync(cwd) === realpathSync(root) || isSkillsCheckout(cwd)) return false;
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(seeds, dest, { recursive: true });
  return true;
}

/**
 * Apply the overwrites a project keeps in `.agents/overwrites/<skill>/OVERWRITES.md` to its
 * installed `.agents/skills/<skill>/`. A skill the lockfile does not list may be the project's
 * own, and a skill folder that links outside `.agents/skills/` may be a skills checkout or
 * another project, so neither is touched. Returns what happened; prints nothing.
 */
export function applyOverwrites(cwd = CWD) {
  const report = emptyReport();
  const sources = join(cwd, '.agents', 'overwrites');
  if (!existsSync(sources)) return report;
  const lockPath = join(cwd, 'skills-lock.json');
  const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')).skills ?? {} : null;

  for (const skill of readdirSync(sources).sort()) {
    if (!existsSync(join(sources, skill, 'OVERWRITES.md'))) continue;
    const target = join(cwd, '.agents', 'skills', skill);
    if (!existsSync(target)) {
      report.skipped.push(`${skill}: has overwrites but is not installed, so they were not applied`);
      continue;
    }
    const real = installedFolder(cwd, skill);
    if (!real) {
      report.skipped.push(`${skill}: links to a folder outside .agents/skills, so it was left alone`);
      continue;
    }
    if (lock && !(skill in lock)) {
      report.skipped.push(`${skill}: not in skills-lock.json, so it may be the project's own, left alone`);
      continue;
    }
    let overwrites;
    try {
      overwrites = projectOverwrites(cwd, skill);
    } catch (err) {
      report.warnings.push(`${err.message}, so no overwrite of ${skill} was applied`);
      continue;
    }
    applySkillOverwrites(real, overwrites, skill, report);
  }
  return report;
}

function printOverwrites({ applied, present, skipped, warnings }, where) {
  for (const name of applied) console.log(`${c.green('✓')} ${where} ${name}`);
  if (present.length) console.log(`${c.dim('·')} ${where} ${c.dim(`${present.length} overwrites already in place`)}`);
  for (const line of skipped) console.log(`${c.dim('·')} ${where} ${c.dim(line)}`);
  for (const line of warnings) console.error(`${c.yellow('warn')} ${line}`);
}

function applyOverwritesStep() {
  let report;
  try {
    if (seedOverwrites()) {
      console.log(`${c.green('✓')} .agents/overwrites ${c.dim('seeded from the template; edit it to keep this project\'s changes to its skills')}`);
    }
    report = applyOverwrites();
  } catch (err) {
    console.error(`${c.yellow('warn')} overwrites were not applied: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  printOverwrites(report, '.agents/skills');
  // `update --all` judges each project by its exit code, so a failed overwrite must show there.
  if (report.warnings.length > 0) process.exitCode = 1;
}

// ---------------------------------------------------------------- bundle

/** Every link under `dir`, by path relative to it. */
function linksUnder(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return [path.slice(base.length + 1)];
    return stat.isDirectory() ? linksUnder(path, base) : [];
  });
}

/**
 * Write `<skill>.zip` to `outDir`, with the skill folder at its top: a copy of the installed
 * `.agents/skills/<skill>/` with the project's overwrites applied, for upload in the chat app. The
 * installed skill is left alone. Throws on a name that is not an installed skill.
 */
export function bundle(skill, outDir, cwd = CWD) {
  if (!skill || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(skill)) {
    throw new Error(`"${skill ?? ''}" is not a skill name. Usage: skills-setup bundle <skill> [--out <dir>]`);
  }
  const installed = join(cwd, '.agents', 'skills', skill);
  if (!existsSync(join(installed, 'SKILL.md'))) {
    throw new Error(`.agents/skills/${skill}/SKILL.md does not exist here. Run bundle in a project where ${skill} is installed.`);
  }
  const real = installedFolder(cwd, skill);
  if (!real) throw new Error(`.agents/skills/${skill} links to a folder outside .agents/skills, so no ZIP was written.`);
  // A link would carry the files it points to into the ZIP.
  const links = linksUnder(real);
  if (links.length) {
    throw new Error(`.agents/skills/${skill}/ holds links (${links.join(', ')}), so no ZIP was written. Replace each with the files it should hold.`);
  }
  const overwrites = projectOverwrites(cwd, skill);
  const out = resolve(cwd, outDir ?? tmpdir());
  const zip = join(out, `${skill}.zip`);
  const report = emptyReport();
  const stage = mkdtempSync(join(tmpdir(), 'skills-bundle-'));
  try {
    const copy = join(stage, skill);
    cpSync(real, copy, { recursive: true });
    if (overwrites) applySkillOverwrites(realpathSync(copy), overwrites, skill, report);
    mkdirSync(out, { recursive: true });
    // zip adds to an archive that exists, so an entry a removed overwrite added would stay.
    rmSync(zip, { force: true });
    try {
      execFileSync('zip', ['-r', '-q', '-X', zip, skill], { cwd: stage, stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (err) {
      if (err.code === 'ENOENT') throw new Error('the zip command is missing. Install it, then run bundle again.');
      throw new Error(`zip failed: ${String(err.stderr ?? err.message).trim()}`);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return { zip, report };
}

// ---------------------------------------------------------------- audit

// The token is read once per run, without blocking, so `signal` can stop the `gh` call as well.
let ghToken;
function githubToken(signal) {
  if (process.env.GITHUB_TOKEN) return Promise.resolve(process.env.GITHUB_TOKEN);
  ghToken ??= new Promise((resolve) => {
    const timeout = deadlineFromEnv(process.env, 'SKILLS_SETUP_GH_DEADLINE_MS', 5000);
    execFile('gh', ['auth', 'token'], { encoding: 'utf8', timeout, signal }, (err, stdout) => {
      // Unauthenticated is fine until the rate limit bites.
      resolve(err ? '' : stdout.trim());
    });
  });
  return ghToken;
}

// `signal` aborts the token read and the request, so a server that never answers cannot hold
// the process.
async function ghJson(path, { signal } = {}) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'mjeightyfive-skills' };
  const token = await githubToken(signal);
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, signal });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`);
  return res.json();
}

async function upstreamSkills(repo) {
  const { default_branch } = await ghJson(`/repos/${repo}`);
  const { tree } = await ghJson(`/repos/${repo}/git/trees/${default_branch}?recursive=1`);
  return tree
    .filter((n) => /^skills\/[^/]+\/SKILL\.md$/.test(n.path))
    .map((n) => n.path.split('/')[1]);
}

async function description(repo, skill) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/skills/${skill}/SKILL.md`);
  if (!res.ok) return '';
  const text = await res.text();
  const front = text.split(/^---$/m)[1] ?? '';
  const match = front.match(/^description:\s*([\s\S]*?)(?=^\w+:|$)/m);
  return (match?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
}

// ---------------------------------------------------------------- descriptions

/** One front-matter value: quotes removed, a folded or literal block joined into one line. */
function frontMatterValue(front, key) {
  const m = front.match(new RegExp(`^${key}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, 'm'));
  if (!m) return null;
  const value = m[1].replace(/^[|>][+-]?[ \t]*\n/, '').replace(/\s*\n\s*/g, ' ').trim();
  return value.replace(/^(["'])(.*)\1$/s, '$2');
}

/**
 * What a skill adds to the skill list Claude Code loads on every request: its name,
 * description and when_to_use, in characters. A skill with `disable-model-invocation: true`
 * is left out of that list, so it adds nothing.
 */
export function skillEntry(skillMd) {
  const front = skillMd.split(/^---\s*$/m)[1] ?? '';
  const invocable = !/^disable-model-invocation:[ \t]*true[ \t]*$/m.test(front);
  const chars = ['name', 'description', 'when_to_use']
    .map((key) => frontMatterValue(front, key))
    .filter((value) => value !== null)
    .join('\n').length;
  return { chars, invocable };
}

export const DESCRIPTIONS_FILE = 'data/skill-descriptions.json';

/** Every skill from another source that a profile or the global list installs. */
function upstreamRefs() {
  const refs = new Set(MANIFEST.global?.skills ?? []);
  for (const name of Object.keys(MANIFEST.profiles)) resolveProfile(name).forEach((r) => refs.add(r));
  return [...refs].filter((ref) => !ref.startsWith('mine/')).sort();
}

/**
 * Snapshot the description size of each upstream skill, read from the same public
 * repositories `audit` reads, so the session cost measure can count skills not in this checkout.
 */
async function descriptions() {
  const skills = {};
  for (const ref of upstreamRefs()) {
    const [source, skill] = ref.split('/');
    const repo = MANIFEST.sources[source]?.repo;
    if (!repo) die(`${ref}: no repo for source "${source}" in skills.json. Nothing was written.`);
    const url = `https://raw.githubusercontent.com/${repo}/HEAD/skills/${skill}/SKILL.md`;
    let res;
    try {
      res = await fetch(url);
    } catch (err) {
      die(`${ref}: could not reach ${url} (${err.cause?.code ?? err.message}). Nothing was written.`);
    }
    if (!res.ok) die(`${ref}: GitHub ${res.status} on ${url}. Nothing was written.`);
    skills[ref] = skillEntry(await res.text());
    console.log(`${c.green('✓')} ${ref} ${c.dim(`${skills[ref].chars} characters${skills[ref].invocable ? '' : ', user-invoked only'}`)}`);
  }
  const snapshot = {
    comment: 'Description size of each upstream skill, for scripts/session-cost.mjs. Refresh with `skills-setup descriptions`.',
    skills,
  };
  writeFileSync(join(ROOT, DESCRIPTIONS_FILE), `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`${c.green('✓')} ${DESCRIPTIONS_FILE}`);
}

/**
 * Drift, not versions. `skills update` already pulls new content; what it
 * cannot tell you is that an upstream grew a skill you have never ruled on.
 */
async function audit() {
  const known = declared();
  let drift = 0;
  let unread = 0;

  for (const [source, meta] of Object.entries(MANIFEST.sources)) {
    if (source === 'mine') continue;
    process.stdout.write(`${c.dim('checking')} ${meta.repo}… `);
    let upstream;
    try {
      upstream = await upstreamSkills(meta.repo);
    } catch (err) {
      console.log(c.red(err.message));
      unread++;
      continue;
    }
    const undeclared = upstream.filter((s) => !known.has(`${source}/${s}`));
    const vanished = [...known]
      .filter((r) => r.startsWith(`${source}/`))
      .map((r) => r.split('/')[1])
      .filter((s) => !upstream.includes(s));
    console.log(c.dim(`${upstream.length} skills`));

    for (const skill of undeclared) {
      drift++;
      const desc = await description(meta.repo, skill);
      console.log(`  ${c.yellow('new')} ${c.bold(`${source}/${skill}`)}`);
      if (desc) console.log(`      ${c.dim(desc)}`);
    }
    for (const skill of vanished) {
      drift++;
      console.log(`  ${c.red('gone')} ${c.bold(`${source}/${skill}`)} ${c.dim('— in the manifest, not upstream')}`);
    }
  }

  console.log();
  if (unread > 0) {
    // A source that could not be read may hold new skills, so there is no all-clear.
    console.log(c.red(`audit incomplete: ${unread} ${unread === 1 ? 'source' : 'sources'} could not be read`));
    process.exitCode = 1;
  }
  if (drift === 0) {
    if (unread === 0) console.log(`${c.green('✓')} every upstream skill is either installed or excluded on purpose.`);
  } else {
    console.log(
      `${c.yellow('!')} ${drift} undecided. Add each to a profile or to \`exclude\` with a reason in skills.json.`,
    );
    console.log(c.dim('  Nothing is installed until you do — the manifest is the whole decision.'));
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------- list

function list(profileName) {
  const refs = resolveProfile(profileName);
  const byTier = [...refs].sort((a, b) => {
    const ta = MANIFEST.sources[a.split('/')[0]].tier;
    const tb = MANIFEST.sources[b.split('/')[0]].tier;
    return ta - tb || a.localeCompare(b);
  });
  const marked = new Set(userInvokedRefs());
  console.log(`\n${c.bold(profileName)} ${c.dim(MANIFEST.profiles[profileName].description)}\n`);
  for (const ref of byTier) {
    const meta = MANIFEST.sources[ref.split('/')[0]];
    const invoked = marked.has(ref) ? '  user-invoked' : '';
    console.log(`  ${c.cyan(ref.padEnd(38))} ${c.dim(`tier ${meta.tier}  ${meta.label}${invoked}`)}`);
  }
  console.log(`\n${c.bold('excluded')}\n`);
  for (const [ref, meta] of Object.entries(MANIFEST.exclude)) {
    console.log(`  ${c.dim(ref.padEnd(38))} ${c.dim(meta.reason.split('.')[0])}`);
  }
  console.log();
}

// ---------------------------------------------------------------- main

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
}

const usage = `
${c.bold('skills-setup')} — one curated skill set across every project and every agent

  ${c.cyan('init')}    [--profile core] [--agents claude-code,cursor,codex] [--local]
          Install a profile here, seed the policy files, write routing and policy blocks.
  ${c.cyan('update')}  [--profile <name>]
          Pull newer upstream content, match the profile's skills from manifest sources,
          and regenerate routing and policy blocks. Without --profile, keep the
          profile AGENTS.md records.
          In this checkout, also refreshes CursorBench model names first.
  ${c.cyan('update --all')}
          Run update in every project listed in <data>/skills-consumers, one path:profile per
          line, one project at a time. A failed project does not stop the rest; the command
          prints pass or fail for each and exits non-zero if any failed.
  ${c.cyan('models')}
          Fetch CursorBench and the newest LiveBench release, then rewrite model names,
          scores and quotas in this repo (source checkout only). --offline skips the
          fetch. --release <YYYYMMDD> names the LiveBench release instead of the newest.
  ${c.cyan('models pick')} --tier <tier> --role plan|review|execute [--tool <tool>] [--attempt <n>] [--reading <file> --account <id> --estimate-high <percent> --reserve <percent>] [--json]
          Print the model, effort, tool and cost per step that the role tables give one
          step, or refuse with exit 1 and name the table's answer. Attempt 3 is a step
          that failed twice. Projects run .agents/skills/scope/scripts/pick-model.mjs.
  ${c.cyan('audit')}
          Report upstream skills the manifest has never ruled on.
  ${c.cyan('descriptions')}
          Snapshot the description size of each upstream skill for the session cost measure.
  ${c.cyan('list')}    [--profile core]
          Show what a profile resolves to, and what is excluded and why.
  ${c.cyan('rules')}
          Count the tokens of this project's own rules in AGENTS.md and CLAUDE.md, outside
          the generated blocks, and name the largest sections above the budget. Read-only.
  ${c.cyan('global')}
          Install the user-level skills once.
  ${c.cyan('bundle')}  <skill> [--out <dir>]
          Write <skill>.zip with this project's overwrites applied, for upload in the
          chat app. The default folder is the system temp folder.
  ${c.cyan('calibration')} [--file <data>/usage-calibration.jsonl]
          Check the usage log against the scope row format. Read-only.
  ${c.cyan('calibration add')} estimate|result --json '<row>' [--file ...]
          Validate one row, append it to the log, and print its id.
  ${c.cyan('calibration advise')} --tool <t> --model <m> --plan <p> [--file ...]
          Print how to scale usage and run-time estimates from measured samples.
  ${c.cyan('calibration savings')} [--file <path>]
          Report whole-task costs and matched policy comparisons. Read-only.

<data> is $SKILLS_DATA_DIR, or ~/.ai when that is unset or empty.

Profiles: ${Object.keys(MANIFEST.profiles).join(', ')}
`;

const PICK_USAGE = 'usage: skills-setup models pick --tier deep|standard|mechanical --role plan|review|execute [--tool <tool>] [--attempt <n>] [--reading <file> --account <id> --estimate-high <percent> --reserve <percent>] [--json]';

// npm installs the command as a link, so compare real paths: resolve() does not follow links.
const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (invokedDirectly) {
  const command = process.argv[2];
  const profile = arg('--profile', 'core');
  const agents = (arg('--agents') ?? MANIFEST.agents.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
  const local = process.argv.includes('--local');

  switch (command) {
    case 'init': {
      const hadAgents = existsSync(join(CWD, 'AGENTS.md'));
      const hadClaude = existsSync(join(CWD, 'CLAUDE.md'));
      if (!process.argv.includes('--profile')) {
        const profiles = Object.entries(MANIFEST.profiles).map(([name, { description }]) => `${name}: ${description}`);
        console.log(`Profiles: ${profiles.join(' ')}`);
      }
      console.log(`${c.bold('Installing')} profile ${c.cyan(profile)} for ${c.dim(agents.join(', '))}`);
      install(groupBySource(resolveProfile(profile)), { agents, local });
      console.log();
      applyOverwritesStep();
      seedTemplate();
      applySkillOverrides(profile);
      writeAgents(profile);
      if (!hadAgents && !hadClaude) {
        symlinkSync('AGENTS.md', join(CWD, 'CLAUDE.md'));
        console.log(c.green('✓') + ' CLAUDE.md → AGENTS.md');
      }
      warnClaudeLink();
      console.log(`\n${c.green('Done.')} ${c.dim('Commit skills-lock.json, .agents/skills and .agents/overwrites so the set is reproducible.')}`);
      break;
    }
    case 'update': {
      if (process.argv.includes('--all')) {
        for (const flag of ['--profile', '--agents', '--local']) {
          if (process.argv.includes(flag)) {
            die(`--all runs update with the profile on each line of skills-consumers and no other option, so ${flag} is not allowed. Drop ${flag}, or run update in that one project.`);
          }
        }
        let projects;
        try {
          projects = readConsumers({ profiles: Object.keys(MANIFEST.profiles) });
        } catch (err) {
          die(err.message);
        }
        const results = updateProjects(projects, {
          cli: fileURLToPath(import.meta.url),
          header: (dir, name) => `\n${c.bold('→')} ${dir} ${c.dim(`(${name})`)}`,
        });
        console.log(`\n${c.bold('Result')}`);
        for (const { dir, ok, reason } of results) {
          console.log(ok ? `${c.green('pass')}  ${dir}` : `${c.red('fail')}  ${dir} ${c.dim(`(${reason})`)}`);
        }
        const failed = results.filter(({ ok }) => !ok).length;
        const noun = results.length === 1 ? 'project' : 'projects';
        console.log(failed ? c.red(`${failed} of ${results.length} ${noun} failed.`) : c.green(`Updated ${results.length} ${noun}.`));
        if (failed) process.exitCode = 1;
        break;
      }
      // Without --profile, keep the profile this repository was set up with.
      const agentsPath = join(CWD, 'AGENTS.md');
      const recorded = existsSync(agentsPath) ? recordedProfile(readFileSync(agentsPath, 'utf8')) : null;
      const target = arg('--profile') ?? recorded ?? profile;
      const lockPath = join(CWD, 'skills-lock.json');
      if (!arg('--profile') && !recorded && existsSync(lockPath)) {
        die('AGENTS.md records no profile. Pass --profile <name> so update installs the right set.');
      }
      if (!process.argv.includes('--profile')) console.log(c.dim(`profile ${target}${recorded ? ', as AGENTS.md records' : ''}`));
      if (resolve(CWD) === ROOT && isSkillsCheckout()) {
        try {
          const result = await refreshModels();
          if (result.failed) die('CursorBench fetch failed; not continuing update');
        } catch (err) {
          die(err.message);
        }
      }
      // skills.sh does not scan a skill again when it changes, so the author's own skills are
      // updated without the audit, and their audits are printed below with their age.
      const ownRepo = MANIFEST.sources.mine?.repo;
      const readLockSkills = () => (existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')).skills ?? {} : {});
      const ownSkills = (lock) => Object.keys(lock).filter((name) => isOwnSource(lock[name], ownRepo));
      const lockBefore = readLockSkills();
      let changedOwn = [];
      let lockAfterOwn = lockBefore;
      let installerOutput = '';
      let ownRunSkips = [];
      try {
        if (ownSkills(lockBefore).length > 0) {
          // This run reads only the own source, so whatever it skips is an own skill.
          const ownOutput = await runNpxTee(['-y', 'skills@latest', 'update', '-p', '-y', '--source', ownRepo, '--bypass-audit']);
          ownRunSkips = findSkips(ownOutput).map((skip) => ({ ...skip, repo: skip.repo ?? ownRepo }));
          lockAfterOwn = readLockSkills();
          changedOwn = ownSkills(lockAfterOwn).filter((name) => lockAfterOwn[name].computedHash !== lockBefore[name]?.computedHash);
        }
        installerOutput = await runNpxTee(['-y', 'skills@latest', 'update', '-p', '-y']);
      } catch {
        die('`skills update` failed');
      }
      // The installer exits 0 even when it skips a skill it cannot read, and the project keeps the
      // old copy. A skip of an own skill fails this update at the end; a third-party one warns.
      const skips = classifySkips([...ownRunSkips, ...findSkips(installerOutput)], { lock: lockBefore, ownRepo });
      for (const { name, reason } of skips.other) {
        console.error(`${c.yellow('warn')} the installer skipped ${name}, a third-party skill: ${reason}. The old copy stays.`);
      }
      for (const { name, reason } of skips.own) {
        console.error(`${c.red('error')} the installer skipped ${name}, one of your own skills from ${ownRepo}: ${reason}. The old copy stays.`);
      }
      // The report never throws; the catch only keeps a fault in it from stopping the steps below.
      const auditReport = await staleAuditReport({
        repo: ownRepo,
        skills: changedOwn,
        lock: lockAfterOwn,
        fetchJson: async (url, signal) => {
          const res = await fetch(url, { signal });
          if (!res.ok) throw new Error(`${res.status} on ${url}`);
          return res.json();
        },
        ghJson: (path, signal) => ghJson(path, { signal }),
      }).catch(() => null);
      if (auditReport === null) {
        console.log(`\n${c.yellow('the audits of your own skills could not be read; check skills.sh')}`);
      } else if (auditReport.length > 0) {
        console.log(`\n${c.bold('Audits of your own skills')}`);
        for (const line of auditReport) console.log(`  ${line.includes(': current · ') ? c.red(line) : c.yellow(line)}`);
      }
      if (existsSync(lockPath)) {
        const lock = JSON.parse(readFileSync(lockPath, 'utf8')).skills ?? {};
        const skillsDir = join(CWD, '.agents', 'skills');
        const onDisk = new Set(existsSync(skillsDir) ? readdirSync(skillsDir) : []);
        const { add: missing, remove: stale, skipped } = reconcile(lock, resolveProfile(target), onDisk);
        if (skipped.length) console.log(c.yellow(`  left alone, on disk but not in skills-lock.json: ${skipped.join(', ')}`));
        if (missing.length) install(groupBySource(missing), { agents, local });
        if (stale.length) {
          for (const name of stale) {
            console.log(`${c.cyan('→')} removing ${name} ${c.dim(`(no longer in the ${target} profile)`)}`);
          }
          try {
            execFileSync('npx', ['-y', 'skills@latest', 'remove', ...stale, '-y'], NPX_OPTIONS);
          } catch {
            die(`removing ${stale.join(', ')} failed. Re-run it by hand, then run update again:\n  npx skills remove ${stale.join(' ')} -y`);
          }
        }
      }
      applyOverwritesStep();
      // After skillOverrides, so a file that write creates gets the rules in the same run.
      applySkillOverrides(target);
      applyTemplateSettings();
      writeAgents(target);
      warnClaudeLink();
      {
        const [summary, warning] = projectRulesReport(CWD);
        console.log(c.dim(summary));
        if (warning) console.error(c.yellow('warn') + ' ' + warning);
      }
      console.log(`\n${c.dim('Now run')} skills-setup audit ${c.dim('to catch skills upstream added since you last looked.')}`);
      if (skips.own.length) {
        const names = skips.own.map(({ name }) => name).join(', ');
        console.error(`${c.red('error')} update failed: the installer skipped ${names} from ${ownRepo}. Fix the skill there, push it, and run update again.`);
        process.exitCode = 1;
      }
      break;
    }
    case 'models': {
      if (process.argv[3] === 'pick') {
        if (!isSkillsCheckout()) {
          die('models pick reads data/ in the skills checkout. In a project, run node .agents/skills/scope/scripts/pick-model.mjs with the same options.');
        }
        let table;
        try {
          table = pickTable(loadPolicy(), loadLiveBench(), loadSnapshot());
        } catch (err) {
          die(err.message);
        }
        const { code, stdout, stderr } = runPick(table, process.argv.slice(4), PICK_USAGE);
        if (stdout) console.log(stdout);
        if (stderr) console.error(stderr);
        process.exitCode = code;
        break;
      }
      try {
        const release = arg('--release');
        if (process.argv.includes('--release') && !/^\d{8}$/.test(release ?? '')) {
          die('--release takes a LiveBench release date as YYYYMMDD, such as 20261106.');
        }
        const result = await refreshModels({ fetchPage: !process.argv.includes('--offline'), release });
        if (result.failed) process.exitCode = 1;
      } catch (err) {
        die(err.message);
      }
      break;
    }
    case 'global': {
      install(groupBySource(MANIFEST.global.skills), { agents, global: true });
      break;
    }
    case 'bundle': {
      let result;
      try {
        result = bundle(process.argv[3], arg('--out'));
      } catch (err) {
        die(err.message);
      }
      printOverwrites(result.report, 'bundle');
      if (result.report.warnings.length > 0) {
        rmSync(result.zip, { force: true });
        die(`${result.zip} was not written, because an overwrite failed. Fix the overwrite, then run bundle again.`);
      }
      console.log(`${c.green('✓')} ${result.zip}`);
      console.log('Upload it in the chat app under Settings > Capabilities, in the Skills section.');
      break;
    }
    case 'audit':
      await audit();
      break;
    case 'descriptions':
      await descriptions();
      break;
    case 'list': {
      // Like update: without --profile, show the profile this repository was set up with.
      const agentsPath = join(CWD, 'AGENTS.md');
      const recorded = existsSync(agentsPath) ? recordedProfile(readFileSync(agentsPath, 'utf8')) : null;
      list(arg('--profile') ?? recorded ?? 'core');
      break;
    }
    case 'rules':
      for (const line of projectRulesReport(CWD)) console.log(line);
      break;
    case 'calibration':
      runCalibration(process.argv.slice(3));
      break;
    default:
      console.log(usage);
      process.exit(command ? 1 : 0);
  }
}
