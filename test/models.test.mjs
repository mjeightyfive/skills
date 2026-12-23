import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePolicySections, syncAgentsMd } from '../bin/agents-md.mjs';
import { routingBlock } from '../bin/cli.mjs';
import {
  applyRegion,
  applyRegions,
  classifyFamily,
  loadPolicy,
  loadLiveBench,
  loadSnapshot,
  pair,
  parseLeaderboard,
  parseModelName,
  pickRow,
  renderEffortTable,
  renderImproveTable,
  renderPickTable,
  renderProposingLine,
  renderRoleTable,
  rewriteFiles,
  ROUTING_TABLE_FILE,
  routingCells,
  snapshotFromPage,
} from '../bin/models.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'test', 'fixtures');
function frozenBoard() {
  return JSON.parse(readFileSync(join(FIXTURES, 'benchmarks.json'), 'utf8'));
}
// These made-up rows put an older version above a newer one in three families at every effort, so
// the pairing must choose by version, not by score.
function frozenBoardWithAstra() {
  const board = frozenBoard();
  const efforts = { Max: 'max', High: 'high', Medium: 'medium', Low: 'low' };
  for (const [family, version, score] of [['Astra', '5.5', 50], ['Astra', '5.6', 45], ['Sol', '5.7', 50], ['Sol', '5.8', 45], ['Terra', '5.7', 50], ['Terra', '5.8', 45]]) {
    for (const [label, effort] of Object.entries(efforts)) {
      board.rows.push({ rank: 100, name: `GPT-${version} ${family} ${label}`, family: family.toLowerCase(), effort, score, cost: 1, tokens: 1, steps: 1 });
    }
  }
  return board;
}
const policy = loadPolicy(ROOT);
const livebench = loadLiveBench(ROOT);

test('parses Extra High before High', () => {
  assert.deepEqual(parseModelName('GPT-5.6 Sol Extra High'), { base: 'GPT-5.6 Sol', effort: 'extra-high' });
  assert.deepEqual(parseModelName('Opus 5 High'), { base: 'Opus 5', effort: 'high' });
  assert.deepEqual(parseModelName('Haiku 4.5'), { base: 'Haiku 4.5', effort: null });
  assert.equal(classifyFamily('GPT-5.6 Sol', policy), 'sol');
  assert.equal(classifyFamily('GPT-5.6 Terra', policy), 'terra');
  assert.equal(classifyFamily('Fable 5.1', policy), null);
});

test('parses a markdown CursorBench table and drops duplicate rows', () => {
  const text = readFileSync(join(FIXTURES, 'cursorbench.md'), 'utf8');
  const { bench, rows } = parseLeaderboard(text, policy);
  assert.equal(bench, 'cursorbench-4.0');
  assert.equal(rows.filter((r) => r.name === 'Opus 5 Max').length, 1);
  assert.equal(pickRow(rows, 'opus', 'max').score, 46.6);
  assert.equal(pickRow(rows, 'sol', 'high').name, 'GPT-5.6 Sol High');
});

test('parses nested CursorBench cells split by React comments', () => {
  const text = `<table><tr><td>6</td><td><span class="truncate">GPT-5.6 Sol Extra High</span><span></span></td><td>46.3<!-- -->%</td><td>$<!-- -->6.01</td><td>70,141</td><td>88</td></tr></table>`;
  const { rows } = parseLeaderboard(text, policy);
  const row = rows.find((r) => r.name === 'GPT-5.6 Sol Extra High');
  assert.equal(row.rank, 6);
  assert.equal(row.effort, 'extra-high');
  assert.equal(row.score, 46.3);
  assert.equal(row.cost, 6.01);
  assert.equal(row.tokens, 70141);
  assert.equal(row.steps, 88);
});

test('parses an HTML table and strips a Claude prefix', () => {
  const text = readFileSync(join(FIXTURES, 'cursorbench.html'), 'utf8');
  const { rows } = parseLeaderboard(text, policy);
  assert.equal(rows.find((r) => r.family === 'opus' && r.effort === 'max').name, 'Opus 5 Max');
  assert.ok(rows.length >= 10);
});

test('pairs pinned families with the newest Sol and Terra, and leaves Astra and Fable out', () => {
  const snapshot = frozenBoardWithAstra();
  const picks = pair(snapshot, policy);
  assert.equal(picks.ceiling.opus, 'Opus 5 High');
  assert.equal(picks.ceiling.sol, 'GPT-5.8 Sol High');
  assert.equal(picks.high.opus, 'Opus 5 High');
  assert.equal(picks.high.sol, 'GPT-5.8 Sol High');
  assert.equal(picks.medium.sol, 'GPT-5.8 Sol Medium');
  assert.equal(picks.mechanical.opus, 'Opus 5 Low');
  assert.equal(picks.mechanical.haiku, 'Haiku 4.5');
  assert.equal(picks.mechanical.terra, 'GPT-5.8 Terra Low');
  assert.doesNotMatch(picks.ceiling.join, /Fable|Astra|Max/);
  assert.doesNotMatch(picks.high.join, /Fable|Astra/);
});

