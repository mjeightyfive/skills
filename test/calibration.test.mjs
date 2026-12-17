import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashBlock, renderPolicySection } from '../bin/agents-md.mjs';
import {
  ESTIMATE_KEYS, RESULT_KEYS, SAVINGS_KEYS, adviseTime, adviseUsage, checkLog, dataDir, modelKey, report,
  stageSamples, toolKey,
} from '../bin/calibration.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, '../bin/cli.mjs');
const fixture = (name) => join(HERE, 'fixtures/calibration', name);
const TODAY = { today: '2026-12-02' };
const load = (name) => checkLog(readFileSync(fixture(name), 'utf8'), TODAY);
const sampleAt = (result, line) => result.samples.find((s) => s.line === line);
const tmp = () => mkdtempSync(join(tmpdir(), 'calibration-'));
const cli = (args, env = {}) =>
  spawnSync('node', [CLI, 'calibration', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

test('rows with no kind are legacy: counted, never failed, never samples', () => {
  const result = load('valid.jsonl');
  assert.equal(result.total, 16);
  assert.equal(result.legacy, 2);
  assert.deepEqual(result.errors, []);
  assert.equal(result.estimates.length, 8);
  assert.equal(result.results.length, 6);
});

test('an estimate and a result with one id make one sample with a computed actual', () => {
  const s = sampleAt(load('valid.jsonl'), 5);
  assert.deepEqual({ actual: s.actual, likely: s.likely, inRatio: s.inRatio }, { actual: 3, likely: 4, inRatio: true });
});

test('one result covering two estimates sums their likely estimates', () => {
  const result = load('valid.jsonl');
  const s = sampleAt(result, 8);
  assert.deepEqual({ actual: s.actual, likely: s.likely, inRatio: s.inRatio }, { actual: 4, likely: 4, inRatio: true });
  const t = result.timeSamples.find((x) => x.line === 8);
  assert.deepEqual({ actual: t.actual, likely: t.likely }, { actual: 25, likely: 20 });
});

test('a change of 0 is a sample kept out of ratios', () => {
  const s = sampleAt(load('valid.jsonl'), 10);
  assert.equal(s.actual, 0);
  assert.equal(s.inRatio, false);
});

test('after < before is a reset, not a sample', () => {
  assert.equal(sampleAt(load('valid.jsonl'), 12), undefined);
});

test('shared_account: true is a sample kept out of ratios', () => {
  const s = sampleAt(load('valid.jsonl'), 14);
  assert.equal(s.actual, 4);
  assert.equal(s.inRatio, false);
});

test('an estimate older than 7 days with no result is an orphan', () => {
  const result = load('valid.jsonl');
  assert.deepEqual(result.orphans, [{ line: 15, id: 'e7' }]);
  assert.match(report(result).join('\n'), /line 15: estimate e7 has no result after 7 days/);
});

test('unknown keys, est_pct out of order, missing covers and missing keys are errors', () => {
  const result = load('invalid.jsonl');
  assert.deepEqual(result.errors.map((e) => e.line), [2, 3, 4, 5, 6, 7]);
  const at = (line) => result.errors.find((e) => e.line === line).problems.join();
  assert.match(at(2), /unknown key actual_pct/);
  assert.match(at(3), /est_pct must be ordered/);
  assert.match(at(4), /covers nope, which no estimate row has/);
  assert.match(at(5), /missing est_min/);
  assert.match(at(6), /kind must be/);
  assert.match(at(7), /not JSON/);
});

test('the summary line counts every class', () => {
  assert.equal(
    report(load('valid.jsonl'))[0],
    'rows 16, legacy 2, estimates 8, results 6, samples 4, samples in ratios 2, time samples 4, orphans 1, errors 0',
  );
});

test('the check exits 0 on a valid log and leaves it untouched, non-zero on errors', () => {
  const file = fixture('valid.jsonl');
  const before = readFileSync(file, 'utf8');
  const mtime = statSync(file).mtimeMs;
  const out = execFileSync('node', [CLI, 'calibration', '--file', file], { encoding: 'utf8' });
  assert.match(out, /rows 16, legacy 2, estimates 8, results 6/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(statSync(file).mtimeMs, mtime);
  const bad = cli(['--file', fixture('invalid.jsonl')]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /errors 6/);
});

const ESTIMATE = {
  repo: 'skills', task: 'calibration learning', stage: 'step 2', tool: 'Claude Code', model: 'opus',
  effort: 'medium', limit: '5h window', plan: 'Max 5x', est_pct: [2, 4, 7], est_min: [10, 20, 40], basis: 'guess',
};

test('an installed scope script checks, advises and appends like the CLI', (t) => {
  const dir = tmp();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, 'calibration.mjs');
  copyFileSync(resolve(HERE, '../skills/scope/scripts/calibration.mjs'), script);
  const standalone = (args) => spawnSync('node', [script, ...args], { cwd: dir, encoding: 'utf8' });

  for (const args of [
    ['--file', fixture('valid.jsonl')],
    ['--file', fixture('invalid.jsonl')],
    ['advise', '--tool', 'Claude Code', '--model', 'opus', '--plan', 'Max 5x', '--file', fixture('advise.jsonl')],
  ]) {
    const { status, stdout, stderr } = cli(args);
    const local = standalone(args);
    assert.deepEqual([local.status, local.stdout, local.stderr], [status, stdout, stderr]);
  }

  const add = ['add', 'estimate', '--json', JSON.stringify({ ...ESTIMATE, date: TODAY.today }), '--file'];
  const cliLog = join(dir, 'cli.jsonl');
  const localLog = join(dir, 'local.jsonl');
  const cliRun = cli([...add, cliLog]);
  const localRun = standalone([...add, localLog]);
  assert.equal(localRun.status, 0, localRun.stderr);
  assert.equal(localRun.stdout, cliRun.stdout);
  assert.equal(readFileSync(localLog, 'utf8'), readFileSync(cliLog, 'utf8'));
});

test('add estimate appends exactly one line, fills kind, id and date, and prints the id', () => {
  const file = join(tmp(), 'log.jsonl');
  writeFileSync(file, '{"legacy":true}\n');
  const run = cli(['add', 'estimate', '--json', JSON.stringify(ESTIMATE), '--file', file]);
  assert.equal(run.status, 0, run.stderr);
  const id = run.stdout.trim();
  assert.match(id, /^skills-\d{8}-calibration-learning-1$/);
  const lines = readFileSync(file, 'utf8').split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], '{"legacy":true}');
  const row = JSON.parse(lines[1]);
  assert.equal(row.kind, 'estimate');
  assert.equal(row.id, id);
  assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/);
  const again = cli(['add', 'estimate', '--json', JSON.stringify(ESTIMATE), '--file', file]);
  assert.equal(again.stdout.trim(), id.replace(/-1$/, '-2'));
});

