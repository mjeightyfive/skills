import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import {
  loadLiveBench,
  loadPolicy,
  refreshModels,
  renderRoleTable,
  roleNumbers,
  staleHandEntered,
  standInsReplaced,
} from '../bin/models.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'test', 'fixtures', 'livebench-20261216');
const fixtureFile = (name) => readFileSync(join(FIXTURE, name), 'utf8');
const policy = loadPolicy(ROOT);

function fixtureSnapshot(overrides = {}) {
  return snapshotFromFiles({
    tableCsv: fixtureFile('table.csv'),
    costCsv: fixtureFile('cost.csv'),
    breakdown: JSON.parse(fixtureFile('breakdown.json')),
    release: '20261216',
    fetchedAt: '2026-12-22',
    ...overrides,
  });
}

const snapshot = fixtureSnapshot();

// ------------------------------------------------------------------ step 2: scoring

test('Opus 5.5 planner parts with instruction following 75.8 score 69.7', () => {
  assert.equal(roleScore(snapshot.models['claude-opus-5.5'].planner, 75.8).toFixed(1), '69.7');
});

test('Grok 4.7 with no instruction-following score averages its executor parts alone', () => {
  assert.equal(roleScore(snapshot.models['grok-4.7'].executor, null).toFixed(1), '46.9');
});

test('gpt-6.1-terra coding cost per success over $53 a week is 4.1% of the week', () => {
  assert.equal(quota(snapshot.models['gpt-6.1-terra'].perSuccess.coding, 53).toFixed(1), '4.1');
});

test('a missing part throws, naming the model and the part', () => {
  const parts = [...snapshot.models['claude-opus-5.5'].executor];
  parts[1] = null;
  assert.throws(() => roleScore(parts, 75.8, { model: 'Opus 5.5', role: 'executor' }), /"Coding › Product, Data & Infrastructure" score for Opus 5\.5/);
});

test('a renamed LiveBench part stops the snapshot, naming the part', () => {
  const breakdown = JSON.parse(fixtureFile('breakdown.json'));
  breakdown.Coding.parts = breakdown.Coding.parts.map((p) => (p.name === 'Product, Data & Infrastructure' ? { ...p, name: 'Products' } : p));
  assert.throws(() => fixtureSnapshot({ breakdown }), /"Coding" has no "Product, Data & Infrastructure" part/);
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
  delete thin.models['gpt-6.1-terra'];
  assert.throws(() => renderRoleTable(policy, thin), /"gpt-6\.1-terra" has no LiveBench row/);
});

// A routing whose only Codex executor has no LiveBench row of its own, so it borrows one.
function standInPolicy(meta = {}) {
  const routing = structuredClone(policy.routing);
  routing.models['gpt-6.3-astra'] = {
    livebench: 'test-astra',
    standIn: { livebench: 'gpt-6.2-sol', costScale: 0.5 },
    allowanceScale: 2,
    instructionFollowing: 90,
    ...meta,
  };
  return { ...policy, routing };
}

test('a model with no LiveBench row is scored from its stand-in row, and its quota scaled', () => {
  const p = standInPolicy();
  const row = snapshot.models['gpt-6.2-sol'];
  const got = roleNumbers(p, snapshot, 'gpt-6.3-astra', 'executor', 'Codex');
  assert.equal(got.standIn, 'gpt-6.2-sol');
  assert.equal(got.score.toFixed(3), roleScore(row.executor, 90).toFixed(3));
  assert.equal(got.quota.toFixed(3), quota(row.perSuccess.coding * 0.5, policy.routing.tools.Codex.weeklyApiDollars * 2).toFixed(3));
  const table = renderRoleTable(p, snapshot);
  assert.match(table, /\| gpt-6.3-astra Medium \| Codex \([^)]+\) \| [^|]+ \| [\d.]+, provisional \|/);
  assert.match(table, /gpt-6.3-astra is provisional: LiveBench release 20261216 has no row for it, so its scores use the gpt-6\.2-sol row/);
  assert.match(table, / gives gpt-6.3-astra 2 times the usage its API price buys, so its quota is divided by 2\./);
});

test('once LiveBench has the model own row, that row wins and the refresh says to drop the stand-in', () => {
  const p = standInPolicy();
  const withOwn = structuredClone(snapshot);
  withOwn.models['test-astra'] = structuredClone(snapshot.models['gpt-6.1-terra']);
  const got = roleNumbers(p, withOwn, 'gpt-6.3-astra', 'executor', 'Codex');
  assert.equal(got.standIn, null);
  assert.equal(got.score.toFixed(3), roleScore(withOwn.models['test-astra'].executor, 90).toFixed(3));
  assert.equal(got.quota.toFixed(3), quota(withOwn.models['test-astra'].perSuccess.coding, policy.routing.tools.Codex.weeklyApiDollars * 2).toFixed(3));
  assert.doesNotMatch(renderRoleTable(p, withOwn), /provisional/);
  assert.deepEqual(standInsReplaced(p, snapshot), []);
  assert.match(standInsReplaced(p, withOwn).join('\n'), /^gpt-6.3-astra now has its own LiveBench row "test-astra": remove its standIn/);
});

