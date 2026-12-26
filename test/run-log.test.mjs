import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '../skills/drive/scripts/run-log.mjs');
const REFUSAL = 'Refused: the runner does not run git or gh. Run a read-only git or gh command directly. Print every other git or gh command for the author, as Non-negotiable in AGENTS.md says.';

function freshDir() {
  return mkdtempSync(join(tmpdir(), 'run-log-test-'));
}

function stubBin(dir) {
  const bin = join(dir, 'stub-bin');
  if (!existsSync(join(bin, 'git'))) {
    mkdirSync(bin, { recursive: true });
    const script = '#!/bin/sh\nexit 1\n';
    for (const name of ['git', 'gh']) {
      const file = join(bin, name);
      writeFileSync(file, script);
      chmodSync(file, 0o755);
    }
  }
  return bin;
}

function run(dir, args, extraEnv = {}, cwd) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: cwd ?? dir,
    env: cleanEnv(dir, extraEnv),
    encoding: 'utf8',
  });
}

function cleanEnv(dir, extra = {}) {
  const env = {
    ...process.env,
    RUN_LOG_DIR: dir,
    GIT_CEILING_DIRECTORIES: dirname(dir),
    PATH: `${stubBin(dir)}${delimiter}${process.env.PATH ?? ''}`,
    ...extra,
  };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_TEST_WORKER_ID;
  return env;
}

function runLive(dir, args) {
  return spawn(process.execPath, [SCRIPT, ...args], {
    cwd: dir,
    env: cleanEnv(dir),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// Records each call as "<name> <args>" and exits 0. Never the real git or gh.
function writeRecorder(dir, name, calls) {
  const bin = join(dir, 'bin');
  mkdirSync(bin, { recursive: true });
  const file = join(bin, name);
  const callsLiteral = JSON.stringify(calls);
  const nameLiteral = JSON.stringify(name);
  writeFileSync(file, `#!/bin/sh
printf '%s' ${nameLiteral} >> ${callsLiteral}
for arg in "$@"; do
  printf ' %s' "$arg" >> ${callsLiteral}
done
printf '\\n' >> ${callsLiteral}
exit 0
`);
  chmodSync(file, 0o755);
  return file;
}

function outputLines(stdout) {
  const parts = stdout.split('\n');
  if (parts.at(-1) === '') parts.pop();
  return parts;
}

// Numbers from 0 up to, but not including, 1. Same seed, same sequence.
function seededUnit(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

test('a passing command prints exactly one line and the log holds the full output', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'ok', '--', process.execPath, '-e', "console.log('alpha'); console.log('beta')"]);
    assert.equal(result.status, 0, result.stderr);
    const lines = outputLines(result.stdout);
    assert.equal(lines.length, 1);
    const match = lines[0].match(/^PASS ok \S+ (.+)$/);
    assert.ok(match, lines[0]);
    const log = readFileSync(match[1], 'utf8');
    assert.match(log, /alpha\nbeta\n/);
    const last = log.trimEnd().split('\n').at(-1);
    assert.match(last, /^exit: 0 duration: \d+ms end: \d{4}-\d{2}-\d{2}T/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--stdin delivers only the selected file, byte for byte, without logging its contents', (t) => {
  const dir = freshDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'input file');
  const received = join(dir, 'received');
  const bytes = Buffer.concat([Buffer.from('private marker\r\n雪\n'), Buffer.from([0, 255])]);
  for (const data of [undefined, bytes, Buffer.alloc(0)]) {
    const flags = data ? ['--stdin', input] : [];
    if (data) writeFileSync(input, data);
    const result = spawnSync(process.execPath, [
      SCRIPT, '--name', 'read', ...flags, '--', process.execPath, '-e',
      "const fs = require('node:fs'); fs.writeFileSync('received', fs.readFileSync(0))",
    ], { cwd: dir, env: cleanEnv(dir), input: 'redirected input', encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(received), data ?? Buffer.alloc(0));
    const log = result.stdout.match(/^PASS read \S+ (.+)$/m)[1];
    for (const file of [log, log + '.status.json']) {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /private marker/);
    }
  }
});

test('--stdin rejects missing and non-regular inputs before starting the command', (t) => {
  const dir = freshDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fifo = join(dir, 'pipe');
  assert.equal(spawnSync('mkfifo', [fifo]).status, 0);
  for (const path of [null, 'missing', dir, fifo]) {
    const result = spawnSync(process.execPath, [
      SCRIPT, '--stdin', ...(path ? [path] : []), '--', process.execPath, '-e',
      "require('node:fs').writeFileSync('started', '')",
    ], { cwd: dir, env: cleanEnv(dir), encoding: 'utf8', timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, path ? /--stdin.*file/ : /missing value for --stdin/);
    assert.equal(existsSync(join(dir, 'started')), false);
  }
});

test('--stdin preserves child output, failure, timeout and spawn errors', (t) => {
  const dir = freshDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'input'), 'echoed input\n');
  const flags = ['--stdin', 'input', '--name', 'reader'];
  const echo = "process.stdout.write(require('node:fs').readFileSync(0));";
  const failed = run(dir, [...flags, '--', process.execPath, '-e', echo + 'process.exitCode = 17']);
  assert.equal(failed.status, 17, failed.stderr);
  assert.match(failed.stdout, /^FAIL reader exit 17 .*\nechoed input\n/);
  const slow = run(dir, [...flags, '--timeout', '1', '--', process.execPath, '-e',
    echo + 'setTimeout(() => {}, 30000)']);
  assert.equal(slow.status, 124, slow.stderr);
  assert.match(slow.stdout, /^TIMEOUT reader .*\nechoed input\n/);
  const missing = run(dir, [...flags, '--', join(dir, 'no-command')]);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /^FAIL reader exit 1 .*\n.*ENOENT/);
});