test('add refuses a bad row and leaves the file byte-identical', () => {
  const file = join(tmp(), 'log.jsonl');
  writeFileSync(file, '{"legacy":true}');
  const before = readFileSync(file);
  for (const [kind, row] of [
    ['estimate', { ...ESTIMATE, est_pct: [5, 4, 7] }],
    ['estimate', { ...ESTIMATE, actual_pct: 3 }],
    ['result', { covers: ['missing'], tool: 'Claude Code', plan: 'Max 5x', limit: '5h window',
      window_pct_before: 1, window_pct_after: 2, cap_pct_before: 1, cap_pct_after: 1,
      duration_min: 5, shared_account: false }],
  ]) {
    const run = cli(['add', kind, '--json', JSON.stringify(row), '--file', file]);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /error/);
    assert.deepEqual(readFileSync(file), before);
  }
});

test('add result requires its covers to exist, then appends', () => {
  const file = join(tmp(), 'log.jsonl');
  const id = cli(['add', 'estimate', '--json', JSON.stringify(ESTIMATE), '--file', file]).stdout.trim();
  const result = {
    covers: [id], tool: 'Claude Code', plan: 'Max 5x', limit: '5h window', window_pct_before: 19,
    window_pct_after: 23, cap_pct_before: 41, cap_pct_after: 42, duration_min: 25, shared_account: false,
  };
  const run = cli(['add', 'result', '--json', JSON.stringify(result), '--file', file]);
  assert.equal(run.status, 0, run.stderr);
  const check = checkLog(readFileSync(file, 'utf8'));
  assert.deepEqual(check.errors, []);
  assert.equal(check.samples[0].actual, 4);
  assert.equal(check.timeSamples[0].actual, 25);
});

test('advise: too few samples, enough samples, and Max 5x scaled from Pro', () => {
  const advise = load('advise.jsonl');
  assert.equal(adviseUsage(advise, { tool: 'Cursor', model: 'gpt', plan: 'Pro' }),
    'scale estimates by 1.17 (3 samples, Pro, measured)');
  assert.equal(adviseUsage(advise, { tool: 'Claude Code', model: 'opus', plan: 'Max 5x' }),
    'scale estimates by 1.14 (3 samples, Max 5x, scaled)');
  assert.equal(adviseUsage(load('valid.jsonl'), { tool: 'Claude Code', model: 'opus', plan: 'Max 5x' }),
    'too few samples (2 of 3): estimate as a guess and say so in basis');
});

test('advise: time ratios group by tool and model only', () => {
  const advise = load('advise.jsonl');
  assert.equal(adviseTime(advise, { tool: 'Claude Code', model: 'opus' }),
    'scale time estimates by 1.30 (3 samples, measured)');
  assert.equal(adviseTime(advise, { tool: 'Cursor', model: 'gpt' }),
    'too few time samples (0 of 3): estimate run time as a guess and say so in basis');
});

test('advise: executor run times are timed apart from interactive ones, in the log and in stage tables', () => {
  const executor = load('executor.jsonl');
  assert.deepEqual(executor.errors, []);
  const lookup = { tool: 'Claude Code', model: 'opus' };
  assert.equal(adviseTime(executor, { ...lookup, run: 'executor' }),
    'scale executor time estimates by 0.10 (3 samples, measured)');
  assert.equal(adviseTime(executor, lookup), 'scale time estimates by 1.30 (3 samples, measured)');
  const table = [
    '| Stage | Model | Estimate, % of window | Actual % | Run time | Runs as |',
    '|---|---|---|---|---|---|',
    '| 1 | Opus 5.5 High (Claude Code, Max 5x) | 1 / 2 / 3 | 2 | 20 min / 2 min | executor |',
    '| 2 | Opus 5.5 High (Claude Code, Max 5x) | 1 / 2 / 3 | 2 | 10 min / 13 min | |',
  ].join('\n');
  assert.deepEqual(stageSamples(table).timeSamples.map(({ actual, likely, run }) => ({ actual, likely, run })), [
    { actual: 2, likely: 20, run: 'executor' },
    { actual: 13, likely: 10, run: 'interactive' },
  ]);
});

