import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '../skills/scope/scripts/codex-usage.mjs');
const FAKE_SERVER = join(HERE, 'fixtures/codex-usage/fake-app-server.mjs');
const FAKE_LAUNCHER = join(HERE, 'fixtures/codex-usage/fake-launcher.mjs');
const PLUS_LINE = 'codex usage plan plus: 5-hour window 12.5% used, resets 2026-12-10T19:00Z; weekly window 3% used, resets 2026-12-16T10:00Z\n';

const shellQuote = (value) => `'${value.replaceAll("'", "'\"'\"'")}'`;

// With launcher, codex starts the fake launcher, which starts the fake server as its child.
// serverPid is the fake server's process id, when the case writes one.
function run(caseName, args = [], { launcher = false } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'codex-usage-'));
  try {
    if (caseName !== null) {
      const command = [process.execPath, launcher ? FAKE_LAUNCHER : FAKE_SERVER, caseName].map(shellQuote).join(' ');
      writeFileSync(join(folder, 'codex'), `#!/bin/sh\nexec ${command}\n`, { mode: 0o755 });
    }
    const result = spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      timeout: 10000,
      env: { PATH: folder, HOME: folder, TZ: 'Asia/Kolkata' },
    });
    const pidFile = join(folder, 'server.pid');
    if (existsSync(pidFile)) result.serverPid = Number(readFileSync(pidFile, 'utf8'));
    return result;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test('reads the Codex limits by limit id', () => {
  const result = run('plus');
  assert.equal(result.stdout, PLUS_LINE);
  assert.equal(result.status, 0);
});

test('prints one line without the account id', () => {
  const result = run('plus');
  assert.match(result.stdout, /^[^\r\n]+\n$/);
  assert.doesNotMatch(result.stdout, /fixture-account-id/);
  assert.equal(result.stderr, '');
});

test('falls back to the top-level reading', () => {
  assert.equal(run('top-level-only').stdout, PLUS_LINE);
});

test('prints the reached limit', () => {
  const { stdout } = run('reached');
  assert.match(stdout, /5-hour window 100% used/);
  assert.match(stdout, /; limit reached: primary\n$/);
});

test('reports an error answer', () => {
  const result = run('error');
  assert.equal(result.stdout, 'codex usage unknown: not signed in\n');
  assert.equal(result.status, 0);
});

test('reports a timeout when the server does not answer', () => {
  const start = performance.now();
  const result = run('silent', ['--timeout', '1']);
  try {
    assert.equal(result.stdout, 'codex usage unknown: codex app-server did not answer within 1 s\n');
    assert.equal(result.status, 0);
    assert.ok(performance.now() - start < 5000);
  } finally {
    if (result.serverPid && isRunning(result.serverPid)) process.kill(result.serverPid, 'SIGKILL');
  }
});

test('reports an early server exit', () => {
  const result = run('exits');
  assert.equal(result.stdout, 'codex usage unknown: codex app-server ended without an answer\n');
  assert.equal(result.status, 0);
});

test('reports a missing Codex executable', () => {
  const result = run(null);
  assert.equal(result.stdout, 'codex usage unknown: codex is not on the PATH\n');
  assert.equal(result.status, 0);
});

test('reports an answer without Codex windows', () => {
  for (const caseName of ['premium-only', 'empty']) {
    assert.equal(run(caseName).stdout, 'codex usage unknown: no Codex limits in the answer\n', caseName);
  }
});

test('reports a bad timeout', () => {
  const result = run('plus', ['--timeout', 'soon']);
  assert.equal(result.stdout, 'codex usage unknown: --timeout is not a number of seconds\n');
  assert.equal(result.status, 0);
});

test('reports a timeout too long for a timer', () => {
  const start = performance.now();
  const result = run('plus', ['--timeout', '2147484']);
  assert.equal(result.stdout, 'codex usage unknown: --timeout is more than 2147483 seconds\n');
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
  assert.ok(performance.now() - start < 5000);
});

test('stops the server behind the codex launcher', async () => {
  const result = run('silent', ['--timeout', '1'], { launcher: true });
  assert.equal(result.stdout, 'codex usage unknown: codex app-server did not answer within 1 s\n');
  assert.ok(Number.isInteger(result.serverPid), 'the fake server wrote its process id');
  try {
    // The launcher passes the signal on after the script has exited, so allow it a moment.
    for (let waited = 0; waited < 3000 && isRunning(result.serverPid); waited += 50) await delay(50);
    assert.equal(isRunning(result.serverPid), false, 'the server still runs after the script exited');
  } finally {
    if (isRunning(result.serverPid)) process.kill(result.serverPid, 'SIGKILL');
  }
});

test('prints both used percentages in the format preflight reads', () => {
  const { stdout } = run('plus');
  assert.equal(stdout.match(/5-hour window ([0-9.]+)% used/)?.[1], '12.5');
  assert.equal(stdout.match(/weekly window ([0-9.]+)% used/)?.[1], '3');
});
