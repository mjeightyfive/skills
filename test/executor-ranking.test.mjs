import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ROOT, ROUTING_TABLE_FILE, loadPolicy, loadLiveBench, loadSnapshot, pair, pickTable, refreshModels } from '../bin/models.mjs';
import { runPick } from '../skills/scope/scripts/pick-model.mjs';

const policy = loadPolicy();
const live = loadLiveBench();
const row = (board, name) => board.rows.find(r => r.name === name);
const outputs = ['docs/models.md', 'docs/improve.md', 'docs/agents.md', 'skills/scope/references/estimates.md', ROUTING_TABLE_FILE];

for (const [name, cost, execute, mechanical, moved] of [['GPT-6.2 Sol Medium', 4, 'High', 'gpt-6.1-terra Low', 'gpt-6.2-sol high'], ['GPT-6.2 Sol Low', 0.05, 'Medium', 'gpt-6.2-sol Low', 'gpt-6.2-sol low']]) {
  test(`changing only ${name} cost to ${cost} updates all outputs and stays byte stable`, async t => {
    const root = mkdtempSync(join(tmpdir(), 'ranking-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, '.git'));
    for (const path of [...outputs, 'data/models.json', 'data/livebench.json']) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      cpSync(join(ROOT, path), join(root, path));
    }
    const board = loadSnapshot();
    row(board, name).cost = cost;
    writeFileSync(join(root, 'data/benchmarks.json'), JSON.stringify(board));
    const logs = [];
    const generate = () => refreshModels({ root, fetchPage: false, log: { log: l => logs.push(l), error: assert.fail } });
    await generate();
    const read = () => outputs.map(path => readFileSync(join(root, path)));
    const before = read();
    const table = JSON.parse(before.at(-1));
    for (const tier of ['standard', 'deep']) {
      assert.equal(JSON.parse(runPick(table, ['--tier', tier, '--role', 'plan', '--json']).stdout).effort, 'high');
    }
    assert.equal(table.tiers.standard.execute[0].model, 'gpt-6.2-sol');
    assert.equal(table.tiers.standard.execute[0].effort, execute.toLowerCase());
    assert.ok(logs.join('\n').includes(`→ ${moved}, score`), logs.join('\n'));
    for (const index of [0, 2, 3]) {
      const text = before[index].toString();
      const standard = text.split('\n').find(line => line.startsWith('| Standard |'));
      assert.ok(standard.split(' | ')[3].startsWith('gpt-6.2-sol ' + execute));
      for (const tier of ['Standard', 'Deep']) {
        assert.ok(text.split('\n').find(line => line.startsWith('| ' + tier + ' |')).split(' | ')[2].startsWith('Opus 5.6 High'));
      }
    }
    assert.ok(before[1].toString().includes(mechanical));
    await generate();
    assert.deepEqual(read(), before);
  });
}

function competition(score) {
  const data = loadLiveBench();
  const board = loadSnapshot();
  const p = loadPolicy();
  for (const tier of Object.values(p.routing.tiers)) {
    for (const rule of tier.execute) if (rule.tool === 'Claude Code') rule.families.push('fable');
  }
  for (const [model, quality, cost] of [['Opus', 100, 10], ['Sonnet', score, 1], ['Haiku', 10, 10], ['Fable', 100, 0.001]]) {
    const name = model + ({ Fable: ' 5.2', Haiku: ' 5.5' }[model] ?? ' 5.6');
    const source = data.models['claude-' + name.toLowerCase().replace(' ', '-')];
    source.executor.fill(quality);
    source.perSuccess.coding = cost;
    if (p.routing.models[name]) p.routing.models[name].instructionFollowing = quality;
    for (const r of board.rows.filter(r => r.name.startsWith(name))) Object.assign(r, { score: quality, cost: 1 });
  }
  return pickTable(p, data, board).tiers;
}

for (const [tier, attempt] of [['standard', 1], ['standard', 3], ['deep', 1]]) {
  test(`${tier} attempt ${attempt} includes exactly 90% and excludes Fable`, () => {
    for (const score of [90, 89.9999, 90.0001]) {
      const winner = competition(score)[tier].execute.find(c => c.tool === 'Claude Code' && c.fromAttempt === attempt);
      assert.equal(winner?.model, score < 90 ? 'Opus 5.6' : 'Sonnet 5.6');
    }
  });
}

test('Mechanical admits the same efficient candidate below the floor', () => {
  assert.equal(competition(89).mechanical.execute[1].model, 'Sonnet 5.6');
  const haiku = pickTable(policy, live).tiers.mechanical.execute[1];
  assert.equal(haiku.effort, null);
  assert.equal(haiku.costPerStep, live.models['claude-haiku-5.5'].perSuccess.coding / policy.routing.tools['Claude Code'].weeklyApiDollars * 100);
});

// Astra runs only when asked, so a test that ranks Astra lifts that limit first.
function openPolicy() {
  const p = loadPolicy();
  p.routing.onlyWhenAsked = ['fable'];
  return p;
}

test('new exact versions compete and ties prefer measured, lower effort then ID across permutations', () => {
  const board = loadSnapshot();
  const data = loadLiveBench();
  for (const version of ['6.10', '6.9']) {
    data.models['gpt-' + version + '-astra'] = { ...data.models['gpt-6.3-astra'], executor: Array(5).fill(99), perSuccess: { coding: 1e-8, research: 1e-8 } };
    for (const r of board.rows.filter(r => r.name.startsWith('GPT-6.3 Astra'))) {
      board.rows.push({ ...r, name: r.name.replace('6.3', version), score: 99, cost: 1 });
    }
  }
  for (let i = 0; i < board.rows.length; i++) {
    board.rows.push(board.rows.shift());
    const table = pickTable(openPolicy(), data, board);
    const winner = table.tiers.standard.execute[0];
    assert.equal(winner.model, 'gpt-6.10-astra');
    assert.equal(winner.effort, 'medium');
    assert.equal(winner.costPerStep, 1e-8 / policy.routing.tools.Codex.weeklyApiDollars * 100);
    assert.doesNotMatch(runPick(table, ['--tier', 'standard', '--role', 'execute']).stdout, /step: 0%/);
  }
});

test('invalid scores, costs, rows and scales stop ranking', () => {
  for (const invalid of [0, -1, NaN, Infinity, null, undefined]) {
    const board = loadSnapshot();
    row(board, 'GPT-6.3 Astra Medium').cost = invalid;
    assert.throws(() => pickTable(policy, live, board), /cost/i);
  }
  const data = loadLiveBench();
  data.models['claude-sonnet-5.5'].executor[0] = Infinity;
  assert.throws(() => pickTable(policy, data), /score/);
  for (const floor of [0, 1.1, NaN]) {
    const p = loadPolicy();
    p.routing.qualityFloor = floor;
    assert.throws(() => pickTable(p, live), /qualityFloor/);
  }
});

test('a measured model wins an exact tie until the provisional model has its own data', () => {
  const p = loadPolicy();
  const data = loadLiveBench();
  const board = loadSnapshot();
  const astra = p.routing.models['gpt-6.3-astra'];
  // Equal costs drop the older version by default; a saving of 0 lets both reach the tie.
  p.routing.olderVersionSaving = 0;
  astra.standIn = { livebench: 'gpt-6.2-astra', costScale: 1 };
  astra.allowanceScale = 1;
  data.models['gpt-6.2-astra'] = data.models['gpt-6.3-astra'];
  delete data.models['gpt-6.3-astra'];
  data.models['gpt-6.2-astra'].planner.fill(100);
  astra.instructionFollowing = 100;
  data.models['gpt-6.4-astra'] = structuredClone(data.models['gpt-6.2-astra']);
  for (const r of board.rows.filter(r => r.name.startsWith('GPT-6.3 Astra'))) {
    Object.assign(r, { score: 100, cost: 1 });
    board.rows.push({ ...r, name: r.name.replace('6.3', '6.4') });
  }
  const plan = () => pickTable(p, data, board).tiers.deep.plan.find(c => c.tool === 'Codex');
  assert.equal(plan().model, 'gpt-6.4-astra');
  data.models['gpt-6.3-astra'] = structuredClone(data.models['gpt-6.2-astra']);
  astra.allowanceScale = 3;
  astra.standIn.costScale = 0.8;
  assert.equal(plan().model, 'gpt-6.3-astra');
  assert.equal(plan().provisional, false);
  assert.equal(plan().costPerStep, data.models['gpt-6.3-astra'].perSuccess.research / (p.routing.tools.Codex.weeklyApiDollars * 3) * 100);
});

test('a fixed Claude planner cannot opt into Fable', () => {
  const p = loadPolicy();
  const rule = p.routing.tiers.deep.plan.find(cell => cell.tool === 'Claude Code' && !cell.role);
  rule.model = 'Fable 5.2';
  assert.throws(() => pickTable(p, live), /No eligible planner for deep in Claude Code/);
});

for (const score of [-0.01, 5050]) {
  test(`rejects CursorBench score ${score} outside 0 to 100`, () => {
    const board = loadSnapshot();
    row(board, 'GPT-6.3 Astra Medium').score = score;
    assert.throws(() => pickTable(policy, live, board), /score.*Astra Medium/);
  });
}

// Opus 5.5 and 5.6 score the same here, so the cheaper one wins whenever both may compete.
function olderOpus(liveCost, boardCost, newestLive = 10, newestBoard = 10, tier = 'deep') {
  const data = loadLiveBench();
  const board = loadSnapshot();
  const p = loadPolicy();
  for (const [name, live, price] of [['Opus 5.6', newestLive, newestBoard], ['Opus 5.5', liveCost, boardCost]]) {
    p.routing.models[name].instructionFollowing = 100;
    const source = data.models['claude-' + name.toLowerCase().replace(' ', '-')];
    source.executor.fill(100);
    source.perSuccess.coding = live;
    for (const r of board.rows.filter(r => r.name.startsWith(name + ' '))) Object.assign(r, { score: 100, cost: typeof price === 'number' ? price : price[r.effort] ?? 10 });
  }
  return pickTable(p, data, board).tiers[tier].execute.find(c => c.tool === 'Claude Code').model;
}

test('an older version competes only when both cost sources show the saving', () => {
  assert.equal(olderOpus(7.4, 7.4), 'Opus 5.5');
  assert.equal(olderOpus(7.6, 5), 'Opus 5.6');
  assert.equal(olderOpus(5, 7.6), 'Opus 5.6');
  assert.equal(olderOpus(0.45, 0.45, 0.6, 0.6), 'Opus 5.5', 'exactly 25% counts, whatever the rounding');
});

test('an older version is compared with the newest at the same effort', () => {
  // At Medium 5.5 saves 10% on 5.6. Against 5.6 at High it would look 55% cheaper.
  assert.equal(olderOpus(10, { high: 10, medium: 4.5 }, 10, { high: 10, medium: 5 }, 'standard'), 'Opus 5.6');
});

test('extra usage on the subscription counts as a saving for an older version', () => {
  const pick = allowanceScale => {
    const p = loadPolicy();
    const data = loadLiveBench();
    const board = loadSnapshot();
    p.routing.models['gpt-6.3-astra'].allowanceScale = allowanceScale;
    p.routing.models['gpt-6.4-astra'] = { ...p.routing.models['gpt-6.3-astra'], livebench: 'gpt-6.4-astra', allowanceScale: 1 };
    data.models['gpt-6.4-astra'] = data.models['gpt-6.3-astra'];
    for (const r of board.rows.filter(r => r.name.startsWith('GPT-6.3 Astra'))) board.rows.push({ ...r, name: r.name.replace('6.3', '6.4') });
    return pickTable(p, data, board).tiers.deep.plan.find(c => c.tool === 'Codex').model;
  };
  assert.equal(pick(3), 'gpt-6.3-astra');
  assert.equal(pick(1.2), 'gpt-6.4-astra');
});

test('the rule holds at default effort too, on both cost sources', () => {
  const pick = (liveCost, boardCost) => {
    const p = loadPolicy();
    const data = loadLiveBench();
    const board = loadSnapshot();
    p.routing.tiers.mechanical.execute.find(rule => rule.defaultFamily).families = [];
    p.routing.models['Haiku 5.6'] = { ...p.routing.models['Haiku 5.5'], livebench: 'claude-haiku-5.6' };
    data.models['claude-haiku-5.6'] = structuredClone(data.models['claude-haiku-5.5']);
    data.models['claude-haiku-5.6'].perSuccess.coding *= liveCost;
    for (const r of board.rows.filter(r => r.name.startsWith('Haiku 5.5'))) board.rows.push({ ...r, name: r.name.replace('5.5', '5.6'), cost: r.cost * boardCost });
    return pickTable(p, data, board).tiers.mechanical.execute.find(c => c.tool === 'Claude Code').model;
  };
  assert.equal(pick(1.5, 1.5), 'Haiku 5.5');
  assert.equal(pick(1.5, 0.5), 'Haiku 5.6');
  assert.equal(pick(1.2, 1.5), 'Haiku 5.6');
});

test('a missing or impossible saving for older versions stops ranking', () => {
  for (const saving of [undefined, -0.1, 1, NaN, '0.25']) {
    const p = loadPolicy();
    p.routing.olderVersionSaving = saving;
    assert.throws(() => pickTable(p, live), /olderVersionSaving/);
  }
});

test('no shipped route goes above High, and a route that asks for more stops ranking', () => {
  const cells = Object.values(pickTable(policy, live).tiers).flatMap(slots => Object.values(slots).flat());
  assert.ok(cells.length > 0);
  for (const cell of cells) assert.ok([null, 'low', 'medium', 'high'].includes(cell.effort), `${cell.model} ${cell.effort}`);
  const ranked = loadPolicy();
  ranked.routing.tiers.deep.execute[0].efforts.push('extra-high');
  assert.throws(() => pickTable(ranked, live), /deep execute asks for extra-high, above maxEffort high/);
  const fixed = loadPolicy();
  fixed.routing.tiers.deep.plan.find(cell => cell.model).effort = 'extra-high';
  assert.throws(() => pickTable(fixed, live), /deep plan asks for extra-high, above maxEffort high/);
  fixed.routing.maxEffort = 'extra-high';
  assert.equal(pickTable(fixed, live).tiers.deep.plan.find(c => c.tool === 'Claude Code').effort, 'extra-high');
});

test('cost decides the effort as well as the model', () => {
  const board = loadSnapshot();
  for (const name of ['GPT-6.3 Astra Medium', 'GPT-6.2 Sol Medium']) row(board, name).cost = 4;
  const { model, effort } = pickTable(policy, live, board).tiers.standard.execute[0];
  assert.deepEqual({ model, effort }, { model: 'gpt-6.2-sol', effort: 'high' });
});

test('a missing or unknown effort limit stops ranking', () => {
  for (const limit of [undefined, null, 'huge']) {
    const p = loadPolicy();
    p.routing.maxEffort = limit;
    assert.throws(() => pickTable(p, live), /Invalid maxEffort/);
  }
});

test('Astra never wins an automatic route, however cheap, and stays listed for the author to ask for', () => {
  const board = loadSnapshot();
  for (const r of board.rows.filter(r => r.name.startsWith('GPT-6.3 Astra'))) Object.assign(r, { score: 100, cost: 0.01 });
  const slots = p => Object.values(pickTable(p, live, board).tiers).flatMap(tier => Object.values(tier).flat());
  const astra = slots(loadPolicy()).filter(c => c.model === 'gpt-6.3-astra');
  assert.deepEqual(astra.map(c => [c.tool, c.effort, c.askOnly]), [['Codex', 'high', true], ['Codex', 'high', true]]);
  assert.ok(slots(openPolicy()).some(c => c.model === 'gpt-6.3-astra' && !c.askOnly), 'without the limit Astra would win');
});

test('a missing or unknown ask-only family stops ranking', () => {
  for (const families of [undefined, 'astra', ['gemini']]) {
    const p = loadPolicy();
    p.routing.onlyWhenAsked = families;
    assert.throws(() => pickTable(p, live), /Invalid onlyWhenAsked/);
  }
});

test('askOnly must be exactly true, and never on the default route', () => {
  const text = loadPolicy();
  text.routing.tiers.standard.plan.at(-1).askOnly = 'yes';
  assert.throws(() => pickTable(text, live), /askOnly must be true/);
  const first = loadPolicy();
  first.routing.tiers.standard.plan.reverse();
  assert.throws(() => pickTable(first, live), /first standard plan route cannot be askOnly/);
});

test('an /improve role above High, or on an ask-only model, is refused', () => {
  for (const [change, error] of [[{ family: 'astra' }, /ceiling names astra/], [{ effort: 'max' }, /ceiling asks for max/], [{ effort: 'extra-high' }, /ceiling asks for extra-high/]]) {
    const p = loadPolicy();
    Object.assign(p.roles.ceiling[1], change);
    assert.throws(() => pair(loadSnapshot(), p), error);
  }
});
