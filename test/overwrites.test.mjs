// A project keeps its own changes to installed skills in .agents/overwrites/<skill>/OVERWRITES.md.
// `init` and `update` apply them to .agents/skills/<skill>/, and `bundle` applies them to a ZIP
// of one skill for upload in the chat app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyOverwrites, parseOverwrites, seedOverwrites } from '../bin/cli.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin/cli.mjs');
const SEEDS = join(ROOT, 'template', 'overwrites');
const OWN_REPO = JSON.parse(readFileSync(join(ROOT, 'skills.json'), 'utf8')).sources.mine.repo;
const PUBLISHED = readdirSync(join(ROOT, 'skills')).filter((skill) => existsSync(join(ROOT, 'skills', skill, 'SKILL.md')));

const seededSkills = () => readdirSync(SEEDS).filter((skill) => existsSync(join(SEEDS, skill, 'OVERWRITES.md')));

function seedOverwritesList() {
  return seededSkills().flatMap((skill) =>
    parseOverwrites(readFileSync(join(SEEDS, skill, 'OVERWRITES.md'), 'utf8'), skill).map((o) => ({ skill, ...o })));
}

const count = (text, part) => text.split(part).length - 1;

function scratch(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A scratch project with a copy of every published skill, as `npx skills add` leaves it, and no overwrites. */
function project(t) {
  const dir = scratch(t, 'overwrites-');
  const skills = {};
  for (const skill of PUBLISHED) {
    cpSync(join(ROOT, 'skills', skill), join(dir, '.agents', 'skills', skill), { recursive: true });
    skills[skill] = { source: OWN_REPO };
  }
  writeFileSync(join(dir, 'skills-lock.json'), `${JSON.stringify({ version: 1, skills }, null, 2)}\n`);
  return dir;
}

/** Write the project's own OVERWRITES.md for one skill. */
function keep(dir, skill, text) {
  mkdirSync(join(dir, '.agents', 'overwrites', skill), { recursive: true });
  writeFileSync(join(dir, '.agents', 'overwrites', skill, 'OVERWRITES.md'), text);
}

const replaceSection = (id, file, find, replace) =>
  `## ${id}\n\nWhy: a test.\nFile: ${file}\n\nFind:\n\n~~~\n${find}\n~~~\n\nReplace:\n\n~~~\n${replace}\n~~~\n\n`;
const addSection = (id, file, text) => `## ${id}\n\nWhy: a test.\nFile: ${file}\n\nAdd:\n\n~~~\n${text}\n~~~\n\n`;

/** A line of a published file that appears in it exactly once, for a Find text. */
function uniqueLine(skill, file) {
  const text = readFileSync(join(ROOT, 'skills', skill, file), 'utf8');
  const line = text.split('\n').find((l) => l.trim().length > 30 && !l.includes('~~~') && count(text, l) === 1);
  assert.ok(line, `no unique line in skills/${skill}/${file}`);
  return line;
}

function fakeBin(dir) {
  const bin = join(dir, 'fake-bin');
  if (!existsSync(bin)) {
    mkdirSync(bin);
    writeFileSync(join(bin, 'npx'), '#!/bin/sh\nexit 0\n');
    chmodSync(join(bin, 'npx'), 0o755);
  }
  return bin;
}

// Run the CLI with a stand-in `npx` that does nothing, so no network is used.
function cli(dir, args, env = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${fakeBin(dir)}:${process.env.PATH}`, ...env },
  });
}

const update = (dir) => cli(dir, ['update', '--profile', 'core']);

/** Every file under `dir`, by relative path, with its text. */
function snapshot(dir, base = dir) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) Object.assign(out, snapshot(path, base));
    else out[relative(base, path)] = readFileSync(path, 'utf8');
  }
  return out;
}

const output = (run) => `${run.stdout}\n${run.stderr}`.split('\n');
const linesNaming = (run, id) => output(run).filter((line) => line.includes(`overwrite ${id}`));
const warnings = (run) => output(run).filter((line) => /warn.*overwrite/.test(line));

// ---------------------------------------------------------------- the seeds

test('every seed overwrite parses, its Find text appears exactly once in the published file, and its restored text is not published', () => {
  const list = seedOverwritesList();
  assert.ok(list.length > 0, 'no seed overwrites found');
  const problems = [];
  for (const o of list) {
    const where = `template/overwrites/${o.skill}/OVERWRITES.md ${o.id}`;
    const published = join(ROOT, 'skills', o.skill, o.file);
    if (o.add !== undefined) {
      if (existsSync(published)) problems.push(`${where}: adds skills/${o.skill}/${o.file}, which is published`);
      continue;
    }
    if (!existsSync(published)) {
      problems.push(`${where}: skills/${o.skill}/${o.file} does not exist`);
      continue;
    }
    const text = readFileSync(published, 'utf8');
    const finds = count(text, o.find);
    if (finds !== 1) problems.push(`${where}: its Find text appears ${finds} times in skills/${o.skill}/${o.file}`);
    if (text.includes(o.replace)) problems.push(`${where}: its Replace text is already in skills/${o.skill}/${o.file}`);
  }
  assert.deepEqual(problems, []);
});

test('update copies the seed overwrites into a project with no .agents/overwrites folder, and applies them', (t) => {
  const dir = project(t);

  const run = update(dir);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(snapshot(join(dir, '.agents', 'overwrites')), snapshot(SEEDS));
  for (const o of seedOverwritesList()) {
    const text = readFileSync(join(dir, '.agents', 'skills', o.skill, o.file), 'utf8');
    assert.ok(text.includes(o.replace), `${o.skill} ${o.id}: the Replace text is missing`);
    assert.ok(!text.includes(o.find), `${o.skill} ${o.id}: the Find text is still there`);
  }
  assert.deepEqual(warnings(run), []);
});

test('a second update leaves every installed skill and every overwrite file byte-identical', (t) => {
  const dir = project(t);
  const agents = join(dir, '.agents');
  const before = snapshot(agents);

  assert.equal(update(dir).status, 0);
  const first = snapshot(agents);
  const second = update(dir);

  assert.notDeepEqual(first, before, 'the first update changed nothing');
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(snapshot(agents), first);
  assert.deepEqual(warnings(second), []);
});

test('update never copies the seeds into a project that has a .agents/overwrites folder, even an empty one', (t) => {
  const dir = project(t);
  mkdirSync(join(dir, '.agents', 'overwrites'));
  const skills = snapshot(join(dir, '.agents', 'skills'));

  const run = update(dir);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(readdirSync(join(dir, '.agents', 'overwrites')), []);
  assert.deepEqual(snapshot(join(dir, '.agents', 'skills')), skills);
});

test('the seeds are never copied into the checkout the CLI runs from', (t) => {
  const root = scratch(t, 'overwrites-root-');
  mkdirSync(join(root, 'template', 'overwrites', 'demo'), { recursive: true });
  writeFileSync(join(root, 'template', 'overwrites', 'demo', 'OVERWRITES.md'), addSection('note', 'NOTE.md', 'a note'));

  assert.equal(seedOverwrites(root, root), false);
  assert.equal(existsSync(join(root, '.agents', 'overwrites')), false);

  const dir = scratch(t, 'overwrites-project-');
  assert.equal(seedOverwrites(dir, root), true);
  assert.deepEqual(snapshot(join(dir, '.agents', 'overwrites')), snapshot(join(root, 'template', 'overwrites')));
});

// ---------------------------------------------------------------- the project's own overwrites

test('a project with no .agents/overwrites folder is left unchanged', (t) => {
  const dir = project(t);
  const before = snapshot(dir);

  const report = applyOverwrites(dir);

  assert.deepEqual(snapshot(dir), before);
  assert.deepEqual(report, { applied: [], present: [], skipped: [], warnings: [] });
});

test('update applies the overwrites the project wrote, and only those', (t) => {
  const dir = project(t);
  const line = uniqueLine('drive', 'SKILL.md');
  keep(dir, 'drive', replaceSection('local-rule', 'SKILL.md', line, 'A rule this project wrote.')
    + addSection('local-notes', 'references/local-notes.md', 'Notes this project keeps.'));

  const run = update(dir);

  assert.equal(run.status, 0, run.stderr);
  const skill = readFileSync(join(dir, '.agents', 'skills', 'drive', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes('A rule this project wrote.'));
  assert.ok(!skill.includes(line));
  assert.equal(readFileSync(join(dir, '.agents', 'skills', 'drive', 'references', 'local-notes.md'), 'utf8'), 'Notes this project keeps.\n');
  assert.equal(readFileSync(join(dir, '.agents', 'skills', 'improve', 'SKILL.md'), 'utf8'),
    readFileSync(join(ROOT, 'skills', 'improve', 'SKILL.md'), 'utf8'), 'a seed was applied to a project with its own folder');
  assert.deepEqual(warnings(run), []);
});

test('a Find text that is missing prints one warning line naming the skill and the overwrite, and update exits 1', (t) => {
  const dir = project(t);
  const line = uniqueLine('drive', 'SKILL.md');
  keep(dir, 'drive', replaceSection('gone', 'SKILL.md', 'A passage the published skill does not have.', 'Anything.')
    + replaceSection('still-applies', 'SKILL.md', line, 'A rule this project wrote.'));
  const file = join(dir, '.agents', 'skills', 'drive', 'SKILL.md');

  const run = update(dir);

  assert.equal(run.status, 1, `a failed overwrite must fail update:\n${run.stdout}${run.stderr}`);
  assert.ok(existsSync(join(dir, 'AGENTS.md')), 'update stopped before the steps after the overwrites');
  const lines = linesNaming(run, 'gone');
  assert.equal(lines.length, 1, `expected one line, got:\n${lines.join('\n')}`);
  assert.match(lines[0], /warn/);
  assert.ok(lines[0].includes('drive'), 'the line does not name the skill');
  assert.ok(readFileSync(file, 'utf8').includes('A rule this project wrote.'), 'the run stopped before the next overwrite');
});

test('update exits 1 when the overwrites cannot be read at all', (t) => {
  const dir = project(t);
  mkdirSync(join(dir, '.agents'), { recursive: true });
  writeFileSync(join(dir, '.agents', 'overwrites'), 'a file where the folder should be\n');

  const run = update(dir);

  assert.equal(run.status, 1, `unread overwrites must fail update:\n${run.stdout}${run.stderr}`);
  assert.match(run.stderr, /overwrites were not applied/);
});

test('an overwrite whose File leaves the skill folder is refused', (t) => {
  const text = addSection('escape', '../other/SKILL.md', 'anything');
  assert.throws(() => parseOverwrites(text, 'improve'), /improve overwrite escape: .*File/);

  const dir = project(t);
  keep(dir, 'drive', addSection('escape', '../scope/ESCAPED.md', 'anything'));
  const run = update(dir);
  assert.equal(run.status, 1, 'a refused overwrite must fail update');
  assert.equal(existsSync(join(dir, '.agents', 'skills', 'scope', 'ESCAPED.md')), false);
  assert.equal(linesNaming(run, 'escape').length, 1);
});

test('an overwrite whose File reaches outside the skill folder through a link is refused', (t) => {
  const dir = project(t);
  const outside = scratch(t, 'overwrites-outside-');
  writeFileSync(join(outside, 'existing.md'), 'outside text\n');
  symlinkSync(outside, join(dir, '.agents', 'skills', 'drive', 'linked'));
  keep(dir, 'drive', addSection('through-link', 'linked/new.md', 'anything')
    + replaceSection('edit-through-link', 'linked/existing.md', 'outside text', 'changed'));

  const run = update(dir);

  assert.equal(run.status, 1, 'a refused overwrite must fail update');
  assert.deepEqual(readdirSync(outside), ['existing.md']);
  assert.equal(readFileSync(join(outside, 'existing.md'), 'utf8'), 'outside text\n');
  assert.equal(linesNaming(run, 'through-link').length, 1);
  assert.equal(linesNaming(run, 'edit-through-link').length, 1);
});

test('a skill folder that links into a skills checkout is left alone, and a copied one gets the overwrite', (t) => {
  const root = scratch(t, 'overwrites-root-');
  const dir = scratch(t, 'overwrites-project-');
  mkdirSync(join(root, 'skills', 'demo'), { recursive: true });
  writeFileSync(join(root, 'skills', 'demo', 'SKILL.md'), 'published\n');
  keep(dir, 'demo', replaceSection('restore', 'SKILL.md', 'published', 'restored'));
  mkdirSync(join(dir, '.agents', 'skills'), { recursive: true });
  symlinkSync(join(root, 'skills', 'demo'), join(dir, '.agents', 'skills', 'demo'));

  applyOverwrites(dir);
  assert.equal(readFileSync(join(root, 'skills', 'demo', 'SKILL.md'), 'utf8'), 'published\n');

  rmSync(join(dir, '.agents', 'skills', 'demo'));
  cpSync(join(root, 'skills', 'demo'), join(dir, '.agents', 'skills', 'demo'), { recursive: true });
  applyOverwrites(dir);
  assert.equal(readFileSync(join(dir, '.agents', 'skills', 'demo', 'SKILL.md'), 'utf8'), 'restored\n');
});

test('a skill folder that links outside the project\'s .agents/skills is left alone, whichever checkout it points into', (t) => {
  const dir = project(t);
  const outside = scratch(t, 'overwrites-outside-');
  cpSync(join(ROOT, 'skills', 'drive'), join(outside, 'drive'), { recursive: true });
  rmSync(join(dir, '.agents', 'skills', 'drive'), { recursive: true });
  symlinkSync(join(outside, 'drive'), join(dir, '.agents', 'skills', 'drive'));
  keep(dir, 'drive', addSection('note', 'NOTE.md', 'anything'));

  const run = update(dir);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(existsSync(join(outside, 'drive', 'NOTE.md')), false);
  assert.deepEqual(warnings(run), []);
});

test('the seeds are never copied into another skills checkout', (t) => {
  const checkout = scratch(t, 'overwrites-checkout-');
  mkdirSync(join(checkout, '.git'));
  mkdirSync(join(checkout, 'data'));
  writeFileSync(join(checkout, 'data', 'models.json'), '{}\n');

  assert.equal(seedOverwrites(checkout), false);
  assert.equal(existsSync(join(checkout, '.agents', 'overwrites')), false);
});

test('a skill the lockfile does not list is left alone', (t) => {
  const dir = project(t);
  const lockPath = join(dir, 'skills-lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  delete lock.skills.drive;
  writeFileSync(lockPath, JSON.stringify(lock));
  keep(dir, 'drive', addSection('note', 'NOTE.md', 'anything'));

  const report = applyOverwrites(dir);

  assert.equal(existsSync(join(dir, '.agents', 'skills', 'drive', 'NOTE.md')), false);
  assert.deepEqual(report.applied, []);
});

test('an overwrite whose File names a folder gets one warning, and the others still apply', (t) => {
  const dir = project(t);
  const line = uniqueLine('drive', 'SKILL.md');
  keep(dir, 'drive', replaceSection('folder', 'references', 'anything', 'something else')
    + replaceSection('still-applies', 'SKILL.md', line, 'A rule this project wrote.'));

  const run = update(dir);

  assert.equal(run.status, 1, 'a failed overwrite must fail update');
  assert.equal(linesNaming(run, 'folder').length, 1, output(run).join('\n'));
  assert.ok(readFileSync(join(dir, '.agents', 'skills', 'drive', 'SKILL.md'), 'utf8').includes('A rule this project wrote.'));
});

// ---------------------------------------------------------------- bundle

const unzip = (args) => spawnSync('unzip', args, { encoding: 'utf8' });

test('bundle writes a ZIP of one skill with the project\'s overwrites applied, and leaves the installed skill alone', (t) => {
  const dir = project(t);
  const out = scratch(t, 'overwrites-out-');
  cpSync(SEEDS, join(dir, '.agents', 'overwrites'), { recursive: true });
  const installed = snapshot(join(dir, '.agents', 'skills'));
  const [seed] = seedOverwritesList().filter((o) => o.skill === 'improve' && o.replace);

  const run = cli(dir, ['bundle', 'improve', '--out', out]);

  assert.equal(run.status, 0, run.stderr);
  const zip = join(out, 'improve.zip');
  assert.ok(run.stdout.includes(zip), `the output does not name ${zip}:\n${run.stdout}`);
  assert.match(run.stdout, /Settings > Capabilities/);
  const listing = unzip(['-l', zip]);
  assert.equal(listing.status, 0, listing.stderr);
  assert.match(listing.stdout, /\simprove\/SKILL\.md\n/);
  assert.match(listing.stdout, /\simprove\/references\/plan-template\.md\n/);
  const bundled = unzip(['-p', zip, `improve/${seed.file}`]).stdout;
  assert.ok(bundled.includes(seed.replace), 'the ZIP holds the published text');
  assert.ok(!bundled.includes(seed.find));
  assert.deepEqual(snapshot(join(dir, '.agents', 'skills')), installed);
});

test('bundle writes to the system temp folder without --out, and a second run leaves no stale entry', (t) => {
  const dir = project(t);
  const temp = scratch(t, 'overwrites-temp-');
  keep(dir, 'drive', addSection('local-notes', 'references/local-notes.md', 'Notes this project keeps.'));
  const zip = join(temp, 'drive.zip');

  const first = cli(dir, ['bundle', 'drive'], { TMPDIR: temp });
  assert.equal(first.status, 0, first.stderr);
  assert.match(unzip(['-l', zip]).stdout, /drive\/references\/local-notes\.md/);

  rmSync(join(dir, '.agents', 'overwrites', 'drive'), { recursive: true });
  const second = cli(dir, ['bundle', 'drive'], { TMPDIR: temp });
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(unzip(['-l', zip]).stdout, /local-notes/);
  assert.match(unzip(['-l', zip]).stdout, /\sdrive\/SKILL\.md\n/);
});

test('bundle writes no ZIP and exits 1 when an overwrite fails', (t) => {
  const dir = project(t);
  const out = scratch(t, 'overwrites-out-');
  keep(dir, 'drive', replaceSection('gone', 'SKILL.md', 'A passage the published skill does not have.', 'Anything.'));

  const run = cli(dir, ['bundle', 'drive', '--out', out]);

  assert.equal(run.status, 1, `a failed overwrite must fail bundle:\n${run.stdout}${run.stderr}`);
  assert.deepEqual(readdirSync(out), [], 'a ZIP without the overwrite was left behind');
  assert.equal(linesNaming(run, 'gone').length, 1, output(run).join('\n'));
  assert.match(run.stderr, /not written/);
});

test('bundle refuses a name that is not an installed skill, and writes nothing', (t) => {
  const dir = project(t);
  const base = scratch(t, 'overwrites-out-');
  const out = join(base, 'out');
  mkdirSync(out);
  for (const name of ['../skills/drive', '../drive', 'drive/scripts', 'not-installed', '']) {
    const run = cli(dir, ['bundle', ...(name ? [name] : []), '--out', out], { TMPDIR: base });
    assert.equal(run.status, 1, `${name}: ${run.stdout}${run.stderr}`);
    assert.deepEqual(readdirSync(base), ['out'], name);
    assert.deepEqual(readdirSync(out), [], name);
  }
});

test('bundle refuses a skill folder that holds a link, and writes nothing', (t) => {
  const dir = project(t);
  const outside = scratch(t, 'overwrites-outside-');
  const out = scratch(t, 'overwrites-out-');
  writeFileSync(join(outside, 'private.md'), 'outside text\n');
  symlinkSync(outside, join(dir, '.agents', 'skills', 'drive', 'linked'));

  const run = cli(dir, ['bundle', 'drive', '--out', out]);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /linked/);
  assert.deepEqual(readdirSync(out), []);
});

test('bundle refuses a skill folder that links outside the project\'s .agents/skills', (t) => {
  const dir = project(t);
  const outside = scratch(t, 'overwrites-outside-');
  const out = scratch(t, 'overwrites-out-');
  cpSync(join(ROOT, 'skills', 'drive'), join(outside, 'drive'), { recursive: true });
  rmSync(join(dir, '.agents', 'skills', 'drive'), { recursive: true });
  symlinkSync(join(outside, 'drive'), join(dir, '.agents', 'skills', 'drive'));

  const run = cli(dir, ['bundle', 'drive', '--out', out]);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /links to a folder outside \.agents\/skills/);
  assert.deepEqual(readdirSync(out), []);
});

test('a .agents/skills folder that is itself a link is left alone', (t) => {
  const dir = project(t);
  const outside = scratch(t, 'overwrites-outside-');
  cpSync(join(dir, '.agents', 'skills'), join(outside, 'skills'), { recursive: true });
  rmSync(join(dir, '.agents', 'skills'), { recursive: true });
  symlinkSync(join(outside, 'skills'), join(dir, '.agents', 'skills'));
  keep(dir, 'drive', addSection('note', 'NOTE.md', 'anything'));

  applyOverwrites(dir);

  assert.equal(existsSync(join(outside, 'skills', 'drive', 'NOTE.md')), false);
});