test('tier cells name the planner and executors with their tool and effort', () => {
  const cells = routingCells(policy);
  assert.equal(cells.deep.plan, 'Opus 5.6 High (Claude Code) · Opus 5.6 High (Claude Code, to review once) · gpt-6.3-astra High (Codex, only when the author asks for it)');
  assert.equal(cells.deep.execute, 'Opus 5.6 High (Claude Code)');
  assert.equal(cells.standard.plan, 'Opus 5.6 High (Claude Code) · gpt-6.3-astra High (Codex, only when the author asks for it)');
  assert.equal(cells.standard.execute, 'gpt-6.2-sol Medium (Codex) · Opus 5.6 Medium (Claude Code, when Codex is missing or full) · gpt-6.2-sol High (Codex, after two failed tries) · Opus 5.6 High (Claude Code, after two failed tries when Codex is missing or full)');
  assert.equal(cells.mechanical.plan, 'none: the plan is already written');
  assert.equal(cells.mechanical.execute, 'gpt-6.1-terra Low (Codex) · Haiku 5.5 (Claude Code)');
});

test('the routing offers no Cursor, Gemini or Grok choice', () => {
  const cells = routingCells(policy);
  const all = Object.values(cells).map((c) => `${c.plan} ${c.execute}`).join(' ');
  assert.doesNotMatch(all, /Cursor|Gemini|Grok/);
});

test('an unknown routing model, tool or effort fails loudly', () => {
  const routing = structuredClone(policy.routing);
  const withTier = (tier) => ({ ...policy, routing: { ...routing, tiers: { ...routing.tiers, ...tier } } });
  assert.throws(
    () => routingCells(withTier({ deep: { plan: [{ model: 'Opus 9' }], execute: [{ model: 'Opus 5.6' }] } })),
    /not a listed planner/,
  );
  assert.throws(
    () => routingCells(withTier({ standard: { plan: [], execute: [{ model: 'gpt-6.3-astra', effort: 'ultra' }] } })),
    /not a known effort/,
  );
  assert.throws(() => routingCells(withTier({ mechanical: { plan: [], execute: [] } })), /has no executor/);
  const badTool = structuredClone(routing);
  badTool.tiers.deep.execute[0].tool = 'Cursor';
  assert.throws(() => routingCells({ ...policy, routing: badTool }), /unknown tool "Cursor"/);
});

test('the role table lists four planning routes, one review, seven executors and the comparison rows', () => {
  const table = renderRoleTable(policy, livebench);
  assert.equal(table.split('\n').filter((l) => l.startsWith('| Planner |')).length, 5);
  assert.equal(table.split('\n').filter((l) => l.startsWith('| Executor |')).length, 7);
  const { Codex: codex, 'Claude Code': claude } = policy.routing.tools;
  assert.ok(table.includes(`| Executor | 6 | gpt-6.1-terra Low | Codex (${codex.subscription}) |`));
  assert.ok(table.includes(`a week of ${claude.subscription} is worth about $${claude.weeklyApiDollars}`));
  assert.match(table, /for comparison only: Gemini 4 Neon/);
});

test('every executor the effort table names is an executor in the role table, at the same effort', () => {
  const tierExecutors = renderEffortTable(policy, 'template')
    .split('\n')
    .filter((l) => /^\| (Deep|Standard|Mechanical) \|/.test(l))
    .flatMap((l) => {
      const [tier, , , execute] = l.split(' | ');
      return execute.replace(/ \|$/, '').split(' · ').map((cell) => ({ tier: tier.slice(2), model: cell.replace(/ \(.*\)$/, '') }));
    });
  const roleExecutors = renderRoleTable(policy, livebench)
    .split('\n')
    .filter((l) => l.startsWith('| Executor |'))
    .map((l) => l.split(' | ')[2]);
  assert.equal(tierExecutors.length, 7);
  for (const { tier, model } of tierExecutors) {
    assert.ok(roleExecutors.includes(model), `${tier} executes on ${model}, which the role table does not list`);
  }
});

