import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchLiveBench,
  formatSnapshot,
  latestRelease,
  quota,
  roleScore,
  snapshotFromFiles,
} from '../bin/livebench.mjs';
import { loadLiveBench, loadPolicy, refreshModels, renderRoleTable, staleHandEntered } from '../bin/models.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'test', 'fixtures', 'livebench-20261106');
const fixtureFile = (name) => readFileSync(join(FIXTURE, name), 'utf8');
const policy = loadPolicy(ROOT);

function fixtureSnapshot(overrides = {}) {
  return snapshotFromFiles({
    tableCsv: fixtureFile('table.csv'),
    costCsv: fixtureFile('cost.csv'),
    breakdown: JSON.parse(fixtureFile('breakdown.json')),
    release: '20261106',
    fetchedAt: '2026-12-08',
    ...overrides,
  });
}

const snapshot = fixtureSnapshot();

// ------------------------------------------------------------------ step 2: scoring

test('Opus 5.5 planner parts with instruction following 75.8 score 69.7', () => {
  assert.equal(roleScore(snapshot.models['claude-opus-5.5'].planner, 75.8).toFixed(1), '69.7');
});

test('Grok 4.7 with no instruction-following score averages its executor parts alone', () => {
  assert.equal(roleScore(snapshot.models['grok-4.7'].executor, null).toFixed(1), '47.4');
});

test('gpt-6.1-terra coding cost per success over $53 a week is 2.7% of the week', () => {
  assert.equal(quota(snapshot.models['gpt-6.1-terra'].perSuccess.coding, 53).toFixed(1), '2.7');
});

test('a missing part throws, naming the model and the part', () => {
  const parts = [...snapshot.models['claude-opus-5.5'].executor];
  parts[1] = null;
  assert.throws(() => roleScore(parts, 75.8, { model: 'Opus 5.5', role: 'executor' }), /"Coding › Hard Fixes" score for Opus 5\.5/);
});

test('a renamed LiveBench part stops the snapshot, naming the part', () => {
  const breakdown = JSON.parse(fixtureFile('breakdown.json'));
  breakdown.Coding.parts = breakdown.Coding.parts.map((p) => (p.name === 'Hard Fixes' ? { ...p, name: 'Hard Repairs' } : p));
  assert.throws(() => fixtureSnapshot({ breakdown }), /"Coding" has no "Hard Fixes" part/);
});

// A round trip, not a fixed release, so a refresh keeps this green. It catches a hand edit that
// breaks the file's layout, not one that changes a value.
test('the committed snapshot is written exactly as formatSnapshot writes it', () => {
  assert.equal(readFileSync(join(ROOT, 'data', 'livebench.json'), 'utf8'), formatSnapshot(loadLiveBench(ROOT)));
});

// ------------------------------------------------------------------ step 3: the role table

const ESTIMATES = 'skills/scope/references/estimates.md';

function region(text, id) {
  const begin = `<!-- skills:models:${id}:begin -->\n`;
  const start = text.indexOf(begin) + begin.length;
  return text.slice(start, text.indexOf(`<!-- skills:models:${id}:end -->`, start)).trimEnd();
}

test('the role table computed from the snapshot equals the table in the scope estimates reference', () => {
  const text = readFileSync(join(ROOT, ESTIMATES), 'utf8');
  assert.equal(renderRoleTable(policy, loadLiveBench(ROOT), { comparison: false }), region(text, 'role-table'));
});

test('a routed model missing from routing.models throws, naming it', () => {
  const routing = structuredClone(policy.routing);
  delete routing.models['Haiku 5.5'];
  assert.throws(() => renderRoleTable({ ...policy, routing }, snapshot), /"Haiku 5\.5" has no entry in routing\.models/);
});

test('a routed model missing from the snapshot throws, naming it', () => {
  const thin = structuredClone(snapshot);
  delete thin.models['gpt-6.2-sol'];
  assert.throws(() => renderRoleTable(policy, thin), /"gpt-6\.2-sol" has no LiveBench row/);
});

// ------------------------------------------------------------------ step 4: fetching

