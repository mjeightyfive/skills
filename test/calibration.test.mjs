import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adviseTime, adviseUsage, checkLog, dataDir, report } from '../bin/calibration.mjs';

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

test('advise prints both lines from the command', () => {
  const run = cli(['advise', '--tool', 'Claude Code', '--model', 'opus', '--plan', 'Max 5x', '--file', fixture('advise.jsonl')]);
  assert.equal(run.status, 0);
  assert.equal(run.stdout, 'scale estimates by 1.14 (3 samples, Max 5x, scaled)\nscale time estimates by 1.30 (3 samples, measured)\n');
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
