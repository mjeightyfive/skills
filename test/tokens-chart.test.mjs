import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA, SVG, checkAgainstLog, distinctLines, measuredPct, median, renderTokensSvg, stats } from '../bin/tokens-chart.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const log = readFileSync(join(HERE, 'fixtures/tokens-chart/log.jsonl'), 'utf8');
const data = JSON.parse(readFileSync(DATA, 'utf8'));

test('the committed SVG is exactly what its data draws', () => {
  assert.equal(readFileSync(SVG, 'utf8'), renderTokensSvg(data), 'run node bin/tokens-chart.mjs');
});

test('every figure printed on the chart is computed from the samples', () => {
  const svg = renderTokensSvg(data);
  for (const bar of data.bars) {
    const { lo, med, hi } = stats(bar.samples);
    assert.ok(svg.includes(`${bar.label}</text>`), bar.label);
    assert.ok(svg.includes(`${lo} to ${hi} % per ${bar.per}`), `${bar.label} range`);
    assert.ok(svg.includes(`median ${med}`), `${bar.label} median`);
  }
  assert.ok(svg.includes(`${distinctLines(data)} stages and runs`));
});

test('every sample carries a log line, a share and a reason', () => {
  for (const bar of data.bars) {
    assert.ok(bar.rule, `${bar.label} has no rule`);
    for (const s of [...bar.samples, ...(bar.runs?.samples ?? [])]) {
      assert.ok(Number.isInteger(s.line) && s.line > 0, `${bar.label}: bad line`);
      assert.equal(typeof s.pct, 'number');
      assert.ok(s.why, `${bar.label}: line ${s.line} has no reason`);
    }
  }
});

test('median takes the middle value, or the mean of the middle two', () => {
  assert.equal(median([27, 15, 19]), 19);
  assert.equal(median([6, 15, 18, 27]), 16.5);
});

test('measuredPct reads every spelling the log has used', () => {
  const rows = log.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map(measuredPct), [18, 90, 7, 39, undefined]);
});

test('checkAgainstLog reports a wrong share, a missing line and a non-Claude row', () => {
  const sample = (line, pct) => ({ line, pct, why: 'x' });
  const fixture = { bars: [{ label: 'A', samples: [sample(1, 18), sample(3, 7)], runs: { samples: [sample(2, 90)] } }] };
  assert.deepEqual(checkAgainstLog(fixture, log), []);

  const wrong = { bars: [{ label: 'A', samples: [sample(1, 20), sample(4, 39), sample(99, 1)] }] };
  const problems = checkAgainstLog(wrong, log);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /line 1 measured 18, data says 20/);
  assert.match(problems[1], /line 4 is not a Claude model/);
  assert.match(problems[2], /line 99 is not a JSON row/);
});

test('the README states the same number of stages as the chart', () => {
  const readme = readFileSync(join(HERE, '../README.md'), 'utf8');
  assert.match(readme, new RegExp(`Across ${distinctLines(data)} measured stages and runs`));
});
