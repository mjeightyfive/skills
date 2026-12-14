// The model picker answers which model, effort and tool the role tables give one step, and
// refuses a slot the tables do not give a tool. These tests run it as a runner would: through
// `skills-setup models pick` in this checkout, and through the scope skill's script in a project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLiveBench, loadPolicy, loadSnapshot, pickTable, roleNumbers, routingCells } from '../bin/models.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin', 'cli.mjs');
const SCRIPT = join(ROOT, 'skills', 'scope', 'scripts', 'pick-model.mjs');
const policy = loadPolicy(ROOT);
const livebench = loadLiveBench(ROOT);

function run(file, args) {
  const r = spawnSync(process.execPath, [file, ...args], { cwd: ROOT, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const cli = (...args) => run(CLI, ['models', 'pick', ...args]);
const pickJson = (file, args) => {
  const r = run(file, [...args, '--json']);
  return { code: r.code, json: r.out ? JSON.parse(r.out) : null, err: r.err };
};

const prices = loadSnapshot(ROOT).rows;
function cost(model, role, tool, effort) {
  const base = roleNumbers(policy, livebench, model, role, tool).quota;
  if (!effort) return base;
  const name = model === 'gpt-6.3-astra' ? 'GPT-6.3 Astra' : model;
  const price = level => prices.find(row => row.name.startsWith(name + ' ') && row.effort === level).cost;
  return base * (price(effort) / price('high'));
}

test('each tier and role gets the model, effort, tool and cost the tables give it', () => {
  const cases = [
    [['deep', 'plan', 'Codex', 1], { model: 'gpt-6.3-astra', effort: 'high', tool: 'Codex', from: 'planner' }],
    [['deep', 'review', 'Claude Code', 1], { model: 'Opus 5.5', effort: 'high', tool: 'Claude Code', from: 'planner' }],
    [['deep', 'execute', 'Claude Code', 1], { model: 'Opus 5.5', effort: 'high', tool: 'Claude Code', from: 'executor' }],
    [['deep', 'execute', 'Claude Code', 3], { model: 'Opus 5.5', effort: 'extra-high', tool: 'Claude Code', from: 'executor' }],
    [['standard', 'execute', 'Claude Code', 3], { model: 'Opus 5.5', effort: 'high', tool: 'Claude Code', from: 'executor' }],
    [['standard', 'execute', 'Codex', 3], { model: 'gpt-6.3-astra', effort: 'high', tool: 'Codex', from: 'executor' }],
    [['standard', 'plan', 'Codex', 1], { model: 'gpt-6.3-astra', effort: 'high', tool: 'Codex', from: 'planner' }],
    [['standard', 'execute', 'Codex', 1], { model: 'gpt-6.3-astra', effort: 'medium', tool: 'Codex', from: 'executor' }],
    [['standard', 'execute', 'Claude Code', 1], { model: 'Opus 5.5', effort: 'medium', tool: 'Claude Code', from: 'executor' }],
    [['mechanical', 'execute', 'Codex', 1], { model: 'gpt-6.3-astra', effort: 'low', tool: 'Codex', from: 'executor' }],
    [['mechanical', 'execute', 'Claude Code', 1], { model: 'Haiku 5.5', effort: null, tool: 'Claude Code', from: 'executor' }],
  ];
  for (const [[tier, role, tool, attempt], want] of cases) {
    const { code, json } = pickJson(CLI, ['models', 'pick', '--tier', tier, '--role', role, '--tool', tool, '--attempt', String(attempt)]);
    const label = `${tier} ${role} ${tool} attempt ${attempt}`;
    assert.equal(code, 0, label);
    assert.equal(json.model, want.model, label);
    assert.equal(json.effort, want.effort, label);
    assert.equal(json.tool, want.tool, label);
    assert.equal(json.provisional, tool === 'Codex', label);
    assert.equal(json.costPerStep, cost(want.model, want.from, want.tool, want.effort), label);
  }
});

test('a Codex execute step on Deep before two failed tries is refused, naming the table answer', () => {
  const r = cli('--tier', 'deep', '--role', 'execute', '--tool', 'codex', '--attempt', '1');
  assert.equal(r.code, 1);
  assert.equal(r.out, '');
  assert.equal(r.err.trim(), 'refused: Deep: the table gives Codex no executor; use Opus 5.5 High (Claude Code)');
  const j = pickJson(CLI, ['models', 'pick', '--tier', 'deep', '--role', 'execute', '--tool', 'codex', '--attempt', '2']);
  assert.equal(j.code, 1);
  assert.equal(j.json.refused, 'Deep: the table gives Codex no executor; use Opus 5.5 High (Claude Code)');
  assert.deepEqual(j.json.use, { model: 'Opus 5.5', effort: 'high', tool: 'Claude Code' });
});

test('a role the tables give no tool, or no model at all, is refused', () => {
  const refused = (args) => {
    const r = cli(...args);
    assert.equal(r.code, 1, args.join(' '));
    return r.err.trim();
  };
  assert.equal(cli('--tier', 'deep', '--role', 'plan', '--tool', 'claude-code').code, 0);
  assert.equal(refused(['--tier', 'deep', '--role', 'review', '--tool', 'Codex']), 'refused: Deep: the table gives Codex no plan reviewer; use Opus 5.5 High (Claude Code, to review once)');
  assert.equal(refused(['--tier', 'mechanical', '--role', 'plan']), 'refused: Mechanical: the table gives no planner: the plan is already written');
  assert.match(refused(['--tier', 'standard', '--role', 'review']), /^refused: Standard: the table gives no plan reviewer; review the work as Verifying/);
  assert.match(refused(['--tier', 'mechanical', '--role', 'review', '--tool', 'Codex']), /^refused: Mechanical: the table gives Codex no plan reviewer/);
});

test('without a tool the answer is the table first choice, and the retry row from attempt 3', () => {
  assert.equal(pickJson(CLI, ['models', 'pick', '--tier', 'deep', '--role', 'execute']).json.model, 'Opus 5.5');
  assert.equal(pickJson(CLI, ['models', 'pick', '--tier', 'deep', '--role', 'execute', '--attempt', '3']).json.model, 'Opus 5.5');
  assert.equal(pickJson(CLI, ['models', 'pick', '--tier', 'standard', '--role', 'execute']).json.model, 'gpt-6.3-astra');
});

test('the text answer prints the model, effort, tool and cost per step', () => {
  const r = cli('--tier', 'standard', '--role', 'execute', '--tool', 'Codex');
  assert.equal(r.code, 0);
  assert.match(r.out, /^model: gpt-6\.3-astra$/m);
  assert.match(r.out, /^effort: Medium$/m);
  assert.match(r.out, /^tool: Codex$/m);
  assert.match(r.out, /^cost per step: [\d.]+% of a week of ChatGPT Pro 5x, per coding step$/m);
});

test('a wrong tier, role, tool or attempt is a usage error, never a refusal', () => {
  for (const args of [
    ['--tier', 'huge', '--role', 'execute'],
    ['--tier', 'deep', '--role', 'run'],
    ['--tier', 'deep', '--role', 'execute', '--tool', 'Cursor'],
    ['--tier', 'deep', '--role', 'execute', '--attempt', '0'],
    ['--tier', 'deep'],
  ]) {
    const r = cli(...args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.err, /usage: skills-setup models pick/);
  }
});

test('every answer is a cell of the effort table, and the project script gives the same answers', () => {
  const cells = routingCells(policy);
  const listed = (tier, role) => {
    const text = role === 'execute' ? cells[tier].execute : cells[tier].plan;
    return text.split(' · ');
  };
  for (const tier of ['deep', 'standard', 'mechanical']) {
    for (const role of ['plan', 'review', 'execute']) {
      for (const tool of ['Claude Code', 'Codex']) {
        for (const attempt of ['1', '2', '3']) {
          const args = ['--tier', tier, '--role', role, '--tool', tool, '--attempt', attempt];
          const fromCli = pickJson(CLI, ['models', 'pick', ...args]);
          const fromScript = pickJson(SCRIPT, args);
          assert.deepEqual(fromScript, fromCli, args.join(' '));
          if (fromCli.code !== 0) continue;
          const { model, tool: t, when } = fromCli.json;
          const effort = pickTable(policy, livebench).tiers[tier][role].find((c) => c.model === model && c.tool === t && c.effort === fromCli.json.effort).effortLabel;
          const cell = `${model}${effort ? ` ${effort}` : ''} (${t}${when ? `, ${when}` : ''})`;
          assert.ok(listed(tier, role).includes(cell), `${args.join(' ')} gave ${cell}, not in ${listed(tier, role).join(' · ')}`);
        }
      }
    }
  }
});

test('a routing cell with a role or an attempt where none belongs fails loudly', () => {
  const withTier = (tiers) => ({ ...policy, routing: { ...policy.routing, tiers: { ...policy.routing.tiers, ...tiers } } });
  assert.throws(
    () => routingCells(withTier({ standard: { plan: [], execute: [{ model: 'gpt-6.3-astra', role: 'review' }] } })),
    /only a plan cell may say "review"/,
  );
  assert.throws(
    () => routingCells(withTier({ standard: { plan: [], execute: [{ model: 'gpt-6.3-astra', fromAttempt: 1 }] } })),
    /fromAttempt 1/,
  );
  assert.throws(
    () => routingCells(withTier({ standard: { plan: [], execute: [{ model: 'gpt-6.3-astra', onlyWhenOut: 'Cursor' }] } })),
    /onlyWhenOut "Cursor"/,
  );
});

test('after two failed tries a Deep step goes to the retry row only, and a plan is reviewed once', () => {
  const r = cli('--tier', 'deep', '--role', 'execute', '--tool', 'Claude Code', '--attempt', '3');
  assert.equal(r.code, 0);
  assert.match(r.out, /^effort: Extra High$/m);
  assert.equal(cli('--tier', 'deep', '--role', 'execute', '--tool', 'Codex', '--attempt', '3').code, 1);
  const again = cli('--tier', 'deep', '--role', 'review', '--tool', 'Claude Code', '--attempt', '2');
  assert.equal(again.code, 1);
  assert.match(again.err, /refused: Deep: the table reviews a plan once/);
});

test('every cell of the effort table can be picked with its own tool', t => {
  const evidence = reading(t);
  const cells = routingCells(policy);
  for (const tier of ['deep', 'standard', 'mechanical']) {
    const listed = { execute: cells[tier].execute.split(' · '), plan: cells[tier].plan.startsWith('none') ? [] : cells[tier].plan.split(' · ') };
    const answers = new Set();
    for (const role of ['plan', 'review', 'execute']) {
      for (const tool of ['Claude Code', 'Codex']) {
        for (const attempt of ['1', '2', '3']) {
          const r = cli('--tier', tier, '--role', role, '--tool', tool, '--attempt', attempt, ...(attempt === '2' ? evidence : []));
          const fields = Object.fromEntries(r.out.split('\n').filter(Boolean).map((l) => l.split(/: (.*)/s).slice(0, 2)));
          if (r.code !== 0) continue;
          const label = { xhigh: 'Extra High', high: 'High' }[fields.effort] ?? fields.effort;
          const effort = label.startsWith('none') ? '' : ` ${label}`;
          answers.add(`${fields.model}${effort} (${fields.tool}${fields.when ? `, ${fields.when}` : ''})`);
        }
      }
    }
    for (const cell of [...listed.plan, ...listed.execute]) assert.ok(answers.has(cell), `${tier}: no pick gives ${cell}`);
  }
});

test('a tool with stray characters or an attempt too large to count exactly is a usage error', () => {
  assert.equal(cli('--tier', 'deep', '--role', 'execute', '--tool', 'Co!dex').code, 2);
  assert.equal(cli('--tier', 'deep', '--role', 'execute', '--attempt', '9007199254740993').code, 2);
  assert.equal(cli('--tier', 'deep', '--role', 'execute', '--tool', 'Co\ndex').code, 2);
  assert.equal(cli('--tier', 'deep', '--role', 'execute', '--tool', 'CLAUDE_code').code, 0);
});

test('the planner script prints Codex effort values for both tiers', () => {
  for (const [tier, effort] of [['deep', 'high'], ['standard', 'high']]) {
    const result = run(SCRIPT, ['--tier', tier, '--role', 'plan']);
    assert.equal(result.code, 0);
    assert.match(result.out, /^model: gpt-6\.3-astra$/m);
    assert.match(result.out, new RegExp(`^effort: ${effort}$`, 'm'));
  }
});

function reading(t) {
  const dir = mkdtempSync(join(tmpdir(), 'account-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'reading.json');
  const window = { usedPercent: 20, resetAt: new Date(Date.now() + 3600000).toISOString() };
  writeFileSync(file, JSON.stringify({ account: 'current', readAt: new Date().toISOString(), weekly: window, fiveHour: window, fableWeekly: { ...window, included: true } }));
  return ['--reading', file, '--account', 'current', '--estimate-high', '4', '--reserve', '8'];
}

test('both pickers agree on Claude plans with and without included Fable', t => {
  const evidence = reading(t);
  for (const [tier, extra, model, effort] of [
    ['deep', evidence, 'Fable 5.2', 'high'], ['standard', evidence, 'Opus 5.5', 'high'],
    ['deep', [], 'Opus 5.5', 'extra-high'], ['standard', [], 'Opus 5.5', 'high'],
  ]) {
    const args = ['--tier', tier, '--role', 'plan', '--tool', 'Claude Code', ...extra];
    assert.deepEqual(cli(...args), run(SCRIPT, args));
    const result = pickJson(SCRIPT, args);
    assert.deepEqual(result, pickJson(CLI, ['models', 'pick', ...args]));
    assert.equal(result.code, 0);
    assert.equal(result.json.model, model);
    assert.equal(result.json.effort, effort);
  }
});

test('old routes and refusals survive except approved changes', () => {
  const fixture = JSON.parse(readFileSync(join(ROOT, 'test/fixtures/picker-047.json')));
  for (const [tier, role, tool, attempt, code, answer, effort] of fixture.cases) {
    const result = pickJson(SCRIPT, ['--tier', tier, '--role', role, '--tool', tool, '--attempt', attempt]);
    const changedPlan = role === 'plan' && tier !== 'mechanical';
    const deep = tier === 'deep' && role === 'execute';
    const retry = role === 'execute' && attempt === '3' && tier !== 'mechanical';
    assert.equal(result.code, changedPlan ? 0 : deep && tool === 'Codex' ? 1 : retry ? 0 : code);
    if (changedPlan || deep || retry || (role === 'execute' && tool === 'Codex' && tier === 'mechanical')) continue;
    assert.equal(result.json.model ?? result.json.refused, answer);
    assert.equal(result.json.effort, effort ?? (code ? undefined : null));
  }
});

for (const flag of ['--estimate-high', '--reserve']) {
  test(`both pickers reject malformed ${flag} percentages`, () => {
    for (const value of ['-1', '4%', '100.01']) {
      const args = ['--tier', 'deep', '--role', 'plan', flag, value];
      for (const result of [run(SCRIPT, args), cli(...args)]) {
        assert.equal(result.code, 2, result.err);
        assert.ok(result.err.includes(flag + ' needs a percentage'), result.err);
      }
    }
  });
}
