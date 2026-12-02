#!/usr/bin/env node
// Draws docs/diagrams/tokens.svg from docs/diagrams/tokens.json, so every figure on the chart
// traces back to a usage-log line. Run it after editing the data:
//
//   node bin/tokens-chart.mjs              write the SVG
//   node bin/tokens-chart.mjs --check      exit 1 if the SVG is out of date
//   node bin/tokens-chart.mjs --check-log [--file <log>]
//                                          confirm every sample against the usage log (read-only)

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = join(ROOT, 'docs/diagrams/tokens.json');
export const SVG = join(ROOT, 'docs/diagrams/tokens.svg');

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Format a figure the way the chart prints it: whole numbers bare, halves with one decimal. */
export const fmt = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Low, median and high of a list of samples. */
export function stats(samples) {
  const v = samples.map((s) => s.pct);
  return { lo: Math.min(...v), med: median(v), hi: Math.max(...v), n: v.length };
}

/**
 * The window share a log row measured, whichever spelling the row used: a number under one of
 * the actual keys, a before and after pair, or a string that states its reading as "a->b".
 */
export function measuredPct(row) {
  for (const key of ['actual_pct', 'actual_pct_5h', 'actual_window_pct', 'window_delta_points']) {
    if (num(row[key]) !== undefined) return row[key];
  }
  if (num(row.window_pct_before) !== undefined && num(row.window_pct_after) !== undefined) {
    return row.window_pct_after - row.window_pct_before;
  }
  for (const key of ['actual_pct', 'actual_pct_5h', 'actual_window_pct']) {
    const m = typeof row[key] === 'string' && row[key].match(/(\d+)\s*->\s*(\d+)/);
    if (m && !/so far|bundled/i.test(row[key])) return Number(m[2]) - Number(m[1]);
  }
  return undefined;
}

const CLAUDE = /opus|sonnet|haiku|claude|fable/i;

/** Every way the data disagrees with the log. Empty when each sample checks out. */
export function checkAgainstLog(data, logText) {
  const lines = logText.split('\n');
  const problems = [];
  const samples = data.bars.flatMap((bar) => [...bar.samples, ...(bar.runs?.samples ?? [])].map((s) => ({ ...s, bar: bar.label })));
  for (const s of samples) {
    const raw = lines[s.line - 1];
    let row;
    try {
      row = JSON.parse(raw);
    } catch {
      problems.push(`${s.bar}: line ${s.line} is not a JSON row`);
      continue;
    }
    const pct = measuredPct(row);
    if (pct !== s.pct) problems.push(`${s.bar}: line ${s.line} measured ${pct ?? 'nothing'}, data says ${s.pct}`);
    if (!CLAUDE.test(`${row.model ?? ''}`)) problems.push(`${s.bar}: line ${s.line} is not a Claude model (${row.model ?? 'none'})`);
  }
  return problems;
}

/** Stages and runs the chart draws on, each counted once. */
export function distinctLines(data) {
  return new Set(data.bars.flatMap((b) => [...b.samples, ...(b.runs?.samples ?? [])].map((s) => s.line))).size;
}

function sublabel(bar) {
  const { lo, med, hi } = stats(bar.samples);
  if (bar.runs) {
    const r = stats(bar.runs.samples);
    return `${fmt(lo)} to ${fmt(hi)} % per ${bar.per}, whole runs ${fmt(r.lo)} to ${fmt(r.hi)} %`;
  }
  return `${fmt(lo)} to ${fmt(hi)} % per ${bar.per}, median ${fmt(med)}`;
}

function describe(data) {
  const parts = data.bars.map((bar) => {
    const { lo, med, hi } = stats(bar.samples);
    let text = `${bar.label.toLowerCase()}, ${fmt(lo)} to ${fmt(hi)} percent per ${bar.per}, median ${fmt(med)}`;
    if (bar.runs) {
      const r = stats(bar.runs.samples);
      text += `, with whole runs at ${fmt(r.lo)} to ${fmt(r.hi)} percent`;
    }
    return text;
  });
  return `From ${distinctLines(data)} measured stages and runs in the usage log, as a share of one usage window: ${parts.join('; ')}.`;
}

const STYLE = `<style>
  text { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: #1f2328; }
  .muted { fill: #59636e; }
  .bar { fill: #0969da; }
  .bar-good { fill: #1a7f37; }
  .grid { stroke: #d1d9e0; stroke-width: 1; }
  @media (prefers-color-scheme: dark) {
    text { fill: #e6edf3; }
    .muted { fill: #9198a1; }
    .bar { fill: #4493f8; }
    .bar-good { fill: #3fb950; }
    .grid { stroke: #3d444d; }
  }
</style>`;

/** The whole SVG, deterministic for a given data file. */
export function renderTokensSvg(data) {
  const x0 = 300;
  const x1 = 740;
  const x = (pct) => x0 + ((x1 - x0) * pct) / data.scaleMax;
  const out = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 280" width="1520" height="560" role="img" aria-labelledby="t d">',
    `<title id="t">${data.title}</title>`,
    `<desc id="d">${describe(data)}</desc>`,
    STYLE,
  ];
  for (let pct = 0; pct <= data.scaleMax; pct += 10) {
    const gx = Math.round(x(pct));
    out.push(`<path class="grid" d="M${gx} 14 V226"/><text x="${gx}" y="244" text-anchor="middle" font-size="12" class="muted">${pct} %</text>`);
  }
  data.bars.forEach((bar, i) => {
    const dy = 52 * i;
    const { lo, med, hi } = stats(bar.samples);
    out.push(
      `<text x="20" y="${36 + dy}" font-size="14" font-weight="600">${bar.label}</text><text x="20" y="${54 + dy}" font-size="12" class="muted">${sublabel(bar)}</text>`,
      `<rect class="${bar.tone}" x="${x(lo).toFixed(1)}" y="${32 + dy}" width="${(x(hi) - x(lo)).toFixed(1)}" height="14" rx="3" opacity="0.45"/>`,
      `<circle class="${bar.tone}" cx="${x(med).toFixed(1)}" cy="${39 + dy}" r="6"/>`,
    );
  });
  out.push(
    `<text x="520" y="266" text-anchor="middle" font-size="12" class="muted">Share of one usage window. Bar: low to high. Dot: median. ${distinctLines(data)} stages and runs.</text>`,
    '</svg>',
    '',
  );
  return out.join('\n');
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  const svg = renderTokensSvg(data);
  if (process.argv.includes('--check-log')) {
    const i = process.argv.indexOf('--file');
    const file = i === -1 ? join(homedir(), '.ai/usage-calibration.jsonl') : resolve(process.argv[i + 1]);
    if (!existsSync(file)) {
      console.error(`${file} does not exist`);
      process.exit(1);
    }
    const problems = checkAgainstLog(data, readFileSync(file, 'utf8'));
    for (const p of problems) console.error(p);
    console.log(problems.length ? `${problems.length} samples disagree with ${file}` : `every sample matches ${file}`);
    process.exitCode = problems.length ? 1 : 0;
  } else if (process.argv.includes('--check')) {
    const current = existsSync(SVG) ? readFileSync(SVG, 'utf8') : '';
    if (current !== svg) {
      console.error('docs/diagrams/tokens.svg is out of date: run node bin/tokens-chart.mjs');
      process.exitCode = 1;
    } else {
      console.log('docs/diagrams/tokens.svg matches its data');
    }
  } else {
    writeFileSync(SVG, svg);
    console.log('wrote docs/diagrams/tokens.svg');
  }
}
