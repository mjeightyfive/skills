import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXECUTOR_PARTS,
  PLANNER_PARTS,
  QUOTA_CATEGORY,
  fetchLiveBench,
  formatSnapshot,
  latestRelease,
  quota,
  roleScore,
  validScore,
} from './livebench.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..');

export const CURSORBENCH_URL = 'https://cursor.com/cursorbench';
export const MODELS_BEGIN = (id) => `<!-- skills:models:${id}:begin -->`;
export const MODELS_END = (id) => `<!-- skills:models:${id}:end -->`;

const EFFORTS = [
  { key: 'extra-high', re: /\s+(Extra High|xhigh)$/i, label: 'Extra High' },
  { key: 'max', re: /\s+Max$/i, label: 'Max' },
  { key: 'high', re: /\s+High$/i, label: 'High' },
  { key: 'medium', re: /\s+Medium$/i, label: 'Medium' },
  { key: 'low', re: /\s+Low$/i, label: 'Low' },
  { key: 'minimal', re: /\s+Minimal$/i, label: 'Minimal' },
  { key: 'fast', re: /\s+Fast$/i, label: 'Fast' },
];

const EFFORT_LABELS = Object.fromEntries(EFFORTS.map(({ key, label }) => [key, label]));

const SLICE_FAMILIES = new Set(['opus', 'sonnet', 'haiku', 'sol', 'terra', 'luna', 'astra']);

const TIERS = ['deep', 'standard', 'mechanical'];

export function isSkillsCheckout(root = ROOT) {
  return existsSync(join(root, '.git')) && existsSync(join(root, 'data', 'models.json'));
}

export function loadPolicy(root = ROOT) {
  return JSON.parse(readFileSync(join(root, 'data', 'models.json'), 'utf8'));
}