test('stage tables: an estimated run time given as the advised range counts, at its middle', () => {
  const row = (time) => `| 1 | gpt-6.1-terra Low (Codex, Plus) | 1 / 2 / 4 | 1 | ${time} | executor |`;
  const table = [
    '| Stage | Model | Estimate, % of window | Actual % | Run time, estimated / actual | Runs as |',
    '|---|---|---|---|---|---|',
    row('0.5 to 6 min / 2 min'),
    row('6 to 13 min / 3 min'),
    row('0.5 min / 1.5 min'),
    row('1 to 2 h / 1 h 30 min'),
    row('6 to 0.5 min / 2 min'),
    row('0.5 to 6 min / 1 to 2 min'),
    row('0.5to6min / 2 min'),
  ].join('\n');
  const found = stageSamples(table);
  assert.deepEqual(found.timeSamples.map(({ likely, actual }) => [likely, actual]), [[3.25, 2], [9.5, 3], [0.5, 1.5], [90, 90]]);
  const advise = { timeSamples: found.timeSamples };
  assert.equal(adviseTime(advise, { tool: 'Codex', model: 'gpt-6.1-terra', run: 'executor' }),
    'scale executor time estimates by 0.93 (4 samples, measured)');
});

function timingTable(rows) {
  return [
    '| Model | Estimate, % of window | Actual % | Run time | Runs as |',
    '|---|---|---|---|---|',
    ...rows.map(([time, run = 'executor']) =>
      `| gpt-6.3-astra Medium (Codex, Pro 5x) | 1 / 2 / 4 | unknown | ${time} | ${run} |`),
  ].join('\n');
}

test('stage times accept seconds in unit order and require the whole duration', () => {
  const actuals = ['53 s', '4 min 21 s', '1 h 2 min 3 s', '5 min', '0.5 min', '5 min 0 s',
    '', 'unknown', '-2 s', '1 s 2 s', '1 s 2 min', '1 to 2 min', '4 min 15 s to focused checks'];
  const table = timingTable(actuals.map(time => [`1 min / ${time}`]));
  assert.deepEqual(stageSamples(table).timeSamples.map(s => s.actual), [53 / 60, 4.35, 62.05, 5, 0.5, 5]);
});

test('only completed actuals accept a single about followed by whitespace', () => {
  const table = timingTable([
    ['1 min / about 8 min'], ['1 min / about 1 h 20 min'], ['1 min / about 4 min 30 s'],
    ['about 1 min / 2 min'], ['about 1 to 2 min / 2 min'], ['1 min / about about 2 min'],
    ['1 min / about2 min'], ['1 min / about 1 to 2 min'], ['1 min / about 40 min, mostly the review'],
  ]);
  assert.deepEqual(stageSamples(table).timeSamples.map(s => s.actual), [8, 80, 4.5]);
});

test('advise prints the historical executor factor without partial or interactive times', (t) => {
  const dir = tmp();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const table = timingTable([
    ['5 to 30 min / 5 min 40 s'], ['0.5 to 6 min / 5 min'], ['0.5 to 6 min / 4 min 21 s'],
    ['0.5 to 6 min / about 8 min'], ['0.5 to 6 min / 4 min 15 s to focused checks'],
    ['0.5 to 6 min / about 40 min, mostly the review'], ['5 min / about 10 min', 'interactive'],
  ]);
  writeFileSync(join(dir, 'stages.md'), table);
  const result = cli(['advise', '--tool', 'Codex', '--model', 'gpt-6.3-astra', '--plan', 'Pro 5x',
    '--run', 'executor', '--plans', dir, '--file', join(dir, 'missing.jsonl')]);
  assert.equal(result.status, 0, result.stderr);
  const expected = 'scale executor time estimates by 0.84 (4 samples, measured)';
  assert.equal(result.stdout.split('\n')[1], expected);
  const found = stageSamples(table);
  assert.equal(adviseTime(found, { tool: 'Codex', model: 'gpt-6.3-astra', run: 'executor' }), expected);
  assert.deepEqual(found.timeSamples.map(({ likely, actual, run }) => [likely, Math.round(actual * 60), run]), [
    [17.5, 340, 'executor'], [3.25, 300, 'executor'], [3.25, 261, 'executor'], [3.25, 480, 'executor'],
    [5, 600, 'interactive'],
  ]);
  const runs = found.timeSamples.filter(s => s.run === 'executor');
  assert.equal(runs.reduce((sum, s) => sum + s.likely, 0), 27.25);
  assert.equal(Math.round(runs.reduce((sum, s) => sum + s.actual, 0) * 60), 1381);
});

test('advise: too few executor samples gives the measured range, not a scaled guess', () => {
  const lines = readFileSync(fixture('executor.jsonl'), 'utf8').split('\n');
  const oneExecutor = checkLog(lines.filter((line) => /"(i\d|e1)"/.test(line)).join('\n'), TODAY);
  assert.equal(adviseTime(oneExecutor, { tool: 'Claude Code', model: 'opus', run: 'executor' }),
    'too few executor time samples (1 of 3): give run time as 0.5 to 6 min, the measured range, not a scaled guess');
  const run = cli(['advise', '--tool', 'Claude Code', '--model', 'opus', '--plan', 'Max 5x', '--run', 'batch',
    '--file', fixture('executor.jsonl')]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /--run must be executor or interactive/);
});

