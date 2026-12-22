// LiveBench parsing, scoring and fetching. No file writes: bin/models.mjs owns those.

export const LIVEBENCH_URL = 'https://livebench.ai';

const TABLE_COLUMNS = ['model', 'long_agentic', 'reasoning', 'coding', 'browser', 'data_analysis', 'research', 'design'];

// Each part is [where, name]: `table` is a column of table.csv, anything else is a category
// of breakdown.json and the name is one of its parts. The order is the formula order.
export const PLANNER_PARTS = [
  ['Long Agentic', 'Delegated Operations'],
  ['Long Agentic', 'Long-Run Operations'],
  ['table', 'reasoning'],
  ['table', 'research'],
];

export const EXECUTOR_PARTS = [
  ['table', 'coding'],
  ['Coding', 'Product, Data & Infrastructure'],
  ['Long Agentic', 'Systems Engineering'],
  ['Long Agentic', 'Operations & Commerce Apps'],
  ['Browser', 'Sequential Planning'],
];

// The cost.csv category each role's quota is priced on: a research brief stands in for a plan.
export const QUOTA_CATEGORY = { planner: 'research', executor: 'coding' };

const PARTS = { planner: PLANNER_PARTS, executor: EXECUTOR_PARTS };

function partLabel([where, name]) {
  return where === 'table' ? name : `${where} › ${name}`;
}