test('output with no trailing newline still ends on its own exit marker', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'nl', '--', process.execPath, '-e', "process.stdout.write('hello')"]);
    assert.equal(result.status, 0, result.stderr);
    const match = outputLines(result.stdout)[0].match(/^PASS nl \S+ (.+)$/);
    assert.ok(match, result.stdout);
    const log = readFileSync(match[1], 'utf8');
    assert.match(log, /hello\n/);
    const last = log.trimEnd().split('\n').at(-1);
    assert.match(last, /^exit: 0 duration: \d+ms end: /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a failing command passes its exit code through and prints the failure line', () => {
  const dir = freshDir();
  try {
    const result = run(dir, [
      '--name', 'bad', '--', process.execPath, '-e',
      "console.log('before'); console.error('Error: boom'); process.exit(3)",
    ]);
    assert.equal(result.status, 3, result.stderr);
    const lines = outputLines(result.stdout);
    assert.match(lines[0], /^FAIL bad exit 3 /);
    assert.deepEqual(lines.slice(1), ['before', 'Error: boom']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a failure never prints more lines than the cap', () => {
  const rand = seededUnit(0x0c12);
  const dir = freshDir();
  try {
    for (let n = 0; n < 20; n++) {
      const count = Math.floor(rand() * 80);
      const cap = Math.floor(rand() * 25);
      const script = join(dir, `rand-${n}.mjs`);
      const body = [];
      for (let i = 0; i < count; i++) body.push(`console.log(${JSON.stringify(`row ${i}`)});`);
      if (rand() < 0.5) body.push("console.log('');");
      writeFileSync(script, `${body.join('\n')}\nprocess.exit(1);\n`);
      const result = run(dir, ['--lines', String(cap), '--name', `rand${n}`, '--', process.execPath, script]);
      assert.equal(result.status, 1, `case ${n}: ${result.stderr}`);
      const lines = outputLines(result.stdout);
      assert.ok(lines.length <= cap + 1, `case ${n} cap ${cap} printed ${lines.length}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('seven runs keep five logs and latest holds the newest output', () => {
  const dir = freshDir();
  try {
    for (let i = 0; i < 7; i++) {
      const result = run(dir, ['--name', 'keep', '--', process.execPath, '-e', `console.log('run-${i}')`]);
      assert.equal(result.status, 0, result.stderr);
    }
    const logs = readdirSync(dir).filter((file) => /^keep-\d{8}-\d{6}-\d{3}\.log$/.test(file));
    assert.equal(logs.length, 5);
    const latest = readFileSync(join(dir, 'keep-latest.log'), 'utf8');
    assert.match(latest, /run-6/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--tee writes the command output to stdout as well', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--tee', '--name', 'tee', '--', process.execPath, '-e', "console.log('tee-marker')"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^tee-marker\nPASS tee /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function numberedScript(dir, count, exitCode) {
  const file = join(dir, `n${count}.mjs`);
  const body = [];
  for (let i = 1; i <= count; i++) body.push(`console.log(${JSON.stringify(String(i))});`);
  writeFileSync(file, `${body.join('\n')}\nprocess.exit(${exitCode});\n`);
  return file;
}

test('a failure prints the last 20 lines', () => {
  const dir = freshDir();
  try {
    const file = numberedScript(dir, 50, 1);
    const result = run(dir, ['--name', 'fifty', '--', process.execPath, file]);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stderr, '');
    const lines = outputLines(result.stdout);
    assert.match(lines[0], /^FAIL fifty exit 1 /);
    assert.deepEqual(lines.slice(1), Array.from({ length: 20 }, (_, i) => String(i + 31)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--lines sets how many lines a failure prints', () => {
  const dir = freshDir();
  try {
    const file = numberedScript(dir, 10, 1);
    const five = run(dir, ['--lines', '5', '--name', 'five', '--', process.execPath, file]);
    assert.equal(five.status, 1, five.stderr);
    assert.deepEqual(outputLines(five.stdout).slice(1), ['6', '7', '8', '9', '10']);

    const zero = run(dir, ['--lines', '0', '--name', 'zero', '--', process.execPath, file]);
    assert.equal(zero.status, 1, zero.stderr);
    const zeroLines = outputLines(zero.stdout);
    assert.equal(zeroLines.length, 1);
    assert.match(zeroLines[0], /^FAIL zero exit 1 /);

    const bad = run(dir, ['--lines', 'x', '--', process.execPath, file]);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /^--lines needs a whole number\n$/);

    const pass = run(dir, ['--lines', '5', '--name', 'still', '--', process.execPath, '-e', "console.log('ok')"]);
    assert.equal(pass.status, 0, pass.stderr);
    assert.equal(outputLines(pass.stdout).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--lines and --keep accept only digits', () => {
  const dir = freshDir();
  try {
    const failures = [];
    for (const flag of ['--lines', '--keep']) {
      for (const value of ['', '0x3', '1e2', ' 2 ', '-1']) {
        const result = run(dir, [flag, value, '--', process.execPath, '-e', 'process.exit(0)']);
        const message = `${flag} needs a whole number\n`;
        if (result.status !== 1 || result.stderr !== message) {
          failures.push(`${flag} ${JSON.stringify(value)} status ${result.status} stderr ${JSON.stringify(result.stderr)}`);
        }
      }
    }
    assert.deepEqual(failures, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the tail drops blank lines, splits on carriage returns, and cuts long lines', () => {
  const dir = freshDir();
  const file = join(dir, 'shape.mjs');
  const long = 'x'.repeat(1000);
  writeFileSync(file, [
    "process.stdout.write('one\\r\\r\\ntwo\\r\\nthree\\n');",
    "process.stdout.write('busy 1\\rbusy 2\\rbusy 3\\n');",
    "process.stdout.write('\\u001b[2K\\u001b[1G\\u001b[31mred\\u001b[0m\\n');",
    `process.stdout.write(${JSON.stringify(`${long}\n`)});`,
    "process.stdout.write('\\n\\n');",
    'process.exit(1);',
    '',
  ].join('\n'));
  try {
    const result = run(dir, ['--name', 'shape', '--', process.execPath, file]);
    assert.equal(result.status, 1, result.stderr);
    const lines = outputLines(result.stdout);
    assert.deepEqual(lines.slice(1), ['one', 'two', 'three', 'busy 3', 'red', long.slice(0, 300)]);
    const logPath = lines[0].match(/(\S+)$/)[1];
    const log = readFileSync(logPath, 'utf8');
    assert.ok(log.includes('busy 1\rbusy 2\rbusy 3'));
    assert.ok(log.includes('\u001b[31mred'));
    assert.ok(log.includes(long));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a progress line that ends in a carriage return shows its final state', () => {
  const dir = freshDir();
  const file = join(dir, 'cr.mjs');
  writeFileSync(file, "process.stdout.write('before\\nbusy 1\\rbusy 2\\r');\nprocess.exit(1);\n");
  try {
    const result = run(dir, ['--name', 'cr', '--', process.execPath, file]);
    assert.equal(result.status, 1, result.stderr);
    assert.deepEqual(outputLines(result.stdout).slice(1), ['before', 'busy 2']);
    const logPath = outputLines(result.stdout)[0].match(/(\S+)$/)[1];
    assert.ok(readFileSync(logPath, 'utf8').includes('busy 1\rbusy 2\r'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the default name is the program plus its first real argument', () => {
  const dir = freshDir();
  try {
    const bin = join(dir, 'pnpm');
    writeFileSync(bin, '#!/bin/sh\necho pnpm-ok\n');
    chmodSync(bin, 0o755);
    const named = run(dir, ['--', bin, 'test']);
    assert.equal(named.status, 0, named.stderr);
    assert.match(outputLines(named.stdout)[0], /^PASS pnpm-test \S+ \S*pnpm-test-\d{8}-\d{6}-\d{3}\.log$/);

    const script = join(dir, 'case.mjs');
    writeFileSync(script, "console.log('named')\n");
    const nested = run(dir, ['--', process.execPath, script]);
    assert.equal(nested.status, 0, nested.stderr);
    const line = outputLines(nested.stdout)[0];
    const name = line.split(' ')[1];
    assert.ok(name.length <= 60, name);
    assert.match(name, /^node/);
    assert.ok(!name.includes('/'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('prune keeps the current log and leaves a longer name alone', () => {
  const dir = freshDir();
  try {
    writeFileSync(join(dir, 'keep-20991231-235959-999.log'), 'future\n');
    writeFileSync(
      join(dir, 'keep-fast-20991231-235959-999.log'),
      'fast\nexit: 0 duration: 1ms end: 2099-12-31T23:59:59.999Z\n',
    );
    writeFileSync(
      join(dir, 'xkeep-20991231-235959-999.log'),
      'other\nexit: 0 duration: 1ms end: 2099-12-31T23:59:59.999Z\n',
    );
    const result = run(dir, ['--keep', '0', '--name', 'keep', '--', process.execPath, '-e', "console.log('current')"]);
    assert.equal(result.status, 0, result.stderr);
    const logPath = outputLines(result.stdout)[0].match(/^PASS keep \S+ (.+)$/)[1];
    assert.equal(existsSync(logPath), true);
    assert.match(readFileSync(logPath, 'utf8'), /current/);
    assert.equal(
      existsSync(join(dir, 'keep-fast-20991231-235959-999.log')),
      true,
      'a finished log with a longer name was deleted',
    );
    assert.equal(existsSync(join(dir, 'keep-20991231-235959-999.log')), true);
    assert.equal(existsSync(join(dir, 'xkeep-20991231-235959-999.log')), true, 'a finished log of another name was deleted');
    const logs = readdirSync(dir).filter((file) => /^keep-\d{8}-\d{6}-\d{3}\.log$/.test(file));
    assert.equal(logs.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function waitForPid(file) {
  for (let i = 0; i < 50; i++) {
    if (existsSync(file)) {
      const pid = Number(readFileSync(file, 'utf8'));
      if (pid > 0) return pid;
    }
    await delay(50);
  }
  throw new Error('grandchild pid was not written');
}

/** Waits until a process is gone. A stopped one keeps its number until the system clears it, a moment after its parent ends. */
async function stopped(pid) {
  for (let i = 0; i < 100; i++) {
    try { process.kill(pid, 0); } catch { return; }
    await delay(50);
  }
  assert.fail(`process ${pid} still runs`);
}

function exitCode(child, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('runner did not exit')), ms);
    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      resolve(signal ? `signal ${signal}` : code);
    });
  });
}

test('a command does not need a double dash', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'plain', process.execPath, '-e', "console.log('no-dash')"]);
    assert.equal(result.status, 0, result.stderr);
    const logPath = outputLines(result.stdout)[0].match(/^PASS plain \S+ (.+)$/)[1];
    assert.match(readFileSync(logPath, 'utf8'), /no-dash/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('logs are private, and a blocked folder falls back then warns', () => {
  const dir = freshDir();
  const blocker = join(dir, 'not-a-directory');
  writeFileSync(blocker, 'x');
  const bad = join(blocker, 'logs');
  const name = `fall${process.pid}`;
  try {
    chmodSync(dir, 0o755);
    const mode = run(dir, ['--name', 'mode', '--', process.execPath, '-e', "console.log('mode-ok')"]);
    assert.equal(mode.status, 0, mode.stderr);
    assert.equal(statSync(dir).mode & 0o777, 0o755);
    const modeLog = outputLines(mode.stdout)[0].match(/^PASS mode \S+ (.+)$/)[1];
    assert.equal(statSync(modeLog).mode & 0o777, 0o600);

    const fell = run(dir, ['--name', name, '--', process.execPath, '-e', "console.log('fell')"], { RUN_LOG_DIR: bad });
    assert.equal(fell.status, 0, fell.stderr);
    const fellLog = outputLines(fell.stdout)[0].match(/^PASS \S+ \S+ (.+)$/)[1];
    assert.ok(fellLog.includes('-runs'), fell.stdout);
    assert.match(readFileSync(fellLog, 'utf8'), /fell/);
    const fellDir = dirname(fellLog);
    assert.match(basename(fellDir), /^run-log-test-.+-runs$/, 'the fallback folder belongs to this test');
    rmSync(fellDir, { recursive: true, force: true });

    const bare = run(dir, ['--name', 'nolog', '--', process.execPath, '-e', "console.log('still'); process.exit(0)"], {
      RUN_LOG_DIR: bad,
      TMPDIR: blocker,
    });
    assert.equal(bare.status, 0, bare.stderr);
    assert.match(`${bare.stdout}\n${bare.stderr}`, /could not write a log/);
    assert.match(bare.stdout, /^PASS nolog /m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SIGTERM stops the runner and the grandchild', async () => {
  const dir = freshDir();
  const pidfile = join(dir, 'grand.pid');
  const child = runLive(dir, [
    '--name', 'stop', '--', 'sh', '-c',
    'sleep 30 & echo $! > "$1"; wait', 'sh', pidfile,
  ]);
  let stdout = '';
  child.stdout.on('data', (buf) => { stdout += buf; });
  let pid;
  try {
    pid = await waitForPid(pidfile);
    child.kill('SIGTERM');
    const code = await exitCode(child, 8000);
    assert.equal(code, 143, stdout);
    await stopped(pid);
  } finally {
    if (pid) {
      try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a command that cannot start exits 1 and prints FAIL', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'missing', '--', 'no-such-run-log-program']);
    assert.equal(result.status, 1, result.stderr);
    assert.match(outputLines(result.stdout)[0], /^FAIL missing exit 1 /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the runner refuses every git and gh command, the CI log read included', () => {
  const dir = freshDir();
  const calls = join(dir, 'calls');
  const gitPath = writeRecorder(dir, 'git', calls);
  writeRecorder(dir, 'gh', calls);
  const env = {
    PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH ?? ''}`,
    GIT_CEILING_DIRECTORIES: dirname(dir),
  };
  const refused = [
    ['git', 'status'],
    ['git', 'log'],
    [gitPath, 'push'],
    ['GIT', 'status'],
    ['gh', 'pr', 'create'],
    ['gh', 'run', 'view', '12', '--log-failed', '--web'],
    ['gh', 'run', 'view', 'abc', '--log-failed'],
    ['gh', 'run', 'view', '123', '--log-failed'],
  ];
  try {
    for (const args of refused) {
      writeFileSync(calls, '');
      const result = run(dir, ['--', ...args], env, dir);
      const recorded = readFileSync(calls, 'utf8');
      assert.equal(result.status, 2, `${args.join(' ')}\nstdout:${result.stdout}\nstderr:${result.stderr}\ncalls:${recorded}`);
      assert.deepEqual(outputLines(result.stdout), [REFUSAL]);
      assert.equal(readdirSync(dir).some((file) => file.endsWith('.log')), false, args.join(' '));
      assert.equal(recorded, '', args.join(' '));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an unfinished log with a marker-like line in the middle survives pruning', () => {
  const dir = freshDir();
  const middle = join(dir, 'keep-20000101-000000-000.log');
  const finished = join(dir, 'keep-20000101-000000-001.log');
  const middleBody = `${'x'.repeat(40)}\nexit: 0 duration: 1ms end: 2000-01-01T00:00:00.000Z\nstill running\n`;
  try {
    writeFileSync(middle, middleBody);
    writeFileSync(finished, 'exit: 0 duration: 2ms end: 2000-01-01T00:00:02.000Z\n');
    const result = run(dir, ['--keep', '1', '--name', 'keep', '--', process.execPath, '-e', "console.log('current')"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(middle), true);
    assert.equal(readFileSync(middle, 'utf8'), middleBody);
    assert.equal(existsSync(finished), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a running log whose last line looks like the exit marker survives pruning', () => {
  const dir = freshDir();
  const running = join(dir, 'keep-20000101-000000-000.log');
  const ended = join(dir, 'keep-20000101-000000-001.log');
  const runningBody = 'command: tool\nexit: 0 duration: 1ms end: 2000-01-01T00:00:00.000Z\n';
  try {
    writeFileSync(running, runningBody);
    writeFileSync(`${running}.status.json`, `${JSON.stringify({
      name: 'keep', pid: process.pid, startedAt: '2000-01-01T00:00:00.000Z',
    })}\n`);
    writeFileSync(ended, 'exit: 0 duration: 2ms end: 2000-01-01T00:00:02.000Z\n');
    writeFileSync(`${ended}.status.json`, `${JSON.stringify({
      name: 'keep', pid: process.pid, exitCode: 0, startedAt: '2000-01-01T00:00:01.000Z',
    })}\n`);
    const result = run(dir, ['--keep', '1', '--name', 'keep', '--', process.execPath, '-e', "console.log('current')"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(running, 'utf8'), runningBody);
    assert.equal(existsSync(ended), false);
    assert.equal(existsSync(`${ended}.status.json`), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a status file that is not a status record does not end an unfinished log', () => {
  const dir = freshDir();
  try {
    const logs = ['[]', '{}', '"text"', '{"name":'].map((body, index) => {
      const log = join(dir, `keep-20000101-000000-00${index}.log`);
      writeFileSync(log, 'command: tool\npartial\n');
      writeFileSync(`${log}.status.json`, body);
      return log;
    });
    const result = run(dir, ['--keep', '1', '--name', 'keep', '--', process.execPath, '-e', "console.log('current')"]);
    assert.equal(result.status, 0, result.stderr);
    for (const log of logs) assert.equal(existsSync(log), true, log);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a folder named like the latest log keeps the log in the chosen folder', () => {
  const dir = freshDir();
  const folder = join(dir, 'busy-latest.log');
  try {
    mkdirSync(folder);
    const result = run(dir, ['--name', 'busy', '--', process.execPath, '-e', "console.log('kept here')"]);
    assert.equal(result.status, 0, result.stderr);
    const logPath = outputLines(result.stdout)[0].match(/^PASS busy \S+ (.+)$/)[1];
    assert.equal(dirname(logPath), dir);
    assert.match(readFileSync(logPath, 'utf8'), /kept here/);
    assert.equal(statSync(folder).isDirectory(), true);
    const stray = readdirSync(dir).filter((file) => /^busy-\d{8}-\d{6}-\d{3}\.log$/.test(file));
    assert.deepEqual(stray, [basename(logPath)]);
    const cleaned = run(dir, ['clean']);
    assert.equal(cleaned.status, 0, cleaned.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('latest falls back to a copy when a link cannot be made', () => {
  const dir = freshDir();
  const hook = join(dir, 'hook.mjs');
  writeFileSync(hook, [
    "import { registerHooks } from 'node:module';",
    'registerHooks({',
    '  load(url, context, nextLoad) {',
    '    const result = nextLoad(url, context);',
    "    if (String(url).includes('run-log.mjs')) {",
    '      const source = String(result.source);',
    "      if (!source.includes('symlinkSync(file, latest)')) throw new Error('link call site missing');",
    '      result.source = source.replace(',
    "        'symlinkSync(file, latest)',",
    "        '(function () { throw new Error(\"link failed\"); })()',",
    '      );',
    '    }',
    '    return result;',
    '  },',
    '});',
    '',
  ].join('\n'));
  const runCopy = (text) => spawnSync(
    process.execPath,
    ['--import', hook, SCRIPT, '--name', 'copy', '--', process.execPath, '-e', `console.log(${JSON.stringify(text)})`],
    { cwd: dir, env: cleanEnv(dir), encoding: 'utf8' },
  );
  try {
    const first = runCopy('first-copy');
    assert.equal(first.status, 0, first.stdout + first.stderr);
    const second = runCopy('second-copy');
    assert.equal(second.status, 0, second.stdout + second.stderr);
    const latest = join(dir, 'copy-latest.log');
    assert.equal(lstatSync(latest).isSymbolicLink(), false);
    const body = readFileSync(latest, 'utf8');
    assert.match(body, /second-copy/);
    assert.equal(body.includes('first-copy'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the default name uses two arguments and long names are hashed', () => {
  const dir = freshDir();
  try {
    const bin = join(dir, 'npm');
    writeFileSync(bin, '#!/bin/sh\necho ok\n');
    chmodSync(bin, 0o755);
    const two = run(dir, ['--', bin, '--silent', 'run', 'lint', 'extra']);
    assert.equal(two.status, 0, two.stderr);
    assert.match(outputLines(two.stdout)[0], /^PASS npm-run-lint /);

    const longA = run(dir, ['--', bin, 'a'.repeat(80)]);
    const longB = run(dir, ['--', bin, `${'a'.repeat(70)}${'b'.repeat(10)}`]);
    assert.equal(longA.status, 0, longA.stderr);
    assert.equal(longB.status, 0, longB.stderr);
    const nameA = outputLines(longA.stdout)[0].split(' ')[1];
    const nameB = outputLines(longB.stdout)[0].split(' ')[1];
    assert.ok(nameA.length <= 60, nameA);
    assert.ok(nameB.length <= 60, nameB);
    assert.notEqual(nameA, nameB);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('prune leaves an unfinished log and still passes when a log cannot be removed', () => {
  const dir = freshDir();
  const locked = join(dir, 'keep-20000101-000000-003.log');
  try {
    writeFileSync(join(dir, 'keep-20000101-000000-000.log'), 'exit: 0 duration: 1ms end: 2000-01-01T00:00:00.000Z\n');
    writeFileSync(join(dir, 'keep-20000101-000000-001.log'), 'command: sleep\nstart: 2000-01-01T00:00:00.000Z\n');
    symlinkSync(join(dir, 'missing-target'), join(dir, 'keep-20000101-000000-002.log'));
    writeFileSync(locked, 'exit: 1 duration: 1ms end: 2000-01-01T00:00:01.000Z\n');
    const flag = spawnSync('chflags', ['uchg', locked], { encoding: 'utf8' });
    assert.equal(flag.status, 0, flag.stderr);
    const result = run(dir, ['--keep', '1', '--name', 'keep', '--', process.execPath, '-e', "console.log('current')"]);
    assert.equal(result.status, 0, result.stderr);
    const lines = outputLines(result.stdout);
    assert.match(lines[0], /^PASS keep /);
    const logPath = lines[0].match(/^PASS keep \S+ (.+)$/)[1];
    assert.equal(existsSync(logPath), true);
    assert.equal(existsSync(join(dir, 'keep-20000101-000000-000.log')), false);
    assert.equal(existsSync(join(dir, 'keep-20000101-000000-001.log')), true);
    assert.equal(lstatSync(join(dir, 'keep-20000101-000000-002.log')).isSymbolicLink(), true);
    assert.equal(existsSync(locked), true);
  } finally {
    spawnSync('chflags', ['nouchg', locked]);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a log folder the runner did not create keeps its mode', () => {
  const dir = freshDir();
  try {
    chmodSync(dir, 0o755);
    const result = run(dir, ['--name', 'mode', '--', process.execPath, '-e', "console.log('mode-ok')"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(statSync(dir).mode & 0o777, 0o755);
    const created = join(dir, 'created-logs');
    const made = run(dir, ['--name', 'made', '--', process.execPath, '-e', "console.log('made')"], { RUN_LOG_DIR: created });
    assert.equal(made.status, 0, made.stderr);
    assert.equal(statSync(created).mode & 0o777, 0o700);
    const madeLog = outputLines(made.stdout)[0].match(/^PASS made \S+ (.+)$/)[1];
    assert.equal(statSync(madeLog).mode & 0o777, 0o600);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SIGKILL follows a child that ignores SIGTERM', async () => {
  const dir = freshDir();
  const pidfile = join(dir, 'child.pid');
  const ignore = join(dir, 'ignore-term.mjs');
  writeFileSync(ignore, [
    "import { writeFileSync } from 'node:fs';",
    "process.on('SIGTERM', () => {});",
    'writeFileSync(process.argv[2], String(process.pid));',
    'setInterval(() => {}, 1000);',
    '',
  ].join('\n'));
  const child = runLive(dir, ['--name', 'kill', '--', process.execPath, ignore, pidfile]);
  let stdout = '';
  child.stdout.on('data', (buf) => { stdout += buf; });
  let pid;
  try {
    pid = await waitForPid(pidfile);
    const started = Date.now();
    child.kill('SIGTERM');
    const code = await exitCode(child, 12000);
    const elapsed = Date.now() - started;
    assert.equal(code, 143, stdout);
    assert.ok(elapsed >= 4500, `stopped too soon (${elapsed}ms)`);
    assert.ok(elapsed < 10000, `stopped too late (${elapsed}ms)`);
    await stopped(pid);
  } finally {
    if (pid) {
      try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SIGINT exits 130', async () => {
  const dir = freshDir();
  const pidfile = join(dir, 'child.pid');
  const hang = join(dir, 'hang.mjs');
  writeFileSync(hang, [
    "import { writeFileSync } from 'node:fs';",
    'writeFileSync(process.argv[2], String(process.pid));',
    'setInterval(() => {}, 1000);',
    '',
  ].join('\n'));
  const child = runLive(dir, ['--name', 'intr', '--', process.execPath, hang, pidfile]);
  let stdout = '';
  child.stdout.on('data', (buf) => { stdout += buf; });
  let pid;
  try {
    pid = await waitForPid(pidfile);
    child.kill('SIGINT');
    const code = await exitCode(child, 4000);
    assert.equal(code, 130, stdout);
    await stopped(pid);
  } finally {
    if (pid) {
      try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--timeout stops a command that runs too long, prints TIMEOUT and exits 124', () => {
  const dir = freshDir();
  try {
    const started = Date.now();
    const result = run(dir, ['--timeout', '1', '--name', 'slow', '--', process.execPath, '-e', 'setTimeout(() => {}, 60000)']);
    const elapsed = Date.now() - started;
    assert.equal(result.status, 124, result.stdout + result.stderr);
    const lines = outputLines(result.stdout);
    const match = lines[0].match(/^TIMEOUT slow after \d+ms (.+)$/);
    assert.ok(match, lines[0]);
    assert.ok(elapsed < 8000, `took ${elapsed}ms`);
    assert.match(readFileSync(match[1], 'utf8'), /exit: 124 duration: \d+ms end: [^\n]*\n$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runState tells running, stalled and ended runs apart from fixed times', async () => {
  const { runState } = await import(SCRIPT);
  const start = Date.parse('2026-01-01T00:00:00.000Z');
  const at = (seconds) => new Date(start + seconds * 1000).toISOString();
  const running = { name: 'build', pid: 4242, startedAt: at(0), lastOutputAt: at(100) };
  assert.equal(runState(running, start + 200_000, 300).state, 'RUNNING');
  assert.equal(runState(running, start + 401_000, 300).state, 'STALLED');
  assert.equal(runState({ ...running, alive: false }, start + 200_000, 300).state, 'STALLED');
  assert.equal(runState({ ...running, alive: false, childAlive: false }, start + 200_000, 300).state, 'STALLED');
  assert.equal(runState({ ...running, alive: false, childAlive: true }, start + 900_000, 300).state, 'ORPHANED');
  const { pid, ...noPid } = running;
  assert.equal(pid, 4242);
  assert.equal(runState(noPid, start + 200_000, 300).state, 'STALLED');
  const ended = { ...running, endedAt: at(150), durationMs: 150_000 };
  assert.equal(runState({ ...ended, exitCode: 0 }, start + 900_000, 300).state, 'PASS');
  assert.equal(runState({ ...ended, exitCode: 3 }, start + 900_000, 300).state, 'FAIL');
  assert.equal(runState({ ...ended, exitCode: 124, timedOut: true }, start + 900_000, 300).state, 'TIMEOUT');
});

test('status after a finished run prints the line the run printed', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'done', '--', process.execPath, '-e', "console.log('ok')"]);
    assert.equal(result.status, 0, result.stderr);
    const passLine = outputLines(result.stdout)[0];
    assert.match(passLine, /^PASS done /);
    const status = run(dir, ['status', '--name', 'done']);
    assert.equal(status.status, 0, status.stderr);
    assert.deepEqual(outputLines(status.stdout), [passLine]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('clean deletes an ended run and keeps one that is still going', () => {
  const dir = freshDir();
  try {
    const result = run(dir, ['--name', 'old', '--', process.execPath, '-e', "console.log('ok')"]);
    assert.equal(result.status, 0, result.stderr);
    const endedLog = outputLines(result.stdout)[0].match(/^PASS old \S+ (.+)$/)[1];
    assert.equal(existsSync(`${endedLog}.status.json`), true);
    const runningLog = join(dir, 'live-20991231-235959-999.log');
    writeFileSync(runningLog, 'command: sleep\nstart: 2099-12-31T23:59:59.999Z\n');
    writeFileSync(`${runningLog}.status.json`, JSON.stringify({
      name: 'live', pid: process.pid, startedAt: new Date().toISOString(), lastOutputAt: new Date().toISOString(),
    }));
    const cleaned = run(dir, ['clean']);
    assert.equal(cleaned.status, 0, cleaned.stderr);
    assert.match(cleaned.stdout, /^Deleted 1 ended run from /);
    assert.equal(existsSync(endedLog), false);
    assert.equal(existsSync(`${endedLog}.status.json`), false);
    assert.equal(existsSync(runningLog), true);
    assert.equal(existsSync(`${runningLog}.status.json`), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a run whose runner is gone but whose command still runs shows as ORPHANED and clean keeps it', async () => {
  const dir = freshDir();
  const deadRunner = spawnSync(process.execPath, ['-e', '']);
  assert.equal(deadRunner.status, 0);
  const command = spawn('sleep', ['30'], { stdio: 'ignore' });
  const commandGone = new Promise((resolve) => command.once('exit', resolve));
  try {
    assert.ok(Number.isInteger(command.pid));
    const log = join(dir, 'orphan-20991231-235959-999.log');
    writeFileSync(log, 'command: sleep 30\nstart: 2099-12-31T23:59:59.999Z\n');
    const now = new Date().toISOString();
    writeFileSync(`${log}.status.json`, JSON.stringify({
      name: 'orphan', pid: deadRunner.pid, childPid: command.pid, startedAt: now, lastOutputAt: now,
    }));
    const status = run(dir, ['status', '--name', 'orphan']);
    assert.equal(status.status, 0, status.stderr);
    assert.deepEqual(outputLines(status.stdout), [
      `ORPHANED orphan command ${command.pid} still running, runner gone ${log}`,
    ]);
    const cleaned = run(dir, ['clean']);
    assert.equal(cleaned.status, 0, cleaned.stderr);
    assert.equal(existsSync(log), true);
    assert.equal(existsSync(`${log}.status.json`), true);
  } finally {
    command.kill('SIGKILL');
    await commandGone;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a run with neither the runner nor the command alive has ended and clean deletes it', () => {
  const dir = freshDir();
  try {
    const deadRunner = spawnSync(process.execPath, ['-e', '']);
    const deadCommand = spawnSync(process.execPath, ['-e', '']);
    const log = join(dir, 'gone-20991231-235959-999.log');
    writeFileSync(log, 'command: sleep 30\n');
    const now = new Date().toISOString();
    writeFileSync(`${log}.status.json`, JSON.stringify({
      name: 'gone', pid: deadRunner.pid, childPid: deadCommand.pid, startedAt: now, lastOutputAt: now,
    }));
    const status = run(dir, ['status', '--name', 'gone']);
    assert.match(outputLines(status.stdout)[0], /^STALLED gone /);
    const cleaned = run(dir, ['clean']);
    assert.equal(cleaned.status, 0, cleaned.stderr);
    assert.equal(existsSync(log), false);
    assert.equal(existsSync(`${log}.status.json`), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--timeout still reports when a process outside the group holds the output open', () => {
  const dir = freshDir();
  const pidfile = join(dir, 'escaped.pid');
  const escape = join(dir, 'escape.mjs');
  writeFileSync(escape, [
    "import { spawn } from 'node:child_process';",
    "import { writeFileSync } from 'node:fs';",
    "const kid = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { detached: true, stdio: 'inherit' });",
    'writeFileSync(process.argv[2], String(kid.pid));',
    'setTimeout(() => {}, 60000);',
    '',
  ].join('\n'));
  try {
    const started = Date.now();
    const result = run(dir, ['--timeout', '1', '--name', 'escaped', '--', process.execPath, escape, pidfile]);
    const elapsed = Date.now() - started;
    assert.equal(result.status, 124, result.stdout + result.stderr);
    assert.match(outputLines(result.stdout)[0], /^TIMEOUT escaped after \d+ms /);
    assert.ok(elapsed < 12000, `took ${elapsed}ms`);
  } finally {
    try { process.kill(Number(readFileSync(pidfile, 'utf8')), 'SIGKILL'); } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});