test('checkLog refuses an unknown run value and a result that mixes executor and interactive runs', () => {
  const lines = readFileSync(fixture('executor.jsonl'), 'utf8').trim().split('\n');
  const batch = checkLog(lines[6].replace('"run":"executor"', '"run":"batch"'), TODAY);
  assert.deepEqual(batch.errors, [{ line: 1, problems: ['run must be "executor" or "interactive", got "batch"'] }]);
  const mixed = JSON.parse(lines[1]);
  mixed.id = 'mixed';
  mixed.covers = ['i1', 'e1'];
  const mixedLog = checkLog([lines[0], lines[6], JSON.stringify(mixed)].join('\n'), TODAY);
  assert.deepEqual(mixedLog.errors, [{ line: 3, problems: ['covers estimates from executor and interactive runs'] }]);
});

function weekLine(file, tool, plan) {
  const run = cli(['advise', '--tool', tool, '--model', 'other', '--plan', plan, '--file', fixture(file)]);
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.split('\n')[2];
}

test('advise sums week and window rises across models, including shared readings', () => {
  assert.equal(weekLine('valid.jsonl', 'Claude Code', 'Max 5x'),
    'week points per window point: 0.27 (3 samples, Max 5x, measured)');
});

test('advise reports too few week samples for this tool', () => {
  assert.equal(weekLine('tools.jsonl', 'Claude Codex', 'Max 5x'),
    'too few week samples (1 of 3): give week figures as a guess and say so in basis');
});

test('advise skips a falling week and counts unchanged weeks', () => {
  assert.equal(weekLine('advise.jsonl', 'Cursor', 'Pro'),
    'too few week samples (2 of 3): give week figures as a guess and say so in basis');
});

test('advise excludes week readings from another plan', () => {
  assert.equal(weekLine('advise.jsonl', 'Claude Code', 'pro'),
    'too few week samples (2 of 3): give week figures as a guess and say so in basis');
});

test('advise prints usage, time and week lines from the command', () => {
  const run = cli(['advise', '--tool', 'Claude Code', '--model', 'opus', '--plan', 'Max 5x', '--file', fixture('advise.jsonl')]);
  assert.equal(run.status, 0);
  assert.equal(run.stdout, 'scale estimates by 1.14 (3 samples, Max 5x, scaled)\nscale time estimates by 1.30 (3 samples, measured)\n' +
    'too few week samples (1 of 3): give week figures as a guess and say so in basis\n');
});

test('advise counts "claude-opus-5-5" and "Opus 5.5" as one model, and keeps versions apart', () => {
  const spellings = load('spellings.jsonl');
  const lookup = { tool: 'Claude Code', model: 'Opus 5.5', plan: 'Max 5x' };
  assert.equal(adviseUsage(spellings, lookup), 'scale estimates by 1.14 (3 samples, Max 5x, scaled)');
  assert.equal(adviseTime(spellings, lookup), 'scale time estimates by 1.30 (3 samples, measured)');
  assert.equal(modelKey('claude-opus-5-5'), modelKey('Opus 5.5'));
  for (const [a, b] of [['claude-opus-5-5', 'claude-opus-4-5'], ['Opus 5.5', 'Opus 5'], ['Opus 5.5', 'Sonnet 5.5']]) {
    assert.notEqual(modelKey(a), modelKey(b), `${a} and ${b} are different models`);
  }
});

test('advise counts "Claude Code desktop" and "Claude Code CLI" as "Claude Code", and no other tool', () => {
  const tools = load('tools.jsonl');
  assert.deepEqual(tools.errors, []);
  const lookup = { tool: 'Claude Code', model: 'Opus 5.5', plan: 'Max 5x' };
  assert.equal(adviseUsage(tools, lookup), 'scale estimates by 1.00 (3 samples, Max 5x, measured)');
  assert.equal(adviseTime(tools, lookup), 'scale time estimates by 1.33 (3 samples, measured)');
  assert.notEqual(toolKey('Claude Codex'), toolKey('Claude Code'));
});

test('stageSamples reads the usable rows of a plan file\'s stage table and counts the rest', () => {
  const found = stageSamples(readFileSync(fixture('plans/stages.md'), 'utf8'));
  assert.equal(found.skipped, 2);
  assert.deepEqual(found.samples.map(({ tool, model, plan, actual, likely, inRatio }) => [tool, model, plan, actual, likely, inRatio]), [
    ['Claude Code', 'Opus 5.5', 'Max 5x', 6, 4, true],
    ['Claude Code desktop', 'claude-opus-5-5', 'Max 5x', 3, 2, true],
  ]);
  assert.deepEqual(found.timeSamples.map(({ actual, likely }) => [actual, likely]), [[30, 20], [90, 60]]);
});

test('stageSamples ignores a stage table quoted inside a code fence', () => {
  const table = [
    '| stage | model, effort, tool and plan | estimate, % of window | actual % | run time, estimated / actual |',
    '|---|---|---|---|---|',
    '| 1 | Opus 5.5 High (Claude Code, Max 5x) | 2 / 4 / 6 | 40 | 10 min / 300 min |',
  ];
  for (const fence of ['```', '~~~~']) {
    const found = stageSamples(['# Example', '', fence + 'markdown', ...table, fence, ''].join('\r\n'));
    assert.deepEqual(found, { samples: [], timeSamples: [], skipped: 0 });
  }
  assert.equal(stageSamples(table.join('\n')).samples.length, 1);
  const realRow = table[2].replace('| 40 |', '| 5 |');
  const lineOfRealRow = (found) => found.samples.map(({ line, actual }) => [line, actual]);
  // Only a bare run of the same character, at least as long, closes a fence.
  const longFence = ['````', '```', ...table, '````', ...table.slice(0, 2), realRow];
  assert.deepEqual(lineOfRealRow(stageSamples(longFence.join('\n'))), [[9, 5]]);
  const infoClose = ['```', '```js', ...table, '```', ...table.slice(0, 2), realRow];
  assert.deepEqual(lineOfRealRow(stageSamples(infoClose.join('\n'))), [[9, 5]]);
  const otherChar = ['~~~', '```', ...table, '~~~', ...table.slice(0, 2), realRow];
  assert.deepEqual(lineOfRealRow(stageSamples(otherChar.join('\n'))), [[9, 5]]);
  // A line that opens with an inline code span is not a fence.
  const inlineSpan = ['```advise``` prints a line.', ...table.slice(0, 2), realRow];
  assert.deepEqual(lineOfRealRow(stageSamples(inlineSpan.join('\n'))), [[4, 5]]);
});

