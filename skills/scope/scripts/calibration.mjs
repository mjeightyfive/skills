// Checks, extends and reads back the usage log (<data>/usage-calibration.jsonl) in the
// CALIBRATION ROWS format of skills/scope/references/estimates.md. Appending a row is
// the only write: nothing here rewrites or reorders the log.

import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** $SKILLS_DATA_DIR, or ~/.ai when it is unset or empty. */
export function dataDir(env = process.env) {
  const dir = env.SKILLS_DATA_DIR;
  return dir && dir.trim() ? dir : join(homedir(), '.ai');
}

export const defaultLog = (env = process.env) => join(dataDir(env), 'usage-calibration.jsonl');

/** The closed key sets. Anything else an agent wants to record goes in note. */
export const ESTIMATE_KEYS = [
  'kind', 'id', 'date', 'repo', 'task', 'stage', 'tool', 'model', 'effort', 'limit', 'plan',
  'est_pct', 'est_min', 'basis', 'note',
];
export const RESULT_KEYS = [
  'kind', 'id', 'covers', 'date', 'tool', 'plan', 'limit', 'window_pct_before',
  'window_pct_after', 'cap_pct_before', 'cap_pct_after', 'duration_min', 'shared_account', 'note',
];

/** Published multiples of Pro. Only plans listed here convert into each other. */
export const PLAN_MULTIPLES = { pro: 1, 'max 5x': 5, 'max 20x': 20 };
export const MIN_SAMPLES = 3;
const ORPHAN_DAYS = 7;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isReading = (v) => isNumber(v) || v === 'unknown';
const planKey = (p) => String(p).trim().toLowerCase();

function rangeProblem(row, key) {
  const v = row[key];
  if (!Array.isArray(v) || v.length !== 3 || !v.every((n) => isNumber(n) && n >= 0)) {
    return `${key} must be [low, likely, high] numbers, got ${JSON.stringify(v)}`;
  }
  if (!(v[0] <= v[1] && v[1] <= v[2])) return `${key} must be ordered low <= likely <= high, got ${JSON.stringify(v)}`;
  return null;
}

/** Problems with an estimate or result row on its own; empty when it is valid. */
export function rowProblems(row) {
  const problems = [];
  if (row.kind !== 'estimate' && row.kind !== 'result') {
    return [`kind must be "estimate" or "result", got ${JSON.stringify(row.kind)}`];
  }
  const keys = row.kind === 'estimate' ? ESTIMATE_KEYS : RESULT_KEYS;
  const unknown = Object.keys(row).filter((k) => !keys.includes(k));
  if (unknown.length) problems.push(`unknown key ${unknown.join(', ')} (put anything else in note)`);
  const missing = keys.filter((k) => !(k in row));
  if (missing.length) problems.push(`missing ${missing.join(', ')}`);

  const text = row.kind === 'estimate'
    ? ['id', 'repo', 'task', 'stage', 'tool', 'model', 'effort', 'limit', 'plan', 'basis']
    : ['id', 'tool', 'plan', 'limit'];
  for (const k of text) if (k in row && !isText(row[k])) problems.push(`${k} must be a non-empty string`);
  if ('date' in row && !(typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date))) {
    problems.push(`date must be YYYY-MM-DD, got ${JSON.stringify(row.date)}`);
  }
  if ('note' in row && typeof row.note !== 'string') problems.push('note must be a string');

  if (row.kind === 'estimate') {
    for (const k of ['est_pct', 'est_min']) {
      const p = k in row && rangeProblem(row, k);
      if (p) problems.push(p);
    }
  } else {
    if ('covers' in row && !(Array.isArray(row.covers) && row.covers.length && row.covers.every(isText))) {
      problems.push('covers must be a non-empty list of estimate ids');
    }
    for (const k of ['window_pct_before', 'window_pct_after', 'cap_pct_before', 'cap_pct_after']) {
      if (k in row && !isReading(row[k])) problems.push(`${k} must be a number or "unknown", got ${JSON.stringify(row[k])}`);
    }
    if ('duration_min' in row && !(row.duration_min === 'unknown' || (isNumber(row.duration_min) && row.duration_min >= 0))) {
      problems.push(`duration_min must be minutes or "unknown", got ${JSON.stringify(row.duration_min)}`);
    }
    if ('shared_account' in row && typeof row.shared_account !== 'boolean') problems.push('shared_account must be true or false');
  }
  return problems;
}