function cell(value) {
  if (value == null || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Rows of a plain CSV (LiveBench's files hold no quoted cells), keyed by the first column. */
export function parseCsv(text, required = []) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (!lines.length) throw new Error('empty CSV');
  const header = lines[0].split(',').map((h) => h.trim());
  for (const column of required) {
    if (!header.includes(column)) throw new Error(`LiveBench CSV has no "${column}" column (columns: ${header.join(', ')})`);
  }
  const rows = {};
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    const row = {};
    header.forEach((h, i) => {
      row[h] = i === 0 ? cells[i].trim() : cell(cells[i]);
    });
    rows[row[header[0]]] = row;
  }
  return rows;
}

function checkParts(breakdown) {
  for (const [where, name] of [...PLANNER_PARTS, ...EXECUTOR_PARTS]) {
    if (where === 'table') continue;
    const category = breakdown[where];
    if (!category) throw new Error(`LiveBench breakdown has no "${where}" category`);
    if (!(category.parts ?? []).some((p) => p.name === name)) {
      throw new Error(`LiveBench breakdown category "${where}" has no "${name}" part`);
    }
  }
}

function round(n, places) {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

/** Dollars per successful task in one cost.csv category, or null when LiveBench has no number. */
export function perSuccess(costRow, tableRow, category) {
  const dollars = costRow?.[category];
  const questions = costRow?.[`nq_${category}`];
  const score = tableRow?.[category];
  if (dollars == null || !questions || !score) return null;
  return round(dollars / questions / (score / 100), 4);
}

/**
 * The snapshot the role table is computed from: for every row of table.csv, the planner and
 * executor parts in formula order (null where LiveBench has no score) and the dollars per
 * success for each role's quota category.
 */
export function snapshotFromFiles({ tableCsv, costCsv, breakdown, release, fetchedAt }) {
  const table = parseCsv(tableCsv, TABLE_COLUMNS);
  const cost = parseCsv(costCsv, ['model', ...Object.values(QUOTA_CATEGORY).flatMap((c) => [c, `nq_${c}`])]);
  checkParts(breakdown);
  const part = (row, [where, name]) =>
    where === 'table' ? table[row][name] ?? null : breakdown[where].models?.[row]?.scores?.[name] ?? null;
  const models = {};
  for (const row of Object.keys(table)) {
    models[row] = {
      planner: PLANNER_PARTS.map((p) => part(row, p)),
      executor: EXECUTOR_PARTS.map((p) => part(row, p)),
      perSuccess: Object.fromEntries(
        Object.values(QUOTA_CATEGORY).map((c) => [c, perSuccess(cost[row], table[row], c)]),
      ),
    };
  }
  return { release, fetchedAt, models };
}

export function validScore(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

/**
 * The mean of a role's LiveBench parts and the BenchLM instruction-following score, or of the
 * parts alone when the model has no instruction-following score. A missing part throws, naming
 * the model and the part, so a renamed part on LiveBench fails here and not in a table.
 */
export function roleScore(parts, instructionFollowing, { model = 'a model', role } = {}) {
  if (!Array.isArray(parts) || (role && parts.length !== PARTS[role].length)) throw new Error('Incomplete LiveBench scores for ' + model);
  if (instructionFollowing != null && !validScore(instructionFollowing)) throw new Error('Invalid instruction-following score for ' + model);
  parts.forEach((value, i) => {
    if (!validScore(value)) {
      const name = role ? partLabel(PARTS[role][i]) : `part ${i + 1}`;
      throw new Error(`LiveBench has no "${name}" score for ${model}`);
    }
  });
  const values = typeof instructionFollowing === 'number' ? [...parts, instructionFollowing] : parts;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** The share of a week's allowance, in percent, that one success at this price uses. */
export function quota(perSuccessDollars, weeklyApiDollars) {
  return (perSuccessDollars / weeklyApiDollars) * 100;
}

/** The snapshot as JSON, one model per line, so a new release reads as a short diff. */
export function formatSnapshot(snapshot) {
  const rows = Object.entries(snapshot.models)
    .map(([row, m]) => `    ${JSON.stringify(row)}: ${JSON.stringify(m)}`)
    .join(',\n');
  return `{
  "source": ${JSON.stringify(`${LIVEBENCH_URL}/data/${snapshot.release}/`)},
  "release": ${JSON.stringify(snapshot.release)},
  "fetchedAt": ${JSON.stringify(snapshot.fetchedAt)},
  "models": {
${rows}
  }
}
`;
}

const HEADERS = { 'user-agent': 'mjeightyfive-skills' };

async function getText(fetcher, url) {
  const res = await fetcher(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`LiveBench ${res.status} for ${url}`);
  return res.text();
}

function isRelease(value, today) {
  const m = /^(20\d\d)(\d\d)(\d\d)$/.exec(value);
  if (!m) return false;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  // A real calendar date: 20260230 parses to March, so its ISO form differs.
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return false;
  return iso <= today;
}

/**
 * The newest release folder the site names. The page script holds every release folder as an
 * eight-digit date; a number that is not a date up to today is ignored.
 */
export async function latestRelease(fetcher = fetch, today = new Date().toISOString().slice(0, 10)) {
  const hint = 'pass --release <YYYYMMDD> to name the release';
  const page = await getText(fetcher, `${LIVEBENCH_URL}/`);
  const script = page.match(/(?:\.\/|\/)?(static\/js\/main\.[\w-]+\.js)/);
  if (!script) throw new Error(`no main.<hash>.js script on ${LIVEBENCH_URL}/; ${hint}`);
  const code = await getText(fetcher, `${LIVEBENCH_URL}/${script[1]}`);
  const dates = [...code.matchAll(/(?<!\d)20\d{6}(?!\d)/g)].map((m) => m[0]).filter((d) => isRelease(d, today));
  if (!dates.length) throw new Error(`no release date in ${script[1]}; ${hint}`);
  return dates.sort().at(-1);
}

/** Download one release's three files and build its snapshot. Without a release, the newest. */
export async function fetchLiveBench(fetcher = fetch, release, today = new Date().toISOString().slice(0, 10)) {
  const chosen = release ?? (await latestRelease(fetcher, today));
  if (!/^\d{8}$/.test(chosen)) throw new Error(`--release takes a YYYYMMDD date, not "${chosen}"`);
  const base = `${LIVEBENCH_URL}/data/${chosen}`;
  const [tableCsv, costCsv, breakdownText] = await Promise.all(
    ['table.csv', 'cost.csv', 'breakdown.json'].map((file) => getText(fetcher, `${base}/${file}`)),
  );
  return snapshotFromFiles({ tableCsv, costCsv, breakdown: JSON.parse(breakdownText), release: chosen, fetchedAt: today });
}