test('advise --plans adds stage-table rows to the log and reports what it used', () => {
  const lookup = ['advise', '--tool', 'Claude Code', '--model', 'Opus 5.5', '--plan', 'Max 5x'];
  const both = cli([...lookup, '--plans', fixture('plans'), '--file', fixture('tools.jsonl')]);
  assert.equal(both.status, 0, both.stderr);
  assert.equal(both.stdout, 'scale estimates by 1.17 (5 samples, Max 5x, measured)\n' +
    'scale time estimates by 1.45 (5 samples, measured)\nweek points per window point: 0.00 (3 samples, Max 5x, measured)\nstage tables: 2 rows used, 2 skipped\n');
  const alone = cli([...lookup, '--plans', fixture('plans'), '--file', join(tmp(), 'missing.jsonl')]);
  assert.equal(alone.status, 0, alone.stderr);
  assert.match(alone.stdout, /^too few samples \(2 of 3\).*\ntoo few time samples \(2 of 3\).*\ntoo few week samples \(0 of 3\): give week figures as a guess and say so in basis\nstage tables: 2 rows used, 2 skipped\n$/);
  assert.equal(cli([...lookup, '--plans', join(tmp(), 'nope')]).status, 1);
});

test('the default log lives in $SKILLS_DATA_DIR, or ~/.ai when it is unset or empty', () => {
  assert.equal(dataDir({ SKILLS_DATA_DIR: '/data' }), '/data');
  assert.equal(dataDir({}), join(homedir(), '.ai'));
  assert.equal(dataDir({ SKILLS_DATA_DIR: '' }), join(homedir(), '.ai'));
  const dir = tmp();
  const added = cli(['add', 'estimate', '--json', JSON.stringify(ESTIMATE)], { SKILLS_DATA_DIR: dir });
  assert.equal(added.status, 0, added.stderr);
  assert.equal(readFileSync(join(dir, 'usage-calibration.jsonl'), 'utf8').split('\n').length, 2);
  assert.match(cli([], { SKILLS_DATA_DIR: dir }).stdout, /rows 1, legacy 0, estimates 1/);
});

const TASK = {
  repo: 'sample', task: 'fix a parser', stage: 'whole task', tool: 'local', model: 'standard',
  effort: 'medium', limit: '5h window', plan: 'Pro', est_pct: [2, 3, 4], est_min: [10, 20, 30],
  basis: 'guess', date: TODAY.today,
};
const SAVINGS = {
  policy_version: 'a123', profile: 'core', fixed_tokens: 4200, task_size: 'small',
  task_class: 'parser defects', tier: 'Standard', rework_rounds: 1, outcome: 'pass',
};
const RESULT = {
  tool: TASK.tool, plan: TASK.plan, limit: TASK.limit, window_pct_before: 19, window_pct_after: 23,
  cap_pct_before: 'unknown', cap_pct_after: 'unknown', duration_min: 22, shared_account: false,
};

function tempLog(t) {
  const dir = tmp();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'usage.jsonl');
}

function add(file, kind, row) {
  return cli(['add', kind, '--json', JSON.stringify(row), '--file', file]);
}

function appendEstimate(file, overrides = {}) {
  const run = add(file, 'estimate', { ...TASK, ...overrides });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
}

test('savings metadata round-trips alongside legacy rows and ordinary results', (t) => {
  const file = tempLog(t);
  copyFileSync(fixture('valid.jsonl'), file);
  const id = appendEstimate(file);
  const before = readFileSync(file, 'utf8');
  const added = add(file, 'result', { ...RESULT, covers: [id], savings: SAVINGS });
  assert.equal(added.status, 0, added.stderr);
  assert.equal(added.stdout.trim(), id);
  const after = readFileSync(file, 'utf8');
  assert.ok(after.startsWith(before));
  assert.deepEqual(JSON.parse(after.trimEnd().split('\n').at(-1)).savings, SAVINGS);
  const checked = cli(['--file', file]);
  assert.equal(checked.status, 0, checked.stdout);
  assert.match(checked.stdout, /rows 18, legacy 2, estimates 9, results 7/);
});

