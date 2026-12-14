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

function routingModel(routing, role, model) {
  const list = role === 'plan' ? routing.planners : routing.executors;
  const entry = list.find((e) => e.model === model);
  if (!entry) throw new Error(`routing ${role} model "${model}" is not a listed ${role === 'plan' ? 'planner' : 'executor'}`);
  return entry;
}

function effortLabel(effort, where) {
  if (effort == null) return '';
  const label = EFFORT_LABELS[effort];
  if (!label) throw new Error(`${where} effort "${effort}" is not a known effort`);
  return ` ${label}`;
}

/**
 * The planner and executor cells for each tier, from `routing` in the policy.
 * A cell may name only a listed planner or executor, on a listed tool, at a known effort,
 * so a typo fails here rather than in a table.
 */
export function routingCells(policy) {
  const routing = policy.routing;
  if (!routing) throw new Error('no routing in policy');
  for (const entry of [...routing.planners, ...routing.executors]) {
    if (!routing.tools[entry.tool]) throw new Error(`routing model "${entry.model}" uses unknown tool "${entry.tool}"`);
    effortLabel(entry.effort, `routing ${entry.model}`);
  }
  const cells = {};
  for (const tier of TIERS) {
    const spec = routing.tiers?.[tier];
    if (!spec) throw new Error(`no routing for tier ${tier}`);
    const render = (role) =>
      (spec[role] ?? []).map((cell) => {
        const entry = routingModel(routing, role, cell.model);
        if (cell.role !== undefined && (role !== 'plan' || cell.role !== 'review')) {
          throw new Error(`routing ${tier} ${cell.model} has role "${cell.role}": only a plan cell may say "review"`);
        }
        if (cell.onlyWhenOut !== undefined && (role !== 'execute' || !routing.tools[cell.onlyWhenOut])) {
          throw new Error(`routing ${tier} ${cell.model} has onlyWhenOut "${cell.onlyWhenOut}": only an execute cell may have one, naming a listed tool`);
        }
        if (cell.fromAttempt !== undefined && (role !== 'execute' || !Number.isInteger(cell.fromAttempt) || cell.fromAttempt < 2)) {
          throw new Error(`routing ${tier} ${cell.model} has fromAttempt ${cell.fromAttempt}: only an execute cell may have one, a whole number from 2`);
        }
        const effort = effortLabel(cell.effort ?? entry.effort, `routing ${tier} ${cell.model}`);
        const note = cell.when ? `, ${cell.when}` : '';
        return `${entry.model}${effort} (${entry.tool}${note})`;
      });
    const plan = render('plan');
    const execute = render('execute');
    if (!execute.length) throw new Error(`routing tier ${tier} has no executor`);
    cells[tier] = { plan: plan.length ? joinNames(plan) : 'none: the plan is already written', execute: joinNames(execute) };
  }
  return cells;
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
  const costScale = standIn ? scale(standIn.costScale, `routing.models "${model}" standIn.costScale`) : 1;
  const allowance = scale(meta.allowanceScale, `routing.models "${model}" allowanceScale`);
  const score = roleScore(row[role], meta.instructionFollowing, { model, role });
  const used = standIn ? standIn.livebench : null;
  if (!tool) return { score, standIn: used };
  const dollars = row.perSuccess?.[QUOTA_CATEGORY[role]];
  if (dollars == null) throw new Error(`LiveBench has no ${QUOTA_CATEGORY[role]} cost for ${model}`);
  return { score, standIn: used, quota: quota(dollars * costScale, routing.tools[tool].weeklyApiDollars * allowance) };
}

/**
 * One sentence per routed or comparison model that is scored from a stand-in row or has an
 * allowance scale, so a reader of the role table knows which numbers are provisional and why.
 */