const response = (body, status = 200) => ({ ok: status < 400, status, text: async () => body });

// The committed CursorBench board as the page would show it, so the CursorBench half of the
// refresh finds nothing new and these tests see only LiveBench.
function committedCursorBench() {
  const board = JSON.parse(readFileSync(join(ROOT, 'data', 'benchmarks.json'), 'utf8'));
  const version = board.bench.replace('cursorbench-', '');
  const rows = board.rows.map((r) => `| ${r.rank} | ${r.name} | ${r.score}% | $${r.cost} | ${r.tokens} | ${r.steps} |`);
  return [`CursorBench ${version}`, '', ...rows].join('\n');
}

// The 20261120 release moves Opus 5.5's research score from 88.9 to 93.9, so the refresh has a
// change to print: its planner score and its research-priced quota both move.
const MOVED_RELEASE = '20261120';
const moveOpusResearch = (csv) => csv.replace(/^claude-opus-5\.5,72\.8,92\.2,87\.1,88\.4,80\.3,88\.9,/m, 'claude-opus-5.5,72.8,92.2,87.1,88.4,80.3,93.9,');

/** A fake site: the page names a script, the script names releases, every release serves the fixture. */
function fakeSite({ script = 'const r=["20261025","20261106"];', liveBench = true } = {}) {
  const requests = [];
  const fetcher = async (url) => {
    requests.push(url);
    if (url === 'https://cursor.com/cursorbench') return response(committedCursorBench());
    if (!liveBench) throw new Error('getaddrinfo ENOTFOUND livebench.ai');
    if (url === 'https://livebench.ai/') return response('<script defer src="./static/js/main.4f2a9c1e.js"></script>');
    if (url === 'https://livebench.ai/static/js/main.4f2a9c1e.js') return response(script);
    const file = url.match(/^https:\/\/livebench\.ai\/data\/(\d{8})\/(table\.csv|cost\.csv|breakdown\.json)$/);
    if (file && file[1] === MOVED_RELEASE && file[2] === 'table.csv') {
      const moved = moveOpusResearch(fixtureFile('table.csv'));
      assert.notEqual(moved, fixtureFile('table.csv'), 'the fixture lost the Opus 5.5 row the moved release changes');
      return response(moved);
    }
    if (file) return response(fixtureFile(file[2]));
    return response('not found', 404);
  };
  return { fetcher, requests };
}

test('the newest release in the page script wins', async () => {
  const { fetcher } = fakeSite({ script: 'a="20261025";b="20261106";c="20000000";d="20991231";e="20261131"' });
  assert.equal(await latestRelease(fetcher, '2026-12-09'), '20261106');
});

test('a page script with no release date fails and names --release', async () => {
  const { fetcher } = fakeSite({ script: 'const nothing = 1;' });
  await assert.rejects(() => latestRelease(fetcher, '2026-12-09'), /--release <YYYYMMDD>/);
});

test('fetchLiveBench downloads the three files of the named release', async () => {
  const { fetcher, requests } = fakeSite();
  const fetched = await fetchLiveBench(fetcher, '20261106', '2026-12-08');
  assert.deepEqual(fetched, snapshot);
  assert.ok(!requests.includes('https://livebench.ai/'), 'a named release skips the page script');
});

function checkoutCopy(t) {
  const root = mkdtempSync(join(tmpdir(), 'livebench-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.git'));
  for (const file of ['data/models.json', 'data/benchmarks.json', 'data/livebench.json', 'docs/improve.md', 'docs/agents.md', 'docs/models.md', ESTIMATES]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(ROOT, file), join(root, file));
  }
  return root;
}

function captureLog() {
  const out = [];
  const err = [];
  return { out, err, log: { log: (line) => out.push(line), error: (line) => err.push(line) } };
}