test('under the first-fit rule a Deep step reaches the Deep executor before any other row', () => {
  const deepRow = renderEffortTable(policy, 'template').split('\n').find((l) => l.startsWith('| Deep |'));
  const deepExecutor = deepRow.split(' | ')[3].split(' · ')[0].replace(/ \(.*$/, '');
  const firstExecutor = renderRoleTable(policy, livebench)
    .split('\n')
    .find((l) => l.startsWith('| Executor |'))
    .split(' | ')[2];
  assert.equal(firstExecutor, deepExecutor, 'the role table must list the Deep executor first, or an earlier row such as "every step once the Pro week runs out" takes Deep steps');
});

test('pickRow with newest keeps only the newest version; without it the best score wins', () => {
  const rows = frozenBoardWithAstra().rows;
  assert.equal(pickRow(rows, 'astra', 'high', { newest: true }).name, 'GPT-5.6 Astra High');
  assert.equal(pickRow(rows, 'astra', 'high').name, 'GPT-5.5 Astra High');
  const decimals = [
    { name: 'GPT-6.10 Astra High', family: 'astra', effort: 'high', score: 1 },
    { name: 'GPT-6.9 Astra High', family: 'astra', effort: 'high', score: 2 },
    { name: 'GPT-6 Astra High', family: 'astra', effort: 'high', score: 3 },
  ];
  assert.equal(pickRow(decimals, 'astra', 'high', { newest: true }).name, 'GPT-6.10 Astra High');
});

test('a board without a family the pairing needs is refused, naming the family', () => {
  const opusOnly = Array.from({ length: 10 }, (_, i) => `| ${i + 1} | Opus 5.${i} Max | 46.6% | $1 | 1 | 1 |`).join('\n');
  assert.throws(() => snapshotFromPage(opusOnly, policy), /CursorBench parse missed family "sol"/);
});

test('no /improve command goes above High or names a model that runs only when asked', () => {
  const picks = pair(frozenBoardWithAstra(), policy);
  const table = renderImproveTable(picks, policy);
  const deep = table.split('\n').find((l) => l.includes('`/improve deep`'));
  const bare = table.split('\n').find((l) => l.startsWith('| `/improve` |'));
  assert.match(deep, /Opus 5 High/);
  assert.match(deep, /GPT-5\.8 Sol High/);
  assert.doesNotMatch(table, /Extra High|Max|Astra|Fable/);
  assert.match(bare, /Opus 5 High/);
});

test('applyRegion keeps inline replacements on one line', () => {
  const src =
    'Run <!-- skills:models:role-high:begin -->old<!-- skills:models:role-high:end --> now.';
  const next = applyRegion(src, 'role-high', 'Opus 5 High · GPT-5.6 Sol High');
  assert.equal(next, 'Run <!-- skills:models:role-high:begin -->Opus 5 High · GPT-5.6 Sol High<!-- skills:models:role-high:end --> now.');
});

test('applyRegion rewrites a block table', () => {
  const src = `<!-- skills:models:improve-runs:begin -->
old
<!-- skills:models:improve-runs:end -->`;
  const next = applyRegion(src, 'improve-runs', '| a | b |');
  assert.equal(
    next,
    `<!-- skills:models:improve-runs:begin -->
| a | b |
<!-- skills:models:improve-runs:end -->`,
  );
});

test('snapshotFromPage rejects a thin parse', () => {
  assert.throws(() => snapshotFromPage('| 1 | Opus 5 Max | 46.6% | $1 | 1 | 1 |', policy), /at least 10/);
});

test('proposing line names the planner and the executors', () => {
  const line = renderProposingLine(policy);
  assert.equal(line, 'Deep — plan: Opus 5.6 High (Claude Code) · Opus 5.6 High (Claude Code, to review once) · gpt-6.3-astra High (Codex, only when the author asks for it) · execute: Opus 5.6 High (Claude Code)');
});

const ESTIMATES = 'skills/scope/references/estimates.md';
const scopeRegions = () => ({
  'proposing-line': renderProposingLine(policy),
  'effort-table': renderEffortTable(policy, 'template'),
  'role-table': renderRoleTable(policy, livebench, { comparison: false }),
});

test('the policy a project receives carries no generated model region', () => {
  const template = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const { body } = syncAgentsMd(template, { sections: parsePolicySections(template), routing: routingBlock('core') });
  assert.doesNotMatch(body, /skills:models:/);
  assert.doesNotMatch(readFileSync(join(ROOT, 'AGENTS.md'), 'utf8'), /skills:models:/);
});

test('the model table and the proposing line are written into the scope estimates reference', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'models-regions-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ['docs/improve.md', 'docs/agents.md']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(ROOT, file), join(root, file));
  }
  const stale = [
    'One line: `<!-- skills:models:proposing-line:begin -->old<!-- skills:models:proposing-line:end -->`.',
    '',
    '<!-- skills:models:effort-table:begin -->',
    '| old |',
    '<!-- skills:models:effort-table:end -->',
    '',
    '<!-- skills:models:role-table:begin -->',
    '| old |',
    '<!-- skills:models:role-table:end -->',
    '',
  ].join('\n');
  mkdirSync(dirname(join(root, ESTIMATES)), { recursive: true });
  writeFileSync(join(root, ESTIMATES), stale);
  const picks = pair(frozenBoardWithAstra(), policy);
  const written = rewriteFiles(root, picks, policy, livebench);
  assert.ok(written.includes(ESTIMATES), `rewrote ${written.join(', ')}`);
  assert.equal(readFileSync(join(root, ESTIMATES), 'utf8'), applyRegions(stale, scopeRegions()));
});