test('a missing stand-in row or a scale that is not above 0 fails loudly', () => {
  const missing = standInPolicy({ standIn: { livebench: 'gpt-0', costScale: 1 } });
  assert.throws(() => renderRoleTable(missing, snapshot), /no LiveBench row "test-astra", nor its stand-in row "gpt-0" in release 20261216/);
  for (const bad of [0, -1, '3', Infinity, Number.NaN]) {
    assert.throws(() => roleNumbers(standInPolicy({ allowanceScale: bad }), snapshot, 'gpt-6.3-astra', 'executor', 'Codex'), /routing\.models "gpt-6.3-astra" allowanceScale must be a finite number above 0/);
    assert.throws(
      () => roleNumbers(standInPolicy({ standIn: { livebench: 'gpt-6.2-sol', costScale: bad } }), snapshot, 'gpt-6.3-astra', 'executor', 'Codex'),
      /routing\.models "gpt-6.3-astra" standIn\.costScale must be a finite number above 0/,
    );
  }
});

test('a comparison model scored from a stand-in row is marked provisional too', () => {
  const routing = structuredClone(policy.routing);
  routing.models['Gemini 4 Neon'] = { ...routing.models['Gemini 4 Neon'], livebench: 'unpublished-gemini', standIn: { livebench: 'gemini-4-neon' } };
  const table = renderRoleTable({ ...policy, routing }, snapshot);
  assert.match(table, /Gemini 4 Neon \(Google AI Pro\), planner [\d.]+, executor [\d.]+, provisional/);
  assert.match(table, /Gemini 4 Neon is provisional: LiveBench release 20261216 has no row for it/);
  assert.doesNotMatch(renderRoleTable({ ...policy, routing }, snapshot, { comparison: false }), /Gemini/);
});

// ------------------------------------------------------------------ step 4: fetching

const response = (body, status = 200) => ({ ok: status < 400, status, text: async () => body });

// The committed CursorBench board as the page would show it, so the CursorBench half of the
// refresh finds nothing new and these tests see only LiveBench.
function committedCursorBench(astraMedium = {}) {
  const board = JSON.parse(readFileSync(join(ROOT, 'data', 'benchmarks.json'), 'utf8'));
  Object.assign(board.rows.find(row => row.name === 'GPT-6.3 Astra Medium'), astraMedium);
  const version = board.bench.replace('cursorbench-', '');
  const rows = board.rows.map((r) => `| ${r.rank} | ${r.name} | ${r.score}% | $${r.cost} | ${r.tokens} | ${r.steps} |`);
  return [`CursorBench ${version}`, '', ...rows].join('\n');
}

// The 20261230 release moves Opus 5.6's research score from 93.4 to 98.4, so the refresh has a
// change to print: its planner score and its research-priced quota both move.
const MOVED_RELEASE = '20261230';
const moveOpusResearch = (csv) => csv.replace(/^claude-opus-5\.6,80\.0,92\.1,88\.5,97\.4,84\.9,93\.4,/m, 'claude-opus-5.6,80.0,92.1,88.5,97.4,84.9,98.4,');

/** A fake site: the page names a script, the script names releases, every release serves the fixture. */
function fakeSite({ script = 'const r=["20261106","20261216"];', liveBench = true } = {}) {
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
      assert.notEqual(moved, fixtureFile('table.csv'), 'the fixture lost the Opus 5.6 row the moved release changes');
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
  const fetched = await fetchLiveBench(fetcher, '20261216', '2026-12-22');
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

test('the refresh warns once a stand-in model has its own LiveBench row', async (t) => {
  const root = checkoutCopy(t);
  const file = join(root, 'data', 'models.json');
  const copy = JSON.parse(readFileSync(file, 'utf8'));
  copy.routing.models['gpt-6.1-terra'].standIn = { livebench: 'gpt-6.2-sol', costScale: 1 };
  writeFileSync(file, `${JSON.stringify(copy, null, 2)}\n`);
  const { log, err } = captureLog();
  await refreshModels({ root, fetchPage: false, log, today: '2026-12-14' });
  assert.equal(err.filter((line) => line.includes('now has its own LiveBench row')).length, 1);
  assert.match(err.join('\n'), /warning: gpt-6\.1-terra now has its own LiveBench row "gpt-6\.1-terra": remove its standIn/);
});

test('a CursorBench page that lacks a row a role needs keeps the committed board', async (t) => {
  const root = checkoutCopy(t);
  const before = readFileSync(join(root, 'data', 'benchmarks.json'), 'utf8');
  const { fetcher: site } = fakeSite();
  const fetcher = async (url) => {
    const res = await site(url);
    if (url !== 'https://cursor.com/cursorbench') return res;
    const page = await res.text();
    return response(page.split('\n').filter((line) => !/ GPT-[\d.]+ Astra High \|/.test(line)).join('\n'));
  };
  const { log, err } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-14' });
  assert.equal(result.failed, true);
  assert.match(err.join('\n'), /error fetching CursorBench: no astra high row in snapshot \(role high\)/);
  assert.equal(readFileSync(join(root, 'data', 'benchmarks.json'), 'utf8'), before);
});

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
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-31' });
  assert.equal(result.failed, false);
  assert.ok(out.includes('· LiveBench 20261216 unchanged since 2026-12-22'), out.join('\n'));
  assert.ok(!requests.some((url) => url.includes('/data/')), requests.join('\n'));
});