export function loadSnapshot(root = ROOT) {
  const path = join(root, 'data', 'benchmarks.json');
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadLiveBench(root = ROOT) {
  const path = join(root, 'data', 'livebench.json');
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function decodeEntities(s) {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripVendorPrefix(name) {
  return name.replace(/^Claude\s+/i, '').trim();
}

export function parseModelName(raw) {
  let name = stripVendorPrefix(decodeEntities(raw));
  let effort = null;
  for (const { key, re } of EFFORTS) {
    const m = name.match(re);
    if (m) {
      effort = key;
      name = name.slice(0, m.index).trim();
      break;
    }
  }
  return { base: name, effort };
}

export function classifyFamily(base, policy) {
  for (const [id, meta] of Object.entries(policy.families)) {
    if (new RegExp(meta.match).test(base)) return id;
  }
  return null;
}

export function parseBenchId(text) {
  const m = text.match(/CursorBench\s+(\d+\.\d+)/i);
  return m ? `cursorbench-${m[1]}` : 'cursorbench';
}

function numberish(s) {
  if (s == null || s === '') return null;
  const n = Number(String(s).replace(/[$,%]/g, '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseLeaderboard(text, policy) {
  const seen = new Map();

  function add(rank, name, score, cost, tokens, steps) {
    const cleaned = stripVendorPrefix(decodeEntities(name));
    if (!cleaned || score == null) return;
    if (seen.has(cleaned)) return;
    const { base, effort } = parseModelName(cleaned);
    seen.set(cleaned, {
      rank,
      name: cleaned,
      family: classifyFamily(base, policy),
      effort,
      score,
      cost,
      tokens,
      steps,
    });
  }

  const mdRe =
    /^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([\d.]+)\s*%?\s*\|\s*\$?([\d.,]+)\s*\|\s*([\d,]+)\s*\|\s*([\d,]+)\s*\|/gm;
  for (const m of text.matchAll(mdRe)) {
    add(
      Number(m[1]),
      m[2],
      numberish(m[3]),
      numberish(m[4]),
      numberish(m[5]),
      numberish(m[6]),
    );
  }

  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  for (const row of text.matchAll(rowRe)) {
    const cells = [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) =>
      decodeEntities(cell[1].replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')),
    );
    const rank = numberish(cells[0]);
    if (!Number.isInteger(rank)) continue;
    add(rank, cells[1], numberish(cells[2]), numberish(cells[3]), numberish(cells[4]), numberish(cells[5]));
  }

  const rows = [...seen.values()].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  return { bench: parseBenchId(text), rows };
}

/** The version numbers in a model name, such as [6, 3] for "GPT-6.3 Astra High". */
export function modelVersion(name) {
  const m = parseModelName(name).base.match(/\d+(?:\.\d+)*/);
  return m ? m[0].split('.').map(Number) : [];
}

function compareVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/**
 * The best row of a family at an effort. With `newest`, only the newest version of the family
 * competes, so a new release replaces the old one even where it scores a little lower.
 */
export function pickRow(rows, family, effort, { newest = false } = {}) {
  let candidates = rows.filter((r) => r.family === family && (effort == null || r.effort === effort));
  if (!candidates.length) return null;
  if (newest) {
    const top = candidates.map((r) => modelVersion(r.name)).reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    candidates = candidates.filter((r) => compareVersions(modelVersion(r.name), top) === 0);
  }
  return candidates.slice().sort((a, b) => b.score - a.score || (a.rank ?? 0) - (b.rank ?? 0))[0];
}

function displayName(row, spec, fallback) {
  if (!row) return fallback ?? null;
  if (spec.display === 'base') return parseModelName(row.name).base;
  return row.name;
}

export function pair(snapshot, policy) {
  const rows = snapshot.rows ?? [];
  const roles = {};
  for (const [role, specs] of Object.entries(policy.roles)) {
    const byFamily = {};
    const names = [];
    for (const spec of specs) {
      if (policy.routing.onlyWhenAsked.includes(spec.family)) throw new Error(`role ${role} names ${spec.family}, which runs only when the author asks`);
      const level = effortOrder.indexOf(spec.effort);
      if (level < 0 || level > effortOrder.indexOf(policy.routing.maxEffort)) throw new Error(`role ${role} asks for ${spec.effort}, above maxEffort ${policy.routing.maxEffort}`);
      const row = pickRow(rows, spec.family, spec.effort, { newest: spec.newest === true });
      const name = displayName(row, spec, spec.fallback ? policy.fallbacks[spec.fallback] : null);
      if (!name) {
        throw new Error(`no ${spec.family}${spec.effort ? ` ${spec.effort}` : ''} row in snapshot (role ${role})`);
      }
      byFamily[spec.family] = name;
      names.push(name);
    }
    roles[role] = { ...byFamily, join: names.join(' · ') };
  }
  return roles;
}

export function joinNames(names) {
  return names.filter(Boolean).join(' · ');
}

const effortOrder = [null, 'low', 'medium', 'high', 'extra-high'];

function positive(value, where) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(where + ' must be positive and finite');
  return value;
}

// Match the entire versioned base. A suffix such as "None" is a different row.
function candidates(policy, livebench, board, warn) {
  const { minimumVersions, models } = policy.routing;
  const entries = new Map();
  for (const row of board.rows) {
    const { base, effort } = parseModelName(row.name);
    const family = classifyFamily(base, policy) ?? (base === 'Fable 5.2' ? 'fable' : null);
    if (!family || !effortOrder.includes(effort) || !effort) continue;
    const version = base.match(/\d+(?:\.\d+)*/)?.[0];
    const gpt = base.startsWith('GPT-');
    const label = family[0].toUpperCase() + family.slice(1);
    if (!version || base !== (gpt ? 'GPT-' + version + ' ' + label : label + ' ' + version)) continue;
    if (family !== 'fable' && (!minimumVersions[family] || compareVersions(modelVersion(base), modelVersion(minimumVersions[family])) < 0)) continue;
    const model = gpt ? base.toLowerCase().replace(' ', '-') : base;
    if (!entries.has(model)) entries.set(model, { model, family, rows: new Map() });
    const { rows } = entries.get(model);
    if (rows.has(effort)) throw new Error('Duplicate effort for ' + row.name);
    rows.set(effort, row);
  }
  for (const [family, version] of Object.entries(minimumVersions)) {
    const base = family[0].toUpperCase() + family.slice(1) + ' ' + version;
    const id = ['opus', 'sonnet', 'haiku'].includes(family) ? base : 'gpt-' + version + '-' + family;
    if (!models[id]) throw new Error(`routing model "${id}" has no entry in routing.models`);
  }
  function supported(id) {
    const match = /^(?:gpt-([\d.]+)-([a-z]+)|claude-([a-z]+)-([\d.]+))$/.exec(id);
    if (!match) return false;
    const minimum = minimumVersions[match[2] ?? match[3]];
    return minimum && compareVersions(modelVersion(match[1] ?? match[4]), modelVersion(minimum)) >= 0;
  }
  for (const [model, meta] of Object.entries(models)) {
    if (supported(meta.livebench) && !entries.has(model)) {
      throw new Error('Missing CursorBench rows for ' + model);
    }
  }
  const liveId = model => model.startsWith('gpt-') ? model : 'claude-' + model.toLowerCase().replace(' ', '-');
  const matched = new Set([...entries.keys()].map(liveId));
  for (const id of Object.keys(livebench.models)) {
    if (supported(id) && !matched.has(id)) warn('Incomplete candidate ' + id + ' needs CursorBench rows');
  }
  for (const [model, entry] of entries) {
    const id = liveId(model);
    if (!models[model]) {
      if (!livebench.models[id] || !entry.rows.has('high')) {
        warn('Incomplete candidate ' + model + ' needs LiveBench and CursorBench High');
        entries.delete(model);
        continue;
      }
      models[model] = { livebench: id, instructionFollowing: null };
      entry.discovered = true;
    }
    for (const row of entry.rows.values()) {
      if (!validScore(row.score)) throw new Error('Invalid score for ' + row.name);
      positive(row.cost, 'CursorBench cost for ' + row.name);
    }
  }
  return [...entries.values()];
}

function rank(a, b) {
  return b.score / b.quota - a.score / a.quota ||
    Number(Boolean(a.standIn)) - Number(Boolean(b.standIn)) ||
    b.score - a.score || a.quota - b.quota ||
    effortOrder.indexOf(a.effort) - effortOrder.indexOf(b.effort) ||
    (a.model < b.model ? -1 : a.model > b.model ? 1 : 0);
}

/**
 * Drop an older version of a family unless it is clearly cheaper than the newest one at the same
 * effort. LiveBench and CursorBench can disagree about cost, so the saving must hold in both.
 */
function dropOlderVersions(pool, saving) {
  // The tolerance keeps an exact saving, such as 0.45 against 0.60, from failing on rounding.
  const share = (1 - saving) * (1 + 1e-9);
  return pool.filter(old => {
    const newest = pool.filter(c => c.family === old.family && c.effort === old.effort)
      .reduce((a, b) => (compareVersions(modelVersion(a.model), modelVersion(b.model)) >= 0 ? a : b));
    if (newest.model === old.model) return true;
    return old.quota <= newest.quota * share && old.boardCost <= newest.boardCost * share;
  });
}

function choose(policy, livebench, entries, tier, list, rule, warn) {
  const { tool, fromAttempt, onlyWhenOut, role, model } = rule;
  const { tools, qualityFloor, maxEffort, onlyWhenAsked } = policy.routing;
  if (rule.askOnly !== undefined && rule.askOnly !== true) throw new Error('askOnly must be true or left out');
  if (role !== undefined && (list !== 'plan' || role !== 'review')) throw new Error('only a plan cell may say "review"');
  if (fromAttempt !== undefined && (list !== 'execute' || !Number.isSafeInteger(fromAttempt) || fromAttempt < 2)) throw new Error('invalid fromAttempt ' + fromAttempt);
  if (onlyWhenOut !== undefined && !Object.hasOwn(tools, onlyWhenOut)) throw new Error(`invalid onlyWhenOut "${onlyWhenOut}"`);
  if (rule.effort && !effortOrder.includes(rule.effort)) throw new Error(`"${rule.effort}" is not a known effort`);
  for (const effort of model ? [rule.effort] : rule.efforts ?? []) {
    if (effortOrder.indexOf(effort) > effortOrder.indexOf(maxEffort)) throw new Error(`${tier} ${list} asks for ${effort}, above maxEffort ${maxEffort}: a higher effort runs only when the author asks`);
  }
  const basis = list === 'plan' ? 'planner' : 'executor';
  if (model && (list !== 'plan' || !entries.some(e => e.model === model))) throw new Error(model + ' is not a listed ' + basis);
  if (!Object.hasOwn(tools, tool)) throw new Error(`unknown tool "${tool}"`);
  const all = [];
  for (const entry of entries) {
    if (!rule.askOnly && onlyWhenAsked.includes(entry.family)) continue;
    const isDefault = entry.family === rule.defaultFamily;
    if (model ? entry.model !== model : !isDefault && !rule.families.includes(entry.family)) continue;
    const base = roleNumbers(policy, livebench, entry.model, basis, tool);
    for (const effort of model ? [rule.effort] : isDefault ? [null] : rule.efforts) {
      if (!effortOrder.includes(effort) || (!effort && !isDefault)) throw new Error('Unknown effort ' + effort);
      let { score, quota } = base;
      // A default effort has no CursorBench row of its own, so its High row stands for it.
      const boardCost = (entry.rows.get(effort ?? 'high')?.cost ?? Infinity) / (policy.routing.models[entry.model].allowanceScale ?? 1);
      if (effort) {
        const row = entry.rows.get(effort);
        const high = entry.rows.get('high');
        if (!row || !high) {
          const message = 'Missing CursorBench ' + (!high ? 'high' : effort) + ' row for ' + entry.model;
          if (!entry.discovered) throw new Error(message);
          warn(message);
          continue;
        }
        score = (score + row.score) / 2;
        quota *= row.cost / high.cost;
      }
      positive(quota, entry.model + ' quota');
      if (!Number.isFinite(score / quota)) throw new Error('Invalid score for ' + entry.model);
      all.push({ model: entry.model, family: entry.family, tool, effort, score, quota, boardCost, standIn: base.standIn });
    }
  }
  const pool = dropOlderVersions(all, policy.routing.olderVersionSaving);
  if (!pool.length) throw new Error('No eligible ' + basis + ' for ' + tier + ' in ' + tool);
  const floor = tier === 'mechanical' || model ? -Infinity : qualityFloor * Math.max(...pool.map(c => c.score));
  const winner = pool.filter(c => c.score >= floor).sort(rank)[0];
  const use = tier[0].toUpperCase() + tier.slice(1) + (role ? ' plan review' : list === 'plan' ? ' plans' : ' steps');
  return { ...winner, role, fromAttempt, onlyWhenOut, askOnly: rule.askOnly === true, when: rule.when,
    use: use + (rule.when ? ', ' + rule.when : '') };
}

// Renderers share this resolved copy. The input policy stays reusable across refreshes.
const resolved = Symbol('resolved routing');
function resolvePolicy(policy, livebench, board, warn = () => {}) {
  if (policy[resolved]) return policy;
  livebench ??= loadLiveBench();
  board ??= loadSnapshot();
  const copy = structuredClone(policy);
  const routing = copy.routing;
  if (!routing || positive(routing.qualityFloor, 'qualityFloor') > 1) throw new Error('Invalid qualityFloor');
  if (typeof routing.olderVersionSaving !== 'number' || !(routing.olderVersionSaving >= 0 && routing.olderVersionSaving < 1)) throw new Error('Invalid olderVersionSaving');
  if (!Array.isArray(routing.onlyWhenAsked) || routing.onlyWhenAsked.some(f => f !== 'fable' && !policy.families[f])) throw new Error('Invalid onlyWhenAsked');
  if (!routing.maxEffort || !effortOrder.includes(routing.maxEffort)) throw new Error('Invalid maxEffort');
  const entries = candidates(copy, livebench, board, warn);
  routing.planners = [];
  routing.executors = [];
  for (const tier of TIERS) {
    const spec = routing.tiers[tier];
    if (!spec) throw new Error('no routing for tier ' + tier);
    for (const list of ['plan', 'execute']) {
      if (spec[list][0]?.askOnly) throw new Error(`the first ${tier} ${list} route cannot be askOnly: it is the default`);
      spec[list] = spec[list].map(rule => choose(copy, livebench, entries, tier, list, rule, warn));
      (list === 'plan' ? routing.planners : routing.executors).push(...spec[list]);
    }
    if (!spec.execute.length) throw new Error('routing tier ' + tier + ' has no executor');
  }
  copy[resolved] = true;
  return copy;
}

export function routingCells(policy, livebench, board) {
  const { routing } = resolvePolicy(policy, livebench, board);
  const render = entries => joinNames(entries.map(e =>
    e.model + (e.effort ? ' ' + EFFORT_LABELS[e.effort] : '') + ' (' + e.tool + (e.when ? ', ' + e.when : '') + ')'));
  return Object.fromEntries(TIERS.map(tier => {
    const { plan, execute } = routing.tiers[tier];
    return [tier, { plan: render(plan) || 'none: the plan is already written', execute: render(execute) }];
  }));
}

/** A hand-entered multiplier: 1 when left out, otherwise a finite number above 0, or it throws. */
function scale(value, where) {
  if (value === undefined) return 1;
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value > 0)) {
    throw new Error(`${where} must be a finite number above 0, not ${String(value)}`);
  }
  return value;
}

/**
 * A routed model's score in one role, and with a tool its quota, computed from the LiveBench
 * snapshot and the hand-entered instruction-following score. A model missing from
 * `routing.models` or from the snapshot throws, naming it.
 *
 * A model LiveBench has not scored yet may name a `standIn`: the LiveBench row of a close
 * model, used until its own row arrives, with `costScale` for its cost per task against that
 * row. `allowanceScale` says how many times the usage its API price buys the subscription
 * gives this model, so its quota is divided by it. `standIn` in the result names the row used.
 */
export function roleNumbers(policy, livebench, model, role, tool) {
  const routing = policy.routing;
  const meta = routing.models?.[model];
  if (!meta) throw new Error(`routing model "${model}" has no entry in routing.models`);
  if (!livebench) throw new Error('no data/livebench.json snapshot');
  const own = livebench.models?.[meta.livebench];
  const standIn = own ? null : meta.standIn ?? null;
  const row = own ?? (standIn ? livebench.models?.[standIn.livebench] : undefined);
  if (!row) {
    const alsoMissing = standIn ? `, nor its stand-in row "${standIn.livebench}"` : '';
    throw new Error(`routing model "${model}" has no LiveBench row "${meta.livebench}"${alsoMissing} in release ${livebench.release}`);
  }
  const configuredScale = scale(meta.standIn?.costScale, `routing.models "${model}" standIn.costScale`);
  const costScale = standIn ? configuredScale : 1;
  const allowance = scale(meta.allowanceScale, `routing.models "${model}" allowanceScale`);
  const score = roleScore(row[role], meta.instructionFollowing, { model, role });
  const used = standIn ? standIn.livebench : null;
  if (!tool) return { score, standIn: used };
  const dollars = row.perSuccess?.[QUOTA_CATEGORY[role]];
  if (dollars == null) throw new Error(`LiveBench has no ${QUOTA_CATEGORY[role]} cost for ${model}`);
  positive(dollars, 'LiveBench cost for ' + model);
  positive(routing.tools[tool].weeklyApiDollars, 'weekly allowance for ' + tool);
  return { score, standIn: used, quota: quota(dollars * costScale, routing.tools[tool].weeklyApiDollars * allowance) };
}

/**
 * One sentence per routed or comparison model that is scored from a stand-in row or has an
 * allowance scale, so a reader of the role table knows which numbers are provisional and why.
 */
export function routingNotes(policy, livebench, { comparison = true } = {}) {
  policy = resolvePolicy(policy, livebench);
  const routing = policy.routing;
  const seen = new Set();
  const notes = [];
  const compared = comparison ? routing.comparison.map((c) => ({ entry: { model: c.model }, role: 'planner' })) : [];
  for (const { entry, role } of [...routedRoles(routing), ...compared]) {
    if (seen.has(entry.model)) continue;
    seen.add(entry.model);
    const meta = routing.models?.[entry.model];
    const { standIn } = roleNumbers(policy, livebench, entry.model, role, entry.tool);
    if (standIn) {
      notes.push(
        `${entry.model} is provisional: LiveBench release ${livebench.release} has no row for it, so its scores use the ${standIn} row with its own instruction-following score, and its quota uses that row's cost times ${meta.standIn.costScale ?? 1}.`,
      );
    }
    if (meta?.allowanceScale !== undefined && entry.tool) {
      notes.push(
        `${routing.tools[entry.tool].subscription} gives ${entry.model} ${meta.allowanceScale} times the usage its API price buys, so its quota is divided by ${meta.allowanceScale}.`,
      );
    }
  }
  return notes;
}

/** A warning for each stand-in that LiveBench has since replaced with the model's own row. */
export function standInsReplaced(policy, livebench) {
  return Object.entries(policy.routing.models ?? {})
    .filter(([, meta]) => meta.standIn && livebench?.models?.[meta.livebench])
    .map(([model, meta]) => `${model} now has its own LiveBench row "${meta.livebench}": remove its standIn from routing.models in data/models.json, and check its place in the order.`);
}

const percent = n => Number(n.toFixed(4)) || n;

export const ROUTING_TABLE_FILE = 'skills/scope/references/routing.json';

/**
 * Every slot of the effort table as data, for the model picker: for each tier, the planners,
 * the plan reviewers and the executors, each with its tool, effort, the attempt it starts at,
 * and its cost per step from the role table. Built from the same cells as the tables, so the
 * picker can never name a model the tables do not.
 */
export function pickTable(policy, livebench, board) {
  const { routing } = resolvePolicy(policy, livebench, board);
  const tiers = {};
  for (const tier of TIERS) {
    const slots = { plan: [], review: [], execute: [] };
    for (const list of ['plan', 'execute']) {
      for (const cell of routing.tiers[tier][list] ?? []) {
        const { effort } = cell;
        slots[list === 'plan' ? (cell.role ?? 'plan') : 'execute'].push({
          model: cell.model,
          effort: cell.tool === 'Codex' && effort === 'extra-high' ? 'xhigh' : effort,
          effortLabel: effort == null ? null : EFFORT_LABELS[effort],
          tool: cell.tool,
          when: cell.when ?? null,
          fromAttempt: cell.fromAttempt ?? 1,
          onlyWhenOut: cell.onlyWhenOut ?? null,
          askOnly: cell.askOnly,
          provisional: Boolean(cell.standIn),
          score: cell.score,
          costPerStep: cell.quota,
        });
      }
    }
    tiers[tier] = slots;
  }
  const tools = Object.fromEntries(Object.entries(routing.tools).map(([name, t]) => [name, { subscription: t.subscription }]));
  return {
    _about: 'Generated by `skills-setup models` from data/models.json and both benchmark snapshots, like the tables in estimates.md. Do not edit. scripts/pick-model.mjs reads it. costPerStep is the role table quota: a share of one week of the tool subscription.',
    livebench: livebench.release,
    tools,
    tiers,
  };
}

export function renderPickTable(policy, livebench, board) {
  return `${JSON.stringify(pickTable(policy, livebench, board), null, 2)}\n`;
}

function roleRows(policy, role) {
  const routing = policy.routing;
  const list = role === 'Planner' ? routing.planners : routing.executors;
  const unit = role === 'Planner' ? 'per plan' : 'per coding step';
  return list.map((entry, i) => {
    const tool = `${entry.tool} (${routing.tools[entry.tool].subscription})`;
    const name = entry.model + (entry.effort ? ' ' + EFFORT_LABELS[entry.effort] : '');
    const { score, quota: share, standIn } = entry;
    const mark = (standIn ? ', provisional' : '') +
      (routing.models[entry.model].instructionFollowing == null ? ', without instruction following' : '');
    return `| ${role} | ${i + 1} | ${name} | ${tool} | ${entry.use} | ${score.toFixed(2)}${mark} | ${percent(share)}% ${unit} |`;
  });
}

export function renderRoleTable(policy, livebench, { comparison: withComparison = true } = {}) {
  policy = resolvePolicy(policy, livebench);
  const routing = policy.routing;
  const weekly = Object.values(routing.tools)
    .map((t) => `a week of ${t.subscription} is worth about $${t.weeklyApiDollars}`)
    .join(', and ');
  const comparison = routing.comparison
    .map((c) => {
      const planner = roleNumbers(policy, livebench, c.model, 'planner');
      const executor = roleNumbers(policy, livebench, c.model, 'executor').score;
      const mark = planner.standIn ? ', provisional' : '';
      return `${c.model} (${c.subscription}), planner ${planner.score.toFixed(1)}, executor ${executor.toFixed(1)}${mark}`;
    })
    .join('; ');
  const notes = routingNotes(policy, livebench, { comparison: withComparison });
  return [
    `Snapshot of ${livebench.fetchedAt}. Score averages the LiveBench role score and CursorBench at the selected effort. We estimate cost using the ratio of that effort’s price to High on the same model. Default effort uses the LiveBench score and cost directly. Quota is the share of one week's allowance that one successful task uses: at API prices, ${weekly}.`,
    '',
    '| Role | # | Model | Tool | Use when | Score | Quota |',
    '|---|---|---|---|---|---|---|',
    ...roleRows(policy, 'Planner'),
    ...roleRows(policy, 'Executor'),
    ...(notes.length ? ['', notes.join(' ')] : []),
    ...(withComparison ? ['', `Not on these subscriptions, for comparison only: ${comparison}.`] : []),
  ].join('\n');
}

export function renderImproveTable(picks, policy) {
  const lines = ['| Command | What | Run as |', '|---|---|---|'];
  for (const row of policy.improve) {
    lines.push(`| ${row.command} | ${row.what} | ${picks[row.role].join} |`);
  }
  return lines.join('\n');
}

export function renderEffortTable(policy, which) {
  const work = policy.effortWork[which];
  const cells = routingCells(policy);
  const row = (tier, label) => `| ${label} | ${work[tier]} | ${cells[tier].plan} | ${cells[tier].execute} |`;
  return [
    '| Tier | Work | Plan with | Execute with |',
    '|---|---|---|---|',
    row('deep', 'Deep'),
    row('standard', 'Standard'),
    row('mechanical', 'Mechanical'),
  ].join('\n');
}

export function renderProposingLine(policy) {
  const cells = routingCells(policy);
  return `Deep — plan: ${cells.deep.plan} · execute: ${cells.deep.execute}`;
}

export function renderModelsDoc(snapshot, picks, policy, livebench) {
  policy = resolvePolicy(policy, livebench, snapshot);
  const slice = (snapshot.rows ?? []).filter((r) => SLICE_FAMILIES.has(r.family));
  const lines = [
    '<!-- Generated by `skills-setup models`. Do not edit. -->',
    '',
    '# Model scores',
    '',
    `CursorBench snapshot from ${snapshot.source}, fetched ${snapshot.fetchedAt}, bench \`${snapshot.bench}\`.`,
    'CursorBench informs routing and the separate `/improve` pairing. Refresh with `node bin/cli.mjs models`.',
    '',
    '## Pairing used in the repo',
    '',
    '| Role | Used for | Models |',
    '|---|---|---|',
    `| Ceiling | \`/improve deep\` | ${picks.ceiling.join} |`,
    `| High | other \`/improve\` advisor commands | ${picks.high.join} |`,
    `| Medium | \`/improve review-plan\`, \`/improve reconcile\` | ${picks.medium.join} |`,
    '',
    '## Planners and executors',
    '',
    `The picker ranks eligible models by quality per percentage point of the week. Standard and Deep choices need at least ${policy.routing.qualityFloor * 100}% of the best quality in their pool. Mechanical work has no minimum. An older version of a model competes only when, at the same effort, it costs at least ${policy.routing.olderVersionSaving * 100}% less than the newest one on both LiveBench and CursorBench. No route goes above ${EFFORT_LABELS[policy.routing.maxEffort]} effort. ${policy.routing.onlyWhenAsked.map(f => f[0].toUpperCase() + f.slice(1)).join(' and ')} run only when the author asks for them by name. Claude planning and review use fixed routes. See [the policy](../data/models.json) and [LiveBench release ${livebench.release}](../data/livebench.json). The LiveBench planner score is the mean of LiveBench Delegated Operations, Long-Run Operations, Reasoning and Research, and BenchLM instruction following. The LiveBench executor score is the mean of LiveBench Coding, its Product, Data & Infrastructure part, Systems Engineering, Operations and Commerce Apps, Browser Sequential Planning, and instruction following. See \`${policy.routing.plan}\`.`,
    '',
    renderRoleTable(policy, livebench),
    '',
    'By tier:',
    '',
    renderEffortTable(policy, 'template'),
  ];
  lines.push(
    '',
    '## Leaderboard slice',
    '',
    'Opus, Sonnet, Haiku and GPT only. Every other family stays in',
    '[`data/benchmarks.json`](../data/benchmarks.json) and is not recommended.',
    '',
    '| Rank | Model | Score | Cost / task |',
    '|---|---|---|---|',
  );
  for (const r of slice) {
    const cost = r.cost == null ? '—' : `$${r.cost}`;
    lines.push(`| ${r.rank} | ${r.name} | ${r.score}% | ${cost} |`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function applyRegion(text, id, inner) {
  const begin = MODELS_BEGIN(id);
  const end = MODELS_END(id);
  const start = text.indexOf(begin);
  if (start === -1) throw new Error(`missing models region "${id}"`);
  const afterBegin = start + begin.length;
  const endIdx = text.indexOf(end, afterBegin);
  if (endIdx === -1) throw new Error(`unclosed models region "${id}"`);
  if (text[afterBegin] !== '\n') {
    return `${text.slice(0, afterBegin)}${inner.trim()}${text.slice(endIdx)}`;
  }
  const chunk = inner.endsWith('\n') ? inner : `${inner}\n`;
  return `${text.slice(0, afterBegin)}\n${chunk}${end}${text.slice(endIdx + end.length)}`;
}

export function applyRegions(text, regions) {
  let next = text;
  for (const [id, inner] of Object.entries(regions)) {
    next = applyRegion(next, id, inner);
  }
  return next;
}

function jsonField(value) {
  return value == null ? 'null' : JSON.stringify(value);
}

function formatCursorSnapshot(snapshot) {
  const rows = snapshot.rows
    .map(
      (row) =>
        `    { "rank": ${row.rank}, "name": ${jsonField(row.name)}, "family": ${jsonField(row.family)}, "effort": ${jsonField(row.effort)}, "score": ${jsonField(row.score)}, "cost": ${jsonField(row.cost)}, "tokens": ${jsonField(row.tokens)}, "steps": ${jsonField(row.steps)} }`,
    )
    .join(',\n');
  return `{
  "source": ${JSON.stringify(snapshot.source)},
  "fetchedAt": ${JSON.stringify(snapshot.fetchedAt)},
  "bench": ${JSON.stringify(snapshot.bench)},
  "rows": [
${rows}
  ]
}
`;
}

export async function fetchCursorBench(fetcher = fetch) {
  const res = await fetcher(CURSORBENCH_URL, {
    headers: { 'user-agent': 'mjeightyfive-skills', accept: 'text/html' },
  });
  if (!res.ok) throw new Error(`CursorBench ${res.status}`);
  return res.text();
}

export function snapshotFromPage(text, policy, fetchedAt = new Date().toISOString()) {
  const { bench, rows } = parseLeaderboard(text, policy);
  if (rows.length < 10) {
    throw new Error(`CursorBench table parsed to ${rows.length} rows; need at least 10`);
  }
  const pinned = [...new Set(Object.values(policy.roles).flat().filter((spec) => !spec.fallback).map((spec) => spec.family))];
  for (const family of pinned) {
    if (!rows.some((r) => r.family === family)) {
      throw new Error(`CursorBench parse missed family "${family}"`);
    }
  }
  // Pair before the caller saves the board, so a page that lacks a role's row cannot replace the
  // last board every role can use.
  pair({ rows }, policy);
  return {
    source: CURSORBENCH_URL,
    fetchedAt,
    bench,
    rows,
  };
}

const FILE_REGIONS = [
  {
    file: 'docs/improve.md',
    regions: (picks, policy) => ({
      'improve-runs': renderImproveTable(picks, policy),
      'role-high': picks.high.join,
      'role-medium': picks.medium.join,
      // A written plan runs on the effort table's Mechanical executors, not a CursorBench pick.
      'role-mechanical': routingCells(policy).mechanical.execute,
      'role-ceiling': picks.ceiling.join,
    }),
  },
  {
    file: 'docs/agents.md',
    regions: (picks, policy) => ({
      'effort-table': renderEffortTable(policy, 'agents'),
    }),
  },
  {
    // Read only when an estimate is made, so the tables cost nothing on other requests.
    // The work column comes from `effortWork.template` in data/models.json.
    file: 'skills/scope/references/estimates.md',
    regions: (picks, policy, livebench) => ({
      'proposing-line': renderProposingLine(policy),
      'effort-table': renderEffortTable(policy, 'template'),
      'role-table': renderRoleTable(policy, livebench, { comparison: false }),
    }),
  },
];

function writeFiles(pending) {
  const previous = new Map();
  try {
    for (const [path, text] of pending) {
      if (existsSync(path)) previous.set(path, readFileSync(path));
      writeFileSync(path, text);
    }
  } catch (error) {
    for (const [path, bytes] of previous) {
      if (!readFileSync(path).equals(bytes)) writeFileSync(path, bytes);
    }
    throw error;
  }
}

export function rewriteFiles(root, picks, policy, livebench, board, pending = new Map()) {
  policy = resolvePolicy(policy, livebench, board);
  const notes = [];
  for (const spec of FILE_REGIONS) {
    const path = join(root, spec.file);
    const previous = readFileSync(path, 'utf8');
    const next = applyRegions(previous, spec.regions(picks, policy, livebench));
    if (next !== previous) {
      pending.set(path, next);
      notes.push(spec.file);
    }
  }
  const tablePath = join(root, ROUTING_TABLE_FILE);
  const table = renderPickTable(policy, livebench);
  if (!existsSync(tablePath) || readFileSync(tablePath, 'utf8') !== table) {
    pending.set(tablePath, table);
    notes.push(ROUTING_TABLE_FILE);
  }
  writeFiles(pending);
  return notes;
}

const ROW_FIELDS = ['rank', 'name', 'family', 'effort', 'score', 'cost', 'tokens', 'steps'];

/**
 * The snapshot to keep after a fetch. A fetch that moves no row keeps the stored one, fetch
 * time included, so a refresh leaves nothing to commit unless a score changed.
 */
export function nextSnapshot(stored, fresh) {
  const key = (s) => JSON.stringify([s.bench, s.rows.map((row) => ROW_FIELDS.map((f) => row[f] ?? null))]);
  if (stored && key(stored) === key(fresh)) return { snapshot: stored, changed: false };
  return { snapshot: fresh, changed: true };
}

function routedRoles(routing) {
  return [
    ...routing.planners.map((entry) => ({ entry, role: 'planner' })),
    ...routing.executors.map((entry) => ({ entry, role: 'executor' })),
  ];
}

function tryNumbers(policy, livebench, model, role, tool) {
  try {
    return roleNumbers(policy, livebench, model, role, tool);
  } catch {
    return null;
  }
}

/**
 * One line per routed model and role, saying how its score and quota moved between two
 * LiveBench snapshots. These are the role scores before effort adjustments.
 */
export function liveBenchMoves(policy, before, after) {
  policy = resolvePolicy(policy, after);
  const show = (n, unit = '') => n == null ? 'none' : (n > 0 && n < 0.05 ? percent(n) : n.toFixed(1)) + unit;
  return routedRoles(policy.routing).map(({ entry, role }) => {
    const old = tryNumbers(policy, before, entry.model, role, entry.tool);
    const now = tryNumbers(policy, after, entry.model, role, entry.tool);
    return `${entry.model} ${role} ${show(old?.score)} → ${show(now?.score)}, quota ${show(old?.quota, '%')} → ${show(now?.quota, '%')}`;
  });
}

/**
 * LiveBench models outside `routing.models` whose mean of LiveBench parts beats the
 * lowest-scoring routed model in a role. BenchLM has no number for them yet, so the line says
 * the mean is without instruction following.
 */
export function liveBenchContenders(policy, livebench) {
  policy = resolvePolicy(policy, livebench);
  const routing = policy.routing;
  const known = new Set(Object.values(routing.models ?? {}).map((m) => m.livebench));
  const lines = [];
  for (const role of ['planner', 'executor']) {
    const routed = (role === 'planner' ? routing.planners : routing.executors)
      .map((entry) => ({ model: entry.model, score: tryNumbers(policy, livebench, entry.model, role)?.score }))
      .filter((r) => r.score != null);
    if (!routed.length) continue;
    const lowest = routed.reduce((low, r) => (r.score < low.score ? r : low));
    for (const [row, parts] of Object.entries(livebench.models)) {
      if (known.has(row) || parts[role].some((v) => typeof v !== 'number')) continue;
      const mean = roleScore(parts[role], null);
      if (mean > lowest.score) {
        lines.push(`${row} ${role} ${mean.toFixed(1)} without instruction following, above ${lowest.model} at ${lowest.score.toFixed(1)}`);
      }
    }
  }
  return lines;
}

const STALE_DAYS = 60;

/** A warning for each hand-entered source last entered more than 60 days before today. */
export function staleHandEntered(routing, today) {
  const warnings = [];
  for (const [source, date] of Object.entries(routing.handEntered ?? {})) {
    const days = (Date.parse(today) - Date.parse(date)) / 86_400_000;
    if (!(days > STALE_DAYS)) continue;
    const word = source.split(' ')[0];
    const url = (routing.sources ?? []).find((s) => s.startsWith(word))?.match(/\((https?:[^)]+)\)/)?.[1];
    warnings.push(
      `${source} was entered on ${date}, ${Math.floor(days)} days ago. Re-enter it by hand from ${url ?? 'its source'} and update routing.handEntered.`,
    );
  }
  return warnings;
}

async function refreshLiveBench({ stored, fetcher, release, today, log }) {
  const chosen = release ?? (await latestRelease(fetcher, today));
  if (stored && stored.release === chosen) {
    log.log(`· LiveBench ${chosen} unchanged since ${stored.fetchedAt}`);
    return stored;
  }
  return fetchLiveBench(fetcher, chosen, today);
}

export async function refreshModels({
  root = ROOT,
  fetchPage = true,
  fetcher = fetch,
  log = console,
  release,
  today = new Date().toISOString().slice(0, 10),
} = {}) {
  if (!isSkillsCheckout(root)) {
    throw new Error('models is source-repo only — run it from the skills git checkout');
  }
  const policy = loadPolicy(root);
  let snapshot = loadSnapshot(root);
  let livebench = loadLiveBench(root);
  const oldBoard = snapshot;
  const oldLive = livebench;
  let fetched = false;
  let failed = false;

  if (fetchPage) {
    try {
      livebench = await refreshLiveBench({ stored: livebench, fetcher, release, today, log });
    } catch (err) {
      if (!livebench) throw err;
      log.error(`error fetching LiveBench: ${err.message}`);
      log.error(`keeping last committed snapshot, release ${livebench.release}`);
      log.error('to pick a release by hand, pass --release <YYYYMMDD>');
      failed = true;
    }
  }
  for (const warning of staleHandEntered(policy.routing, today)) log.error(`warning: ${warning}`);
  for (const warning of standInsReplaced(policy, livebench)) log.error(`warning: ${warning}`);

  if (fetchPage) {
    try {
      const text = await fetchCursorBench(fetcher);
      const next = nextSnapshot(snapshot, snapshotFromPage(text, policy));
      fetched = true;
      if (next.changed) {
        log.log(`· fetched CursorBench ${next.snapshot.bench} (${next.snapshot.rows.length} rows)`);
      } else {
        log.log(`· CursorBench ${next.snapshot.bench} unchanged since ${next.snapshot.fetchedAt}`);
      }
      snapshot = next.snapshot;
    } catch (err) {
      if (!snapshot) throw err;
      log.error(`error fetching CursorBench: ${err.message}`);
      log.error('keeping last committed snapshot');
      failed = true;
    }
  }

  if (!snapshot) throw new Error('no benchmarks.json snapshot');
  if (!livebench) throw new Error('no livebench.json snapshot');
  const previous = { snapshot: oldBoard, livebench: oldLive, fetched, failed: true };
  if (failed) return previous;
  try {
    const warnings = new Set();
    const resolvedPolicy = resolvePolicy(policy, livebench, snapshot, message => warnings.add(message));
    for (const message of warnings) log.error('warning: ' + message);
    const picks = pair(snapshot, policy);
    const doc = renderModelsDoc(snapshot, picks, resolvedPolicy, livebench);
    const table = pickTable(resolvedPolicy, livebench);
    const path = join(root, ROUTING_TABLE_FILE);
    const before = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) :
      oldLive && oldBoard ? pickTable(policy, oldLive, oldBoard) : null;
    const show = c => c ? c.model + ' ' + (c.effort ?? 'default') + ', score ' + (c.score?.toFixed(2) ?? 'unknown') + ', quota ' + percent(c.costPerStep) + '%' : 'none';
    for (const [tier, slots] of Object.entries(table.tiers)) {
      for (const [role, choices] of Object.entries(slots)) {
        for (const choice of choices) {
          const old = before?.tiers?.[tier]?.[role]?.find(c => c.tool === choice.tool && c.fromAttempt === choice.fromAttempt);
          if (show(old) !== show(choice) || old?.score !== choice.score || old?.costPerStep !== choice.costPerStep) log.log(`  ${tier} ${role} ${choice.tool} attempt ${choice.fromAttempt}: ${show(old)} → ${show(choice)}`);
        }
      }
    }
    const pending = new Map([[join(root, 'docs', 'models.md'), doc]]);
    if (livebench !== oldLive) pending.set(join(root, 'data', 'livebench.json'), formatSnapshot(livebench));
    if (snapshot !== oldBoard) pending.set(join(root, 'data', 'benchmarks.json'), formatCursorSnapshot(snapshot));
    const releaseLines = livebench === oldLive ? [] : [
      `✓ LiveBench ${livebench.release} (${Object.keys(livebench.models).length} models)`,
      ...liveBenchMoves(resolvedPolicy, oldLive, livebench).map(line => '  ' + line),
      ...liveBenchContenders(resolvedPolicy, livebench).map(line => '  new: ' + line),
    ];
    const rewritten = rewriteFiles(root, picks, resolvedPolicy, livebench, snapshot, pending);
    for (const line of releaseLines) log.log(line);
    for (const file of rewritten) log.log(`✓ ${file} model regions`);
    if (!rewritten.length) log.log('· model regions already current');
    return { snapshot, livebench, picks, fetched, failed };
  } catch (err) {
    if (!fetchPage || !oldBoard || !oldLive) throw err;
    log.error(err.message + '. keeping last committed snapshots');
    return previous;
  }
}