const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/**
 * Classify every line, join results to estimates through covers, and compute samples.
 * A usage sample is one result: the summed likely est_pct of what it covers against
 * window_pct_after - window_pct_before. A time sample is the same with est_min and duration_min.
 */
export function checkLog(text, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const result = { total: 0, legacy: 0, estimates: [], results: [], samples: [], timeSamples: [], orphans: [], errors: [] };
  const estimates = new Map();
  const resultIds = new Set();

  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    result.total++;
    const lineNo = i + 1;
    let row;
    try {
      row = JSON.parse(line);
    } catch (err) {
      result.errors.push({ line: lineNo, problems: [`not JSON: ${err.message}`] });
      return;
    }
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      result.errors.push({ line: lineNo, problems: ['not a JSON object'] });
      return;
    }
    if (!('kind' in row)) {
      result.legacy++;
      return;
    }
    const problems = rowProblems(row);
    if (!problems.length) {
      const ids = row.kind === 'estimate' ? estimates : resultIds;
      if (ids.has(row.id)) problems.push(`duplicate ${row.kind} id ${row.id}`);
    }
    if (problems.length) {
      result.errors.push({ line: lineNo, problems });
      return;
    }
    if (row.kind === 'estimate') {
      estimates.set(row.id, { line: lineNo, row });
      result.estimates.push({ line: lineNo, row });
    } else {
      resultIds.add(row.id);
      result.results.push({ line: lineNo, row });
    }
  });

  const covered = new Set();
  const good = [];
  for (const entry of result.results) {
    const { row } = entry;
    const problems = [];
    const missing = row.covers.filter((id) => !estimates.has(id));
    if (missing.length) problems.push(`covers ${missing.join(', ')}, which no estimate row has`);
    const twice = row.covers.filter((id) => covered.has(id));
    if (twice.length) problems.push(`covers ${twice.join(', ')}, already covered by an earlier result`);
    const covers = row.covers.filter((id) => estimates.has(id)).map((id) => estimates.get(id).row);
    const groups = new Set(covers.map((e) => `${e.tool}\n${e.model}\n${planKey(e.plan)}`));
    if (groups.size > 1) problems.push('covers estimates from different tools, models or plans');
    if (covers.some((e) => e.tool !== row.tool || planKey(e.plan) !== planKey(row.plan))) {
      problems.push('tool and plan must match the estimates it covers');
    }
    if (problems.length) {
      result.errors.push({ line: entry.line, problems });
      continue;
    }
    for (const id of row.covers) covered.add(id);
    good.push({ ...entry, covers });
  }
  result.errors.sort((a, b) => a.line - b.line);
  result.results = good;

  for (const { line, row, covers } of good) {
    const { tool, model, plan } = covers[0];
    const before = row.window_pct_before;
    const after = row.window_pct_after;
    // after < before means the window reset mid-stage: valid, but not a sample.
    if (isNumber(before) && isNumber(after) && after >= before) {
      const actual = after - before;
      // 0 is below the reading's resolution, and another session on the account pollutes it.
      const inRatio = actual > 0 && !row.shared_account;
      const likely = covers.reduce((s, e) => s + e.est_pct[1], 0);
      result.samples.push({ line, tool, model, plan, actual, likely, inRatio });
    }
    if (isNumber(row.duration_min)) {
      const likely = covers.reduce((s, e) => s + e.est_min[1], 0);
      result.timeSamples.push({ line, tool, model, actual: row.duration_min, likely });
    }
  }

  for (const [id, { line, row }] of estimates) {
    if (!covered.has(id) && daysBetween(row.date, today) > ORPHAN_DAYS) result.orphans.push({ line, id });
  }
  return result;
}