export function routingNotes(policy, livebench, { comparison = true } = {}) {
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

const round1 = (n) => Number(n.toFixed(1));

export const ROUTING_TABLE_FILE = 'skills/scope/references/routing.json';

/**
 * Every slot of the effort table as data, for the model picker: for each tier, the planners,
 * the plan reviewers and the executors, each with its tool, effort, the attempt it starts at,
 * and its cost per step from the role table. Built from the same cells as the tables, so the
 * picker can never name a model the tables do not.
 */
export function pickTable(policy, livebench) {
  routingCells(policy);
  const routing = policy.routing;
  const tiers = {};
  for (const tier of TIERS) {
    const slots = { plan: [], review: [], execute: [] };
    for (const list of ['plan', 'execute']) {
      for (const cell of routing.tiers[tier][list] ?? []) {
        const entry = routingModel(routing, list, cell.model);
        const effort = cell.effort ?? entry.effort ?? null;
        const { quota: share } = roleNumbers(policy, livebench, entry.model, list === 'plan' ? 'planner' : 'executor', entry.tool);
        slots[list === 'plan' ? (cell.role ?? 'plan') : 'execute'].push({
          model: entry.model,
          effort: entry.tool === 'Codex' && effort === 'extra-high' ? 'xhigh' : effort,
          effortLabel: effort == null ? null : EFFORT_LABELS[effort],
          tool: entry.tool,
          when: cell.when ?? null,
          fromAttempt: cell.fromAttempt ?? 1,
          onlyWhenOut: cell.onlyWhenOut ?? null,
          costPerStep: round1(share),
        });
      }
    }
    tiers[tier] = slots;
  }
  const tools = Object.fromEntries(Object.entries(routing.tools).map(([name, t]) => [name, { subscription: t.subscription }]));
  return {
    _about: 'Generated by `skills-setup models` from data/models.json and the LiveBench snapshot, like the tables in estimates.md. Do not edit. scripts/pick-model.mjs reads it. costPerStep is the role table quota: a share of one week of the tool subscription.',
    livebench: livebench.release,
    tools,
    tiers,
  };
}

export function renderPickTable(policy, livebench) {
  return `${JSON.stringify(pickTable(policy, livebench), null, 2)}\n`;
}

function roleRows(policy, livebench, role) {
  const routing = policy.routing;
  const list = role === 'Planner' ? routing.planners : routing.executors;
  const unit = role === 'Planner' ? 'per plan' : 'per coding step';
  return list.map((entry, i) => {
    const tool = `${entry.tool} (${routing.tools[entry.tool].subscription})`;
    const name = `${entry.model}${effortLabel(entry.effort, `routing ${entry.model}`)}`;
    const { score, quota: share, standIn } = roleNumbers(policy, livebench, entry.model, role.toLowerCase(), entry.tool);
    const mark = standIn ? ', provisional' : '';
    return `| ${role} | ${i + 1} | ${name} | ${tool} | ${entry.use} | ${score.toFixed(1)}${mark} | ${round1(share)}% ${unit} |`;
  });
}

export function renderRoleTable(policy, livebench, { comparison: withComparison = true } = {}) {
  const routing = policy.routing;
  routingCells(policy);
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
    `Snapshot of ${livebench.fetchedAt}. Plan with the first planner whose "use when" fits, then give each step to the first executor whose "use when" fits. Score is the mean of the benchmark tests for that role, measured at high effort or above; the effort shown is the one to run. Quota is the share of one week's allowance that one successful task uses: at API prices, ${weekly}.`,
    '',
    '| Role | # | Model | Tool | Use when | Score | Quota |',
    '|---|---|---|---|---|---|---|',
    ...roleRows(policy, livebench, 'Planner'),
    ...roleRows(policy, livebench, 'Executor'),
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
  const slice = (snapshot.rows ?? []).filter((r) => SLICE_FAMILIES.has(r.family));
  const lines = [
    '<!-- Generated by `skills-setup models`. Do not edit. -->',
    '',
    '# Model scores',
    '',
    `CursorBench snapshot from ${snapshot.source}, fetched ${snapshot.fetchedAt}, bench \`${snapshot.bench}\`.`,
    'CursorBench feeds only the `/improve` pairing below. Refresh with `node bin/cli.mjs models`.',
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
    `Ordered by hand under \`routing\` in [\`data/models.json\`](../data/models.json), not from CursorBench. The scores and quotas are computed from LiveBench release \`${livebench.release}\` in [\`data/livebench.json\`](../data/livebench.json), which \`models\` refreshes, and from the BenchLM instruction-following scores entered by hand in \`routing.models\`. The planner score is the mean of LiveBench Delegated Operations, Long-Run Operations, Reasoning and Research, and BenchLM instruction following. The executor score is the mean of LiveBench Coding, Hard Fixes, Systems Engineering, Operations and Commerce Apps, Browser Sequential Planning, and instruction following. Why each sits where it does: \`${policy.routing.plan}\`.`,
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

function writeSnapshot(path, snapshot) {
  const rows = snapshot.rows
    .map(
      (row) =>
        `    { "rank": ${row.rank}, "name": ${jsonField(row.name)}, "family": ${jsonField(row.family)}, "effort": ${jsonField(row.effort)}, "score": ${jsonField(row.score)}, "cost": ${jsonField(row.cost)}, "tokens": ${jsonField(row.tokens)}, "steps": ${jsonField(row.steps)} }`,
    )
    .join(',\n');
  writeFileSync(
    path,
    `{
  "source": ${JSON.stringify(snapshot.source)},
  "fetchedAt": ${JSON.stringify(snapshot.fetchedAt)},
  "bench": ${JSON.stringify(snapshot.bench)},
  "rows": [
${rows}
  ]
}
`,
  );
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

export function rewriteFiles(root, picks, policy, livebench) {
  const notes = [];
  for (const spec of FILE_REGIONS) {
    const path = join(root, spec.file);
    const previous = readFileSync(path, 'utf8');
    const next = applyRegions(previous, spec.regions(picks, policy, livebench));
    if (next !== previous) {
      writeFileSync(path, next);
      notes.push(spec.file);
    }
  }
  const tablePath = join(root, ROUTING_TABLE_FILE);
  const table = renderPickTable(policy, livebench);
  if (!existsSync(tablePath) || readFileSync(tablePath, 'utf8') !== table) {
    writeFileSync(tablePath, table);
    notes.push(ROUTING_TABLE_FILE);
  }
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
 * LiveBench snapshots. The order of the table does not change: the author decides that.
 */
export function liveBenchMoves(policy, before, after) {
  const show = (n, unit = '') => (n == null ? 'none' : `${n.toFixed(1)}${unit}`);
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

async function refreshLiveBench({ root, policy, stored, fetcher, release, today, log }) {
  const chosen = release ?? (await latestRelease(fetcher, today));
  if (stored && stored.release === chosen) {
    log.log(`· LiveBench ${chosen} unchanged since ${stored.fetchedAt}`);
    return stored;
  }
  const fresh = await fetchLiveBench(fetcher, chosen, today);
  // Score every routed model before writing, so a release that drops or renames one stops
  // here, naming it, and the committed snapshot stays beside the tables made from it.
  renderRoleTable(policy, fresh);
  writeFileSync(join(root, 'data', 'livebench.json'), formatSnapshot(fresh));
  log.log(`✓ LiveBench ${fresh.release} (${Object.keys(fresh.models).length} models)`);
  for (const line of liveBenchMoves(policy, stored, fresh)) log.log(`  ${line}`);
  for (const line of liveBenchContenders(policy, fresh)) log.log(`  new: ${line}`);
  return fresh;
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
  let fetched = false;
  let failed = false;

  if (fetchPage) {
    try {
      livebench = await refreshLiveBench({ root, policy, stored: livebench, fetcher, release, today, log });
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
        writeSnapshot(join(root, 'data', 'benchmarks.json'), next.snapshot);
        log.log(`✓ CursorBench ${next.snapshot.bench} (${next.snapshot.rows.length} rows)`);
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
  // Regenerated even after a failed fetch, so a LiveBench release written above never sits
  // beside tables computed from the one before it.
  const picks = pair(snapshot, policy);
  writeFileSync(join(root, 'docs', 'models.md'), renderModelsDoc(snapshot, picks, policy, livebench));
  const rewritten = rewriteFiles(root, picks, policy, livebench);
  for (const file of rewritten) log.log(`✓ ${file} model regions`);
  if (!rewritten.length) log.log('· model regions already current');
  return { snapshot, livebench, picks, fetched, failed };
}
