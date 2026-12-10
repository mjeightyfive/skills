import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '../skills/scope/scripts/session-age.mjs');
const CONFIG_DIR = join(HERE, 'fixtures/session-age');
const NOW = ['--now', '2026-12-10T16:30:00Z'];

// A zone with a half-hour offset puts the fixture's entries into other local hours than UTC
// hours, so a script that counted local hours would fail here on any machine.
const run = (sessionId) => {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: CONFIG_DIR, TZ: 'Asia/Kolkata' };
  delete env.CLAUDE_CODE_SESSION_ID;
  if (sessionId !== undefined) env.CLAUDE_CODE_SESSION_ID = sessionId;
  return spawnSync('node', [SCRIPT, ...NOW], { encoding: 'utf8', env });
};

test('prints the start, the age and the hours of activity of the session', () => {
  const result = run('fixture-session');
  assert.equal(result.stdout, 'session started 2026-12-10T10:05Z, 6 h 25 min ago, 3 hours of activity\n');
  assert.equal(result.status, 0);
});

test('prints one line and no transcript text', () => {
  const lines = run('fixture-session').stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith('session started'));
  assert.ok(!lines[0].includes('fixture-transcript-text'));
});

test('reports an unknown age when the session id is not set', () => {
  const result = run(undefined);
  assert.equal(result.stdout, 'session age unknown: no CLAUDE_CODE_SESSION_ID\n');
  assert.equal(result.status, 0);
});

test('reports an unknown age when no transcript matches the session id', () => {
  const result = run('missing-session');
  assert.equal(result.stdout, 'session age unknown: no transcript for this session\n');
  assert.equal(result.status, 0);
});