test('a fetch error keeps the committed snapshot, names --release and sets failed', async (t) => {
  const root = checkoutCopy(t);
  const before = readFileSync(join(root, 'data', 'livebench.json'), 'utf8');
  const { log, err } = captureLog();
  const result = await refreshModels({ root, fetcher: fakeSite({ liveBench: false }).fetcher, log, today: '2026-12-09' });
  assert.equal(result.failed, true);
  assert.equal(readFileSync(join(root, 'data', 'livebench.json'), 'utf8'), before);
  assert.match(err.join('\n'), /error fetching LiveBench: getaddrinfo/);
  assert.match(err.join('\n'), /--release <YYYYMMDD>/);
});

test('the committed release is not downloaded again', async (t) => {
  const root = checkoutCopy(t);
  const { fetcher, requests } = fakeSite();
  const { log, out } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-09' });
  assert.equal(result.failed, false);
  assert.ok(out.includes('· LiveBench 20261106 unchanged since 2026-12-08'), out.join('\n'));
  assert.ok(!requests.some((url) => url.includes('/data/')), requests.join('\n'));
});

test('a new release is written, and each routed model prints how it moved', async (t) => {
  const root = checkoutCopy(t);
  const { fetcher } = fakeSite({ script: 'x=["20261106","20261120"]' });
  const { log, out } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-09' });
  assert.equal(result.failed, false);
  assert.equal(loadLiveBench(root).release, '20261120');
  assert.ok(out.includes('✓ LiveBench 20261120 (46 models)'), out.join('\n'));
  assert.ok(out.includes('  Opus 5.5 planner 69.7 → 70.7, quota 1.3% → 1.2%'), out.join('\n'));
  assert.equal(out.filter((line) => / (planner|executor) .* → /.test(line)).length, 9);
});

test('a new release that drops a routed model is not written, and the error names it', async (t) => {
  const root = checkoutCopy(t);
  const before = readFileSync(join(root, 'data', 'livebench.json'), 'utf8');
  const { fetcher: site } = fakeSite({ script: 'x=["20261120"]' });
  const fetcher = async (url) => {
    const res = await site(url);
    if (!url.endsWith('/table.csv')) return res;
    const body = await res.text();
    return response(body.split('\n').filter((line) => !line.startsWith('gpt-6.2-sol,')).join('\n'));
  };
  const { log, err } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-09' });
  assert.equal(result.failed, true);
  assert.match(err.join('\n'), /"gpt-6\.2-sol" has no LiveBench row "gpt-6\.2-sol" in release 20261120/);
  assert.equal(readFileSync(join(root, 'data', 'livebench.json'), 'utf8'), before);
});

test('a LiveBench model outside routing.models that beats a routed one is reported', async (t) => {
  const root = checkoutCopy(t);
  const { fetcher } = fakeSite({ script: 'x=["20261120"]' });
  const { log, out } = captureLog();
  await refreshModels({ root, fetcher, log, today: '2026-12-09' });
  const contenders = out.filter((line) => line.startsWith('  new: '));
  assert.ok(contenders.length > 0, out.join('\n'));
  for (const line of contenders) assert.match(line, /without instruction following, above /);
  assert.ok(!contenders.some((line) => /claude-opus-5\.5|grok-4\.7/.test(line)), 'models in routing.models are not new');
});

// ------------------------------------------------------------------ step 5: staleness

// A fixed routing object, so a new hand-entered source or date in data/models.json cannot
// change these counts.
const handEnteredRouting = {
  handEntered: { 'Alpha instruction following': '2026-12-08', 'Beta weekly quota': '2026-12-07' },
  sources: [
    'Alpha instruction following, December 2026 (https://alpha.example/instruction-following)',
    'Beta quota tracker, week to 2026-12-07 (https://beta.example/quota)',
  ],
};

test('hand-entered numbers older than 60 days warn, naming the source', () => {
  const warnings = staleHandEntered(handEnteredRouting, '2027-03-01');
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /Alpha instruction following .* https:\/\/alpha\.example\/instruction-following/);
  assert.match(warnings[1], /Beta weekly quota .* https:\/\/beta\.example\/quota/);
});

test('hand-entered numbers 60 days old or less do not warn', () => {
  assert.deepEqual(staleHandEntered(handEnteredRouting, '2026-12-20'), []);
});