test('rewriteFiles writes the routing table the picker reads, and the committed one is current', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'models-routing-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ['docs/improve.md', 'docs/agents.md', ESTIMATES]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(ROOT, file), join(root, file));
  }
  writeFileSync(join(root, ROUTING_TABLE_FILE), '{"stale":true}\n');
  const written = rewriteFiles(root, pair(loadSnapshot(ROOT), policy), policy, livebench);
  assert.ok(written.includes(ROUTING_TABLE_FILE), `rewrote ${written.join(', ')}`);
  assert.equal(readFileSync(join(root, ROUTING_TABLE_FILE), 'utf8'), renderPickTable(policy, livebench));
  assert.equal(readFileSync(join(ROOT, ROUTING_TABLE_FILE), 'utf8'), renderPickTable(policy, livebench), 'run `node bin/cli.mjs models --offline`');
});

test('the scope estimates reference holds the model regions for the committed snapshot', () => {
  const text = readFileSync(join(ROOT, ESTIMATES), 'utf8');
  assert.equal(text, applyRegions(text, scopeRegions()), 'run `node bin/cli.mjs models --offline`');
});

test('every committed model region matches the committed snapshots', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'models-committed-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ['docs/improve.md', 'docs/agents.md', 'docs/models.md', ESTIMATES, ROUTING_TABLE_FILE]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(ROOT, file), join(root, file));
  }
  const written = rewriteFiles(root, pair(loadSnapshot(ROOT), policy), policy, livebench);
  assert.deepEqual(written, [], 'run `node bin/cli.mjs models --offline`');
});

test('a fetch that moves no row keeps the stored snapshot and its fetch time', async () => {
  const { nextSnapshot } = await import('../bin/models.mjs');
  const stored = { ...frozenBoard(), fetchedAt: '2000-01-01T00:00:00.000Z' };
  const same = { ...structuredClone(stored), fetchedAt: '2026-12-02T19:21:11.486Z' };
  assert.deepEqual(nextSnapshot(stored, same), { snapshot: stored, changed: false });
  const moved = structuredClone(same);
  moved.rows[0].score += 1;
  assert.deepEqual(nextSnapshot(stored, moved), { snapshot: moved, changed: true });
  assert.deepEqual(nextSnapshot(null, same), { snapshot: same, changed: true });
});

test('the Deep planner rows show the default first, then the one the author can ask for', () => {
  const table = renderRoleTable(policy, livebench);
  const { Codex: codex, 'Claude Code': claude } = policy.routing.tools;
  assert.ok(table.includes(`| Planner | 1 | Opus 5.6 High | Claude Code (${claude.subscription}) | Deep plans |`));
  assert.ok(table.includes(`| Planner | 3 | gpt-6.3-astra High | Codex (${codex.subscription}) | Deep plans, only when the author asks for it |`));
});

test('planning and retry examples follow both cost fixtures', () => {
  for (const [name, cost, execute] of [['GPT-6.2 Sol Medium', 4, 'gpt-6.2-sol High'], ['GPT-6.2 Sol High', 4, 'gpt-6.2-sol Medium']]) {
    const board = loadSnapshot();
    board.rows.find(r => r.name === name).cost = cost;
    const cells = routingCells(policy, livebench, board);
    for (const tier of ['deep', 'standard']) assert.ok(cells[tier].plan.startsWith('Opus 5.6 High (Claude Code)'));
    assert.ok(cells.standard.execute.startsWith(execute));
    assert.doesNotMatch(cells.deep.execute, /Codex/);
    assert.equal(cells.deep.execute, 'Opus 5.6 High (Claude Code)');
  }
});

test('planner and retry instructions defer to the selected model and effort', () => {
  const text = ['docs/runbook.md', 'skills/scope/references/executors.md', 'skills/scope/references/estimates.md']
    .map(path => readFileSync(join(ROOT, path), 'utf8').replace(/\s+/g, ' ')).join(' ');
  assert.doesNotMatch(text, /Extra High for Deep plans|deep \(xhigh\)|failed twice goes to gpt|resume -m gpt/);
  assert.match(text, /resume -m <model> -c model_reasoning_effort=<effort>/);
  assert.match(text, /Deep execution always stays in Claude Code/);
});
