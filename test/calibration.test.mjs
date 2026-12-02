import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLog, ratios, report } from '../bin/calibration.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, '../bin/cli.mjs');
const fixture = (name) => join(HERE, 'fixtures/calibration', name);

test('a valid log counts legacy rows, samples and non-samples', () => {
  const result = checkLog(readFileSync(fixture('valid.jsonl'), 'utf8'));
  assert.equal(result.total, 8);
  assert.equal(result.legacy, 3, 'est_pct_5h, no plan, and weekly_pct_* rows are legacy');
  assert.equal(result.samples.length, 4);
  assert.equal(result.nonSamples, 1);
  assert.deepEqual(result.errors, []);
});

test('ratios need two numeric actuals per tool, model and plan', () => {
  const groups = ratios(checkLog(readFileSync(fixture('valid.jsonl'), 'utf8')).samples);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'Claude Code / opus / Max 5x');
  assert.equal(groups[0].n, 2);
  assert.equal(groups[0].ratio, 6 / 8);
});

test('new-format rows with missing keys or wrong types are errors with line numbers', () => {
  const result = checkLog(readFileSync(fixture('invalid.jsonl'), 'utf8'));
  assert.equal(result.samples.length, 1);
  assert.deepEqual(result.errors.map((e) => e.line), [2, 3, 4, 5]);
  assert.match(result.errors[0].problems.join(), /missing window_pct_before, window_pct_after, cap_pct_before, cap_pct_after, basis, note/);
  assert.match(result.errors[1].problems.join(), /est_pct must be/);
  assert.match(result.errors[1].problems.join(), /actual_pct must be/);
  assert.match(result.errors[2].problems.join(), /missing actual_pct/);
  assert.match(result.errors[2].problems.join(), /plan must be/);
  assert.match(result.errors[2].problems.join(), /est_pct must be/);
  assert.match(result.errors[3].problems.join(), /not JSON/);
  assert.match(report(result).join('\n'), /^line 3: /m);
});

test('the calibration command exits 0 on a valid log and leaves it untouched', () => {
  const file = fixture('valid.jsonl');
  const before = readFileSync(file, 'utf8');
  const mtime = statSync(file).mtimeMs;
  const out = execFileSync('node', [CLI, 'calibration', '--file', file], { encoding: 'utf8' });
  assert.match(out, /rows 8, legacy 3, samples 4, non-samples 1, errors 0/);
  assert.match(out, /Claude Code \/ opus \/ Max 5x: 0\.75 over 2 samples/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(statSync(file).mtimeMs, mtime);
});

test('the calibration command exits non-zero on errors', () => {
  const run = spawnSync('node', [CLI, 'calibration', '--file', fixture('invalid.jsonl')], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /errors 4/);
  assert.match(run.stdout, /line 2: missing/);
});