/** Summed actual over summed likely, so one tiny estimate cannot dominate. */
function ratioOf(samples) {
  const likely = samples.reduce((s, x) => s + x.likely, 0);
  return likely > 0 ? samples.reduce((s, x) => s + x.actual, 0) / likely : null;
}

/** Usage line for one tool, model and plan, converting other plans by their multiples if needed. */
export function adviseUsage(result, { tool, model, plan }) {
  const mine = result.samples.filter((s) => s.inRatio && s.tool === tool && s.model === model);
  const direct = mine.filter((s) => planKey(s.plan) === planKey(plan));
  if (direct.length >= MIN_SAMPLES && ratioOf(direct) !== null) {
    return `scale estimates by ${ratioOf(direct).toFixed(2)} (${direct.length} samples, ${plan}, measured)`;
  }
  let have = direct.length;
  const target = PLAN_MULTIPLES[planKey(plan)];
  if (target) {
    const scaled = mine
      .filter((s) => PLAN_MULTIPLES[planKey(s.plan)])
      .map((s) => {
        const f = PLAN_MULTIPLES[planKey(s.plan)] / target;
        return { actual: s.actual * f, likely: s.likely * f };
      });
    if (scaled.length >= MIN_SAMPLES && ratioOf(scaled) !== null) {
      return `scale estimates by ${ratioOf(scaled).toFixed(2)} (${scaled.length} samples, ${plan}, scaled)`;
    }
    have = scaled.length;
  }
  return `too few samples (${have} of ${MIN_SAMPLES}): estimate as a guess and say so in basis`;
}

/** Time line for one tool and model. Minutes do not depend on the plan. */
export function adviseTime(result, { tool, model }) {
  const mine = result.timeSamples.filter((s) => s.tool === tool && s.model === model);
  if (mine.length >= MIN_SAMPLES && ratioOf(mine) !== null) {
    return `scale time estimates by ${ratioOf(mine).toFixed(2)} (${mine.length} samples, measured)`;
  }
  return `too few time samples (${mine.length} of ${MIN_SAMPLES}): estimate run time as a guess and say so in basis`;
}