test('savings metadata rejects bad fields and bundled results without appending', (t) => {
  const file = tempLog(t);
  const first = appendEstimate(file);
  const second = appendEstimate(file);
  const before = readFileSync(file);
  const cases = [
    [{ ...SAVINGS, extra: true }, [first], /unknown savings key extra/],
    [null, [first], /savings must be an object/],
    [{ ...SAVINGS, profile: undefined }, [first], /savings.profile must be a non-empty string/],
    [{ ...SAVINGS, policy_version: ' ' }, [first], /savings.policy_version must be a non-empty string/],
    [{ ...SAVINGS, task_class: '' }, [first], /savings.task_class must be a non-empty string/],
    [{ ...SAVINGS, fixed_tokens: -1 }, [first], /savings.fixed_tokens must be a nonnegative integer or "unknown"/],
    [{ ...SAVINGS, rework_rounds: 0.5 }, [first], /savings.rework_rounds must be a nonnegative integer or "unknown"/],
    [{ ...SAVINGS, task_size: 'large' }, [first], /savings.task_size must be/],
    [{ ...SAVINGS, tier: 'other' }, [first], /savings.tier must be/],
    [{ ...SAVINGS, outcome: 'done' }, [first], /savings.outcome must be/],
    [{ ...SAVINGS, study: 'trial' }, [first], /savings.study, savings.pair and savings.arm must appear together/],
    [{ ...SAVINGS, study: 'trial', pair: 'p1', arm: 'other' }, [first], /savings.arm must be/],
    [SAVINGS, [first, second], /savings requires exactly one estimate id in covers/],
  ];
  for (const [savings, covers, message] of cases) {
    const run = add(file, 'result', { ...RESULT, covers, savings });
    assert.equal(run.status, 1);
    assert.deepEqual(readFileSync(file), before);
    assert.match(run.stderr, message);
  }
  const wrongKind = add(file, 'estimate', { ...TASK, savings: SAVINGS });
  assert.equal(wrongKind.status, 1);
  assert.match(wrongKind.stderr, /unknown key savings/);
  assert.deepEqual(readFileSync(file), before);
  const unknown = { ...SAVINGS, policy_version: 'unknown', profile: 'unknown', tier: 'unknown',
    fixed_tokens: 'unknown', rework_rounds: 'unknown' };
  const run = add(file, 'result', { ...RESULT, covers: [first], savings: unknown });
  assert.equal(run.status, 0, run.stderr);
});

function taskRows(id, { estimate, result, savings } = {}) {
  return [
    { ...TASK, kind: 'estimate', id, task: `fix ${id}`, note: '', ...estimate },
    { ...RESULT, kind: 'result', id, covers: [id], date: TODAY.today, note: '',
      savings: { ...SAVINGS, ...savings }, ...result },
  ];
}

function runSavings(file, rows) {
  if (rows) writeFileSync(file, rows.map((row) => JSON.stringify(row)).join('\n'));
  const run = cli(['savings', '--file', file]);
  assert.equal(run.status, 0, run.stderr);
  return run.stdout;
}

function studyRows({ count = 20, difference = 4, change = () => ({}) } = {}) {
  return Array.from({ length: count }, (_, index) => {
    const pair = `task-${index + 1}`;
    return ['control', 'candidate'].flatMap((arm) => {
      const control = arm === 'control';
      const delta = typeof difference === 'function' ? difference(index) : difference;
      const { estimate, result, savings } = change(index, arm);
      return taskRows(`${pair}-${arm}`, {
        estimate: { task: pair, model: control ? 'economy' : 'standard',
          effort: control ? 'low' : 'medium', ...estimate },
        result: { window_pct_after: 23 + Math.max(0, control ? delta : -delta), ...result },
        savings: { study: 'parser-trial', pair, arm,
          ...(control && { policy_version: 'minimal', profile: 'minimal', fixed_tokens: 0 }), ...savings },
      });
    });
  }).flat();
}

test('savings report groups whole tasks and shows cost, forecast hits and exclusions', (t) => {
  const file = tempLog(t);
  const rows = [
    ...taskRows('r1'),
    ...taskRows('r2', { result: { window_pct_after: 26 }, savings: { outcome: 'fail', rework_rounds: 0 } }),
    ...taskRows('r3', { result: { window_pct_after: 'unknown' }, savings: { rework_rounds: 'unknown' } }),
    ...taskRows('r4', { result: { window_pct_after: 5 } }),
    ...taskRows('r5', { result: { window_pct_after: 19 } }),
    ...taskRows('r6', { result: { shared_account: true } }),
    ...taskRows('r7', { savings: { policy_version: 'b123' } }),
    ...taskRows('r8', { estimate: { plan: 'Max 5x' }, result: { plan: 'Max 5x' } }),
  ];
  const out = runSavings(file, rows);
  assert.match(out, /eligible tasks 4/);
  assert.match(out, /sample \/ local \/ Pro \/ 5h window \/ parser defects \/ small \/ core \/ a123: tasks 6, accepted 5, observational 6/);
  assert.match(out, /median observed cost 5\.5 window points, median rework rounds 1, estimates held 1\/2/);
  assert.match(out, /sample \/ local \/ Pro .+ \/ b123: tasks 1, accepted 1/);
  assert.match(out, /sample \/ local \/ Max 5x .+ \/ a123: tasks 1, accepted 1/);
  assert.match(out, /attempt r2 \(fix r2\): fail, observed cost 7 window points/);
  assert.match(out, /shared accounts 1, unknown readings 1, resets 1, zero changes 1/);
});

test('savings report decides both directions with the sixth and fifteenth differences', (t) => {
  const file = tempLog(t);
  const out = runSavings(file, studyRows());
  assert.match(out, /study parser-trial/);
  assert.match(out, /control policy minimal, profile minimal, models and efforts economy \/ low/);
  assert.match(out, /candidate policy a123, profile core, models and efforts standard \/ medium/);
  assert.match(out, /comparable tasks 20\/20, median paired difference \+4 window points, interval \[\+4, \+4\]/);
  assert.match(out, /decision: saving/);
  const spread = [1, 1, 1, 1, 1, 3, 4, 4, 4, 4, 4, 4, 4, 4, 5, 6, 6, 6, 6, 6];
  const sameProfile = runSavings(file, studyRows({
    difference: (index) => spread[index],
    change: (_, arm) => arm === 'control'
      ? { savings: { policy_version: 'previous', profile: 'core', fixed_tokens: 3900 } } : {},
  }));
  assert.match(sameProfile, /median paired difference \+4 window points, interval \[\+3, \+5\]/);
  assert.match(sameProfile, /decision: saving/);
  const reversed = runSavings(file, studyRows({ difference: -4 }));
  assert.match(reversed, /median paired difference -4 window points, interval \[-4, -4\]/);
  assert.match(reversed, /decision: cost increase/);
});

