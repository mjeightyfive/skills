// Validates ~/.ai/usage-calibration.jsonl against the CALIBRATION ROWS format in
// skills/orchestrate/SKILL.md. Read-only: nothing here writes to the log.

/** The keys CALIBRATION ROWS fixes, in its order. */
export const REQUIRED_KEYS = [
  'date', 'repo', 'task', 'stage', 'tool', 'model', 'effort', 'limit', 'plan',
  'est_pct', 'actual_pct', 'window_pct_before', 'window_pct_after',
  'cap_pct_before', 'cap_pct_after', 'basis', 'note',
];

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** Older rows: est_pct_5h / actual_pct_5h, weekly_pct_* for the cap, or no plan. */
export function isLegacy(row) {
  const keys = Object.keys(row);
  if (!('plan' in row)) return true;
  return keys.some((k) => k === 'est_pct_5h' || k === 'actual_pct_5h' || k.startsWith('weekly_pct_'));
}

/** A number, "unknown", or a bound such as "<1". */
function validActual(v) {
  if (isNumber(v)) return true;
  if (v === 'unknown') return true;
  return typeof v === 'string' && /^[<>]\s*\d+(\.\d+)?$/.test(v.trim());
}

/** Problems with a new-format row; empty when it is valid. */
export function rowProblems(row) {
  const problems = [];
  const missing = REQUIRED_KEYS.filter((k) => !(k in row));
  if (missing.length) problems.push(`missing ${missing.join(', ')}`);

  if ('plan' in row && (typeof row.plan !== 'string' || row.plan.trim() === '')) {
    problems.push('plan must be a non-empty string');
  }
  if ('est_pct' in row && row.est_pct !== 'unknown') {
    const ok = Array.isArray(row.est_pct) && row.est_pct.length === 3 && row.est_pct.every(isNumber);
    if (!ok) problems.push(`est_pct must be [low, likely, high] numbers or "unknown", got ${JSON.stringify(row.est_pct)}`);
  }
  if ('actual_pct' in row && !validActual(row.actual_pct)) {
    problems.push(`actual_pct must be a number, "unknown" or a bound like "<1", got ${JSON.stringify(row.actual_pct)}`);
  }
  return problems;
}

/** Classify every line of the log. */
export function checkLog(text) {
  const result = { total: 0, legacy: 0, samples: [], nonSamples: 0, errors: [] };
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
    if (isLegacy(row)) {
      result.legacy++;
      return;
    }
    const problems = rowProblems(row);
    if (problems.length) {
      result.errors.push({ line: lineNo, problems });
      return;
    }
    if (row.est_pct === 'unknown') result.nonSamples++;
    else result.samples.push({ line: lineNo, row });
  });
  return result;
}

/**
 * Actual over estimate for each tool, model and plan with at least two samples
 * whose actual is a number. The estimate is the likely value, and the ratio is
 * summed actual over summed likely so one tiny estimate cannot dominate.
 */
export function ratios(samples, minSamples = 2) {
  const groups = new Map();
  for (const { row } of samples) {
    if (!isNumber(row.actual_pct)) continue;
    const key = `${row.tool} / ${row.model} / ${row.plan}`;
    if (!groups.has(key)) groups.set(key, { key, n: 0, actual: 0, likely: 0 });
    const g = groups.get(key);
    g.n++;
    g.actual += row.actual_pct;
    g.likely += row.est_pct[1];
  }
  return [...groups.values()]
    .filter((g) => g.n >= minSamples && g.likely > 0)
    .map((g) => ({ ...g, ratio: g.actual / g.likely }));
}

/** The printed report, as lines. */
export function report(result) {
  const lines = [
    `rows ${result.total}, legacy ${result.legacy}, samples ${result.samples.length}, ` +
      `non-samples ${result.nonSamples}, errors ${result.errors.length}`,
  ];
  for (const { line, problems } of result.errors) {
    lines.push(`line ${line}: ${problems.join('; ')}`);
  }
  const groups = ratios(result.samples);
  if (groups.length) {
    lines.push('actual / likely estimate:');
    for (const g of groups) lines.push(`  ${g.key}: ${g.ratio.toFixed(2)} over ${g.n} samples`);
  } else {
    lines.push('no tool, model and plan has two samples with numeric actuals yet');
  }
  return lines;
}