/** The printed check, as lines. */
export function report(result) {
  const inRatios = result.samples.filter((s) => s.inRatio);
  const lines = [
    `rows ${result.total}, legacy ${result.legacy}, estimates ${result.estimates.length}, ` +
      `results ${result.results.length}, samples ${result.samples.length}, samples in ratios ${inRatios.length}, ` +
      `time samples ${result.timeSamples.length}, orphans ${result.orphans.length}, errors ${result.errors.length}`,
  ];
  for (const { line, problems } of result.errors) lines.push(`line ${line}: ${problems.join('; ')}`);
  for (const { line, id } of result.orphans) {
    lines.push(`line ${line}: estimate ${id} has no result after ${ORPHAN_DAYS} days`);
  }
  const groups = new Map();
  for (const s of inRatios) {
    const key = `${s.tool} / ${s.model} / ${s.plan}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const ready = [...groups].filter(([, g]) => g.length >= MIN_SAMPLES && ratioOf(g) !== null);
  if (ready.length) {
    lines.push('actual / likely estimate:');
    for (const [key, g] of ready) lines.push(`  ${key}: ${ratioOf(g).toFixed(2)} over ${g.length} samples`);
  } else {
    lines.push(`no tool, model and plan has ${MIN_SAMPLES} samples in ratios yet`);
  }
  return lines;
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

/**
 * Build the text `calibration add <kind>` appends, or throw with every problem. kind, date and
 * an empty note are filled in; an estimate also gets its id, and a result's id defaults to the
 * first estimate it covers. The new line is checked against the whole log, so covers must name
 * estimates already in it.
 */
export function buildRow(kind, json, logText, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (kind !== 'estimate' && kind !== 'result') throw new Error('add takes "estimate" or "result"');
  let input;
  try {
    input = JSON.parse(json ?? '');
  } catch (err) {
    throw new Error(`--json is not JSON: ${err.message}`);
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('--json must be a JSON object');
  if ('kind' in input) throw new Error('leave kind out: add fills it in');
  const row = { ...input, kind };
  row.date ??= today;
  row.note ??= '';
  if (kind === 'estimate') {
    if ('id' in input) throw new Error('leave id out: add fills it in');
    const taken = new Set(checkLog(logText, { today }).estimates.map((e) => e.row.id));
    const stem = `${slug(row.repo)}-${String(row.date).replaceAll('-', '')}-${slug(row.task)}`;
    let n = 1;
    while (taken.has(`${stem}-${n}`)) n++;
    row.id = `${stem}-${n}`;
  } else if (!('id' in input) && Array.isArray(row.covers)) {
    row.id = row.covers[0];
  }
  const order = kind === 'estimate' ? ESTIMATE_KEYS : RESULT_KEYS;
  const line = JSON.stringify(Object.fromEntries(
    [...order.filter((k) => k in row), ...Object.keys(row).filter((k) => !order.includes(k))].map((k) => [k, row[k]]),
  ));
  const sep = logText && !logText.endsWith('\n') ? '\n' : '';
  const lineNo = `${logText}${sep}`.split('\n').length;
  const problems = checkLog(`${logText}${sep}${line}\n`, { today }).errors
    .filter((e) => e.line === lineNo)
    .flatMap((e) => e.problems);
  if (problems.length) throw new Error(problems.join('; '));
  return { id: row.id, text: `${sep}${line}\n` };
}

function die(message) {
  console.error(`\x1b[31merror\x1b[0m ${message}`);
  process.exit(1);
}

/** Check the usage log against CALIBRATION ROWS. Read-only. */
function calibration(file) {
  if (!existsSync(file)) die(`${file} does not exist`);
  const result = checkLog(readFileSync(file, 'utf8'));
  console.log(`\x1b[2m${file}\x1b[0m`);
  for (const line of report(result)) console.log(line);
  if (result.errors.length) process.exitCode = 1;
}

/** Validate one estimate or result row and append it; the log is never rewritten. */
function calibrationAdd(file, kind, json) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  let row;
  try {
    row = buildRow(kind, json, text);
  } catch (err) {
    die(err.message);
  }
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, row.text);
  console.log(row.id);
}

/** Print the usage and time scale factors for one tool, model and plan. */
function calibrationAdvise(file, { tool, model, plan }) {
  if (!tool || !model || !plan) die('advise needs --tool, --model and --plan');
  const result = checkLog(existsSync(file) ? readFileSync(file, 'utf8') : '');
  console.log(adviseUsage(result, { tool, model, plan }));
  console.log(adviseTime(result, { tool, model }));
}

export function runCalibration(args) {
  const arg = (flag, fallback) => {
    const index = args.indexOf(flag);
    return index === -1 ? fallback : args[index + 1];
  };
  const file = resolve(arg('--file', defaultLog()));
  const [command, kind] = args;
  if (command === 'add') calibrationAdd(file, kind, arg('--json'));
  else if (command === 'advise') calibrationAdvise(file, { tool: arg('--tool'), model: arg('--model'), plan: arg('--plan') });
  else if (command === undefined || command.startsWith('--')) calibration(file);
  else die(`unknown calibration command ${command}`);
}

const entry = process.argv[1];
const invokedDirectly = entry && existsSync(entry) && realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) runCalibration(process.argv.slice(2));