test('savings report stays inconclusive for incomplete readings, meter noise and quality failures', (t) => {
  const file = tempLog(t);
  const cases = [
    [{ count: 19 }, /expected 20 pairs, found 19/],
    [{ difference: 0 }, /interval \[0, 0\]/],
    [{ difference: (index) => index < 6 ? 2 : 4 }, /interval \[\+2, \+4\]/],
    [{ change: (index, arm) => index === 0 && arm === 'candidate' ? { savings: { outcome: 'unresolved' } } : {} },
      /quality outcomes: unresolved 1/],
    [{ change: (index, arm) => index === 0 && arm === 'candidate' ? { savings: { outcome: 'fail' } } : {} },
      /quality outcomes: fail 1/],
    [{ change: (index, arm) => index === 0 && arm === 'candidate' ? { result: { shared_account: true } } : {} },
      /comparable tasks 19\/20/],
  ];
  for (const [options, reason] of cases) {
    const out = runSavings(file, studyRows(options));
    assert.match(out, /decision: inconclusive/);
    assert.match(out, reason);
  }
});

test('savings report rejects incompatible settings, duplicate arms and extra pairs', (t) => {
  const file = tempLog(t);
  const changedCandidate = (overrides) => studyRows({
    change: (index, arm) => index === 0 && arm === 'candidate' ? overrides : {},
  });
  const cases = [
    [[...studyRows(), ...taskRows('duplicate', { savings: { study: 'parser-trial', pair: 'task-1', arm: 'candidate' } })],
      /task-1: duplicate candidate arm/],
    [studyRows().slice(0, -2), /task-20: missing candidate arm/],
    [changedCandidate({ savings: { task_size: 'feature' } }), /task-1: incompatible settings/],
    [changedCandidate({ estimate: { plan: 'Max 5x' }, result: { plan: 'Max 5x' } }), /task-1: incompatible settings/],
    [changedCandidate({ savings: { policy_version: 'b123' } }), /candidate has mixed policy versions or profiles/],
    [studyRows({ count: 21 }), /expected 20 pairs, found 21/],
    [studyRows({ change: (_, arm) => arm === 'control' ? { savings: { profile: 'web' } } : {} }),
      /incompatible control and candidate profiles/],
  ];
  for (const [rows, reason] of cases) {
    const out = runSavings(file, rows);
    assert.match(out, /decision: inconclusive/);
    assert.match(out, reason);
  }
});

test('savings report requires a policy change or a verified minimal control', async (t) => {
  const file = tempLog(t);
  const cases = [
    ['identical policies and profiles',
      () => ({ policy_version: 'candidate', profile: 'core', fixed_tokens: 4200 }),
      /control and candidate have the same policy version and profile/],
    ['minimal profile with nonzero startup tokens',
      (_, arm) => arm === 'control' ? { policy_version: 'previous', fixed_tokens: 4200 } : {},
      /a verified minimal control with fixed_tokens 0/],
    ['minimal profile with a regular policy version',
      (_, arm) => arm === 'control' ? { policy_version: 'previous' } : {},
      /a verified minimal control with fixed_tokens 0/],
    ['minimal profile with one unknown startup count',
      (index, arm) => index === 0 && arm === 'control' ? { fixed_tokens: 'unknown' } : {},
      /a verified minimal control with fixed_tokens 0/],
  ];
  for (const [name, savingsForRun, reason] of cases) {
    await t.test(name, () => {
      const out = runSavings(file, studyRows({
        change: (index, arm) => ({ savings: savingsForRun(index, arm) }),
      }));
      assert.match(out, /decision: inconclusive/);
      assert.match(out, reason);
    });
  }
});

test('calibration rejects out-of-range window and cap readings', async (t) => {
  const file = tempLog(t);
  for (const [field, value] of [
    ['window_pct_before', -1], ['window_pct_after', 105],
    ['cap_pct_before', 101], ['cap_pct_after', -0.5],
  ]) {
    await t.test(field, () => {
      writeFileSync(file, '');
      const id = appendEstimate(file);
      const before = readFileSync(file);
      const run = add(file, 'result', { ...RESULT, covers: [id], [field]: value });
      assert.equal(run.status, 1, `add accepted ${field} ${value}`);
      assert.match(run.stderr, new RegExp(`${field} must be a number from 0 to 100`));
      assert.deepEqual(readFileSync(file), before);
    });
  }
  await t.test('check and savings report invalid readings in a study', () => {
    const rows = studyRows({
      change: (_, arm) => arm === 'control' ? { result: { window_pct_after: 105 } } : {},
    });
    rows[3].cap_pct_before = -1;
    writeFileSync(file, rows.map((row) => JSON.stringify(row)).join('\n'));
    const results = [[], ['savings']].map((args) => cli([...args, '--file', file]));
    assert.deepEqual(results.map(({ status, stdout }) => ({
      status,
      errors: stdout.match(/errors \d+/)?.[0],
      decision: stdout.match(/decision: \w+/)?.[0],
      difference: stdout.match(/median paired difference [^,]+/)?.[0],
    })), [
      { status: 1, errors: 'errors 21', decision: undefined, difference: undefined },
      { status: 1, errors: 'errors 21', decision: 'decision: inconclusive',
        difference: 'median paired difference unknown' },
    ]);
    for (const { stdout } of results) {
      assert.match(stdout, /line 2: window_pct_after must be a number from 0 to 100/);
      assert.match(stdout, /line 4: cap_pct_before must be a number from 0 to 100/);
    }
  });
});