test('a new release is written, and each routed model prints how it moved', async (t) => {
  const root = checkoutCopy(t);
  const { fetcher } = fakeSite({ script: 'x=["20261216","20261230"]' });
  const { log, out } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-31' });
  assert.equal(result.failed, false);
  assert.equal(loadLiveBench(root).release, '20261230');
  assert.ok(out.includes('✓ LiveBench 20261230 (36 models)'), out.join('\n'));
  assert.ok(out.includes('  Opus 5.6 planner 81.3 → 82.5, quota 1.2% → 1.1%'), out.join('\n'));
  const moves = out.filter((line) => / (planner|executor) .* → /.test(line));
  assert.equal(moves.filter(line => line.includes(' planner ')).length, 5);
  assert.equal(moves.filter(line => line.includes(' executor ')).length, 7);
  assert.doesNotMatch(moves.join('\n'), /Fable/);
});

test('a new release that drops a routed model is not written, and the error names it', async (t) => {
  const root = checkoutCopy(t);
  const before = readFileSync(join(root, 'data', 'livebench.json'), 'utf8');
  const { fetcher: site } = fakeSite({ script: 'x=["20261230"]' });
  const fetcher = async (url) => {
    const res = await site(url);
    if (!url.endsWith('/table.csv')) return res;
    const body = await res.text();
    return response(body.split('\n').filter((line) => !line.startsWith('gpt-6.1-terra,')).join('\n'));
  };
  const { log, err } = captureLog();
  const result = await refreshModels({ root, fetcher, log, today: '2026-12-31' });
  assert.equal(result.failed, true);
  assert.match(err.join('\n'), /"gpt-6\.1-terra" has no LiveBench row "gpt-6\.1-terra" in release 20261230/);
  assert.equal(readFileSync(join(root, 'data', 'livebench.json'), 'utf8'), before);
});

test('a LiveBench model outside routing.models that beats a routed one is reported', async (t) => {
  const root = checkoutCopy(t);
  const { fetcher } = fakeSite({ script: 'x=["20261230"]' });
  const { log, out } = captureLog();
  await refreshModels({ root, fetcher, log, today: '2026-12-31' });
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

test('invalid effort cost keeps both snapshots and generated files on a new release', async t => {
  const root = checkoutCopy(t);
  const read = () => ['data/livebench.json', 'data/benchmarks.json', 'docs/models.md', ESTIMATES].map(path => readFileSync(join(root, path)));
  const before = read();
  const site = fakeSite({ script: 'x=["20261230"]' });
  const fetcher = url => url.includes('cursor.com') ? response(committedCursorBench({ cost: 0 })) : site.fetcher(url);
  const { log, err } = captureLog();
  assert.equal((await refreshModels({ root, fetcher, log, today: '2026-12-31' })).failed, true);
  assert.match(err.join(' '), /cost.*keeping/i);
  assert.deepEqual(read(), before);
});

test('score alone changes execution on a cached release', async t => {
  const root = checkoutCopy(t);
  const site = fakeSite();
  const fetcher = url => url.includes('cursor.com') ? response(committedCursorBench({ score: 1 })) : site.fetcher(url);
  const { log, out } = captureLog();
  assert.equal((await refreshModels({ root, fetcher, log, today: '2026-12-31' })).failed, false);
  assert.match(out.join('\n'), /astra medium.*→.*sol medium/i);
  assert.ok(!site.requests.some(url => url.includes('/data/')));
});

test('a new supported LiveBench version without matching efforts is reported', async t => {
  const root = checkoutCopy(t);
  const data = loadLiveBench(root);
  data.models['gpt-6.10-sol'] = data.models['gpt-6.2-sol'];
  writeFileSync(join(root, 'data/livebench.json'), JSON.stringify(data));
  const { log, err } = captureLog();
  await refreshModels({ root, fetchPage: false, log });
  assert.match(err.join(' '), /Incomplete candidate gpt-6\.10-sol.*CursorBench/);
});

test('LiveBench and instruction-following scores must be percentages', () => {
  for (const score of [-1, 101]) {
    assert.throws(() => roleScore([score], 50), /score/);
    assert.throws(() => roleScore([50], score), /score/);
  }
});