test('savings report handles empty, historical and invalid logs without writing', (t) => {
  const file = tempLog(t);
  for (const [source, count] of [['', 0], [readFileSync(fixture('valid.jsonl'), 'utf8'), 8]]) {
    writeFileSync(file, source);
    const mtime = statSync(file).mtimeMs;
    const out = runSavings(file);
    assert.match(out, /eligible tasks 0/);
    assert.match(out, new RegExp(`historical rows ${count}`));
    assert.doesNotMatch(out, /decision: saving/);
    assert.equal(readFileSync(file, 'utf8'), source);
    assert.equal(statSync(file).mtimeMs, mtime);
  }
  const bad = cli(['savings', '--file', fixture('invalid.jsonl')]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /line 7: not JSON/);
  assert.match(bad.stdout, /errors 6/);
  const missing = cli(['savings', '--file', join(dirname(file), 'missing.jsonl')]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /does not exist/);
});

// The help prints each example as the paragraph after the one that introduces it.
const helpExample = (intro) => cli(['--help']).stdout.split(intro)[1]?.split('\n\n')[1];

// A section runs from its capitalised heading to the next one. Its prose is its text with the
// quoted strings removed, so a key counts as documented only where a sentence explains it,
// not where an example row happens to carry it.
function helpSection(help, title) {
  const lines = help.split('\n');
  const start = lines.findIndex((line) => line.startsWith(title));
  const end = lines.findIndex((line, i) => i > start && /^[A-Z]{2,}[A-Z ]*(,|$)/.test(line));
  return start === -1 ? '' : lines.slice(start, end === -1 ? undefined : end).join('\n');
}
const explains = (section, key) => new RegExp(`\\b${key}\\b`).test(section.replace(/"[^"\n]*"/g, ''));
// A savings key heads its own row of the WHOLE TASKS table, alone or in a list such as
// "study, pair, arm", because common words like outcome also appear in its sentences.
const headsRow = (section, key) => new RegExp(`^ +(?:\\w+, )*${key}\\b`, 'm').test(section);
const FILLED_KEYS = ['kind', 'id', 'date'];

test('--help explains every key of a row in that row\'s section, and shows it in the example', () => {
  const help = cli(['--help']).stdout;
  const sections = {
    estimate: helpSection(help, 'ESTIMATE ROW'),
    result: helpSection(help, 'RESULT ROW'),
    savings: helpSection(help, 'WHOLE TASKS'),
    filled: helpSection(help, 'COMMANDS'),
  };
  const given = (keys) => keys.filter((key) => !FILLED_KEYS.includes(key));
  const gaps = [
    ...given(ESTIMATE_KEYS).flatMap((key) => [
      ...(explains(sections.estimate, key) ? [] : [`estimate: ${key} not explained`]),
      ...(sections.estimate.includes(`"${key}":`) ? [] : [`estimate: ${key} not in the example`]),
    ]),
    ...given(RESULT_KEYS).flatMap((key) => [
      ...(explains(sections.result, key) ? [] : [`result: ${key} not explained`]),
      ...(sections.result.includes(`"${key}":`) ? [] : [`result: ${key} not in the example`]),
    ]),
    ...(explains(sections.result, 'savings') ? [] : ['result: savings not explained']),
    ...SAVINGS_KEYS.filter((key) => !headsRow(sections.savings, key)).map((key) => `savings: ${key} has no row`),
    ...FILLED_KEYS.filter((key) => !explains(sections.filled, key)).map((key) => `add: ${key} not explained`),
  ];
  assert.deepEqual(gaps, []);
});

test('savings example runs the documented commands against a temporary log', (t) => {
  const example = helpExample('Try a whole-task entry');
  assert.ok(example, 'missing savings example in calibration --help');
  const dir = dirname(tempLog(t));
  const run = spawnSync('sh', { input: example, cwd: resolve(HERE, '..'), encoding: 'utf8',
    env: { ...process.env, TMPDIR: dir, SKILLS_DATA_DIR: dir } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /eligible tasks 1/);
  assert.match(run.stdout, /sample \/ local \/ Pro \/ 5h window \/ parser defects \/ small \/ core \/ a123: tasks 1, accepted 1, observational 1/);
  assert.match(run.stdout, /median observed cost 4 window points, median rework rounds 1, estimates held 1\/1/);
});

test('policy fingerprint example sorts by section ID before rendering hash lines', (t) => {
  const example = helpExample('Fingerprint the policy that ran');
  assert.ok(example, 'missing policy fingerprint example in calibration --help');
  const file = tempLog(t);
  const writing = '## Writing\n\nUse plain words.';
  const style = '## Writing style\n\nUse active voice.';
  writeFileSync(file, renderPolicySection('writing-style', style) + renderPolicySection('writing', writing));
  const run = spawnSync('sh', {
    input: example.replace('/path/to/project/AGENTS.md', '"$POLICY_FILE"'),
    cwd: resolve(HERE, '..'), encoding: 'utf8', env: { ...process.env, POLICY_FILE: file },
  });
  assert.equal(run.status, 0, run.stderr);
  const expected = hashBlock(`writing=${hashBlock(writing)}\nwriting-style=${hashBlock(style)}`);
  assert.equal(run.stdout.trim(), expected);
});
