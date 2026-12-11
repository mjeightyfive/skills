// The preflight probe reads a needs file and prints one line per check, with a fix under each
// failure, and exits 1 when anything blocks. These tests write needs files to a temp folder,
// run the script as a person would, and assert what it prints and its exit code.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = process.env.PREFLIGHT_SCRIPT ?? join(ROOT, 'skills/preflight/scripts/preflight.mjs');
const DIR = mkdtempSync(join(tmpdir(), 'preflight-test-'));
after(() => rmSync(DIR, { recursive: true, force: true }));
let count = 0;

/** Writes the needs file, runs the probe on it, and resolves to { code, out }. */
function probe(needs, args = [], env = {}) {
  const file = join(DIR, `needs-${++count}.json`);
  writeFileSync(file, typeof needs === 'string' ? needs : JSON.stringify(needs));
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, file, ...args], { cwd: ROOT, env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => done({ code, out }));
  });
}

const line = (out, label) => out.split('\n').find((l) => l.includes(label)) ?? '';
const fixAfter = (out, label) => {
  const lines = out.split('\n');
  return lines[lines.findIndex((l) => l.includes(label)) + 1] ?? '';
};

/** Puts a fake pmset first on the PATH, so the sleep check reads the given settings. */
const fakePmset = (name, sleepMinutes, source) => {
  const bin = join(DIR, name);
  mkdirSync(bin);
  const script = [
    '#!/bin/sh',
    `if [ "$2" = batt ]; then echo "Now drawing from '${source}'"; exit 0; fi`,
    'if [ "$2" = assertions ]; then echo " PreventUserIdleSystemSleep    0"; exit 0; fi',
    `echo " sleep                ${sleepMinutes}"`,
  ].join('\n');
  writeFileSync(join(bin, 'pmset'), `${script}\n`);
  chmodSync(join(bin, 'pmset'), 0o755);
  return { PATH: `${bin}:${process.env.PATH}` };
};

test('a missing tool fails with an install fix, and the run is blocked', async () => {
  const r = await probe({ tools: [{ name: 'preflight-no-such-tool', install: 'brew install preflight-no-such-tool' }] });
  assert.match(line(r.out, 'tool preflight-no-such-tool'), /^FAIL .*not on the PATH/);
  assert.match(fixAfter(r.out, 'tool preflight-no-such-tool'), /fix: install it before the task: brew install preflight-no-such-tool/);
  assert.match(r.out, /preflight: blocked\. 0 pass, 0 warn, 1 fail/);
  assert.equal(r.code, 1);
});

test('a tool passes at or above its minimum version and fails below it', async () => {
  const r = await probe({ tools: [{ name: 'node', min: '1.0' }, { name: 'node', min: '999' }] });
  const lines = r.out.split('\n').filter((l) => l.includes('tool node'));
  assert.match(lines[0], /^PASS tool node: \d+\.\d+\.\d+ >= 1\.0$/);
  assert.match(lines[1], /^FAIL tool node: \d+\.\d+\.\d+ is older than 999$/);
  assert.equal(r.code, 1);
});

test('a folder that can be seen but not read fails, and a readable one passes', async () => {
  const closed = join(DIR, 'closed');
  const open = join(DIR, 'open');
  mkdirSync(closed);
  mkdirSync(open);
  writeFileSync(join(open, 'a.txt'), 'x');
  chmodSync(closed, 0o000);
  try {
    const r = await probe({ volumes: [closed, open] });
    assert.match(line(r.out, `read ${closed}`), /^FAIL .*Permission denied/);
    assert.match(line(r.out, `read ${open}`), /^PASS .*listed 1 entries, read a\.txt/);
    assert.equal(r.code, 1);
  } finally {
    chmodSync(closed, 0o755);
  }
});

test('a folder that can be listed but whose file cannot be read fails', async () => {
  const listable = join(DIR, 'listable');
  mkdirSync(listable);
  writeFileSync(join(listable, 'locked.txt'), 'x');
  chmodSync(join(listable, 'locked.txt'), 0o000);
  try {
    const r = await probe({ volumes: [listable] });
    assert.match(line(r.out, `read ${listable}`), /^FAIL .*Permission denied/);
    assert.equal(r.code, 1);
  } finally {
    chmodSync(join(listable, 'locked.txt'), 0o644);
  }
});

test('an empty folder warns that reading is not proven', async () => {
  const empty = join(DIR, 'empty');
  mkdirSync(empty);
  const r = await probe({ volumes: [empty] });
  assert.match(line(r.out, `read ${empty}`), /^WARN .*listed 0 entries, but no file/);
  assert.equal(r.code, 0);
});

test('a disk with less free space than needed fails', async () => {
  const r = await probe({ disk: [{ path: DIR, minGB: 1e9 }, { path: DIR, minGB: 0 }] });
  const lines = r.out.split('\n').filter((l) => l.includes(`disk ${DIR}`));
  assert.match(lines[0], /^FAIL .*GB free, needs 1000000000 GB/);
  assert.match(lines[1], /^PASS .*GB free$/);
  assert.equal(r.code, 1);
});

test('a secret owned by another user fails even with a tight mode', { skip: !existsSync('/etc/master.passwd') }, async () => {
  const r = await probe({ secrets: ['/etc/master.passwd'] });
  assert.match(line(r.out, 'secret /etc/master.passwd'), /^FAIL .*owned by uid 0/);
  assert.match(fixAfter(r.out, 'secret /etc/master.passwd'), /chown/);
});

test('a secret is judged by its mode and never printed', async () => {
  const loose = join(DIR, 'loose-token');
  const tight = join(DIR, 'tight-token');
  writeFileSync(loose, 'preflight-secret-value');
  writeFileSync(tight, 'preflight-secret-value');
  chmodSync(loose, 0o644);
  chmodSync(tight, 0o600);
  const r = await probe(
    { secrets: [{ path: loose }, { path: tight }, { env: 'PREFLIGHT_TEST_SET' }, { env: 'PREFLIGHT_TEST_UNSET' }] },
    [],
    { PREFLIGHT_TEST_SET: 'preflight-secret-value' },
  );
  assert.match(line(r.out, `secret ${loose}`), /^FAIL .*mode 644: other users can read it/);
  assert.match(fixAfter(r.out, `secret ${loose}`), /chmod 600/);
  assert.match(line(r.out, `secret ${tight}`), /^PASS .*mode 600/);
  assert.match(line(r.out, 'secret $PREFLIGHT_TEST_SET'), /^PASS .*set \(value not read\)/);
  assert.match(line(r.out, 'secret $PREFLIGHT_TEST_UNSET'), /^FAIL .*not set in this context/);
  assert.ok(!r.out.includes('preflight-secret-value'));
});

test('a secret behind a symlink is judged by the file it points to', async () => {
  const target = join(DIR, 'linked-token');
  const link = join(DIR, 'token-link');
  writeFileSync(target, 'x');
  chmodSync(target, 0o600);
  symlinkSync(target, link);
  const r = await probe({ secrets: [link] });
  assert.match(line(r.out, `secret ${link}`), /^PASS .*mode 600/);
});

test('a file that is open, or has a -wal file beside it, is busy', async () => {
  const quiet = join(DIR, 'quiet.db');
  const logged = join(DIR, 'logged.db');
  const held = join(DIR, 'held.db');
  const journaled = join(DIR, 'journaled.db');
  for (const f of [quiet, logged, held, journaled]) writeFileSync(f, 'x');
  writeFileSync(`${logged}-wal`, 'x');
  writeFileSync(`${journaled}-journal`, 'x');
  const fd = openSync(held, 'r');
  try {
    const r = await probe({ files: [quiet, logged, held, journaled] });
    assert.match(line(r.out, `file ${quiet}`), /^PASS .*not open/);
    assert.match(line(r.out, `file ${logged}`), /^FAIL .*logged\.db-wal beside it/);
    assert.match(line(r.out, `file ${journaled}`), /^FAIL .*journaled\.db-journal beside it/);
    assert.match(line(r.out, `file ${held}`), /^FAIL .*open by process \d+/);
    assert.match(fixAfter(r.out, `file ${held}`), /\.backup/);
  } finally {
    closeSync(fd);
  }
});

test('a gate that already fails blocks, unless the needs file accepts it as known', async () => {
  const failing = `"${process.execPath}" -e "console.log('old failure'); process.exit(3)"`;
  const blocked = await probe({ gate: { command: failing } });
  assert.match(line(blocked.out, 'gate '), /^FAIL .*fails before the task, exit 3: old failure/);
  assert.equal(blocked.code, 1);
  const known = await probe({ gate: { command: failing, allowFail: true } });
  assert.match(line(known.out, 'gate '), /^WARN /);
  assert.match(fixAfter(known.out, 'gate '), /record this failure in the plan/);
  assert.equal(known.code, 0);
});

test('usage blocks when the high estimate does not fit before the reserve', async () => {
  const needs = { usage: { name: '5-hour window', estimateHigh: 10, reserve: 8 } };
  const full = await probe(needs, ['--usage-used', '88']);
  assert.match(line(full.out, 'usage 5-hour window'), /^FAIL .*88 % used, task needs up to 10 %, 4 % left/);
  assert.match(fixAfter(full.out, 'usage 5-hour window'), /another account/);
  const roomy = await probe(needs, ['--usage-used', '40']);
  assert.match(line(roomy.out, 'usage 5-hour window'), /^PASS /);
  const read = await probe({
    usage: { command: `"${process.execPath}" -e "console.log('Current session: 30% used')"`, pattern: 'Current session: (\\d+)% used', estimateHigh: 10 },
  });
  assert.match(line(read.out, 'usage window'), /^PASS .*30 % used/);
});

test('usage that would reach exactly 100 % blocks', async () => {
  const exact = await probe({ usage: { estimateHigh: 20, reserve: 8 } }, ['--usage-used', '72']);
  assert.match(line(exact.out, 'usage window'), /^FAIL /);
  const under = await probe({ usage: { estimateHigh: 20, reserve: 8 } }, ['--usage-used', '71']);
  assert.match(line(under.out, 'usage window'), /^PASS /);
});

test('usage output that does not match the pattern warns instead of passing', async () => {
  const r = await probe({ usage: { command: `"${process.execPath}" -e "console.log('no numbers here')"`, pattern: 'used: (\\d+)', estimateHigh: 10 } });
  assert.match(line(r.out, 'usage window'), /^WARN .*no match/);
});

test('a host name reaches ssh only as a host, and an unreachable one fails with a fix', async () => {
  const bin = join(DIR, 'fake-ssh-bin');
  mkdirSync(bin);
  const log = join(DIR, 'ssh-args.log');
  writeFileSync(
    join(bin, 'ssh'),
    `#!/bin/sh\nprintf '%s|' "$@" >> '${log}'\necho 'ssh: connect to host other-mac.local port 22: No route to host' >&2\nexit 255\n`,
  );
  chmodSync(join(bin, 'ssh'), 0o755);
  const r = await probe({ ssh: ['other-mac.local'], tools: [{ name: 'node', host: 'other-mac.local' }] }, [], { PATH: `${bin}:${process.env.PATH}` });
  assert.match(line(r.out, 'ssh other-mac.local'), /^FAIL \[present\] ssh other-mac.local: .*No route to host/);
  assert.match(fixAfter(r.out, 'ssh other-mac.local'), process.platform === 'darwin' ? /Local Network/ : /on this network/);
  assert.match(line(r.out, 'tool node on other-mac.local'), /^SKIP .*ssh to other-mac.local failed above/);
  assert.equal(readFileSync(log, 'utf8'), '-o|BatchMode=yes|-o|ConnectTimeout=5|other-mac.local|true|');
  assert.equal(r.code, 1);
});

test('a tool checked by its own command passes on exit 0 and fails otherwise', async () => {
  const r = await probe({
    tools: [
      { name: 'works', command: [process.execPath, '-e', 'console.log("ok 1.2")'] },
      { name: 'broken', command: [process.execPath, '-e', 'process.exit(4)'], install: 'run the installer' },
    ],
  });
  assert.match(line(r.out, 'tool works'), /^PASS tool works: ok 1\.2$/);
  assert.match(line(r.out, 'tool broken'), /^FAIL tool broken: exit 4$/);
  assert.match(fixAfter(r.out, 'tool broken'), /run the installer/);
});

test('git checks the branch and a clean tree, and names a missing repository', async () => {
  const repo = join(DIR, 'repo');
  mkdirSync(repo);
  const git = (...args) => spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'work');
  writeFileSync(join(repo, 'loose.txt'), 'x');
  const r = await probe({ git: { repo, branch: 'other', clean: true } });
  assert.match(line(r.out, 'git branch other'), /^FAIL .*on work/);
  assert.match(line(r.out, 'git clean tree'), /^FAIL .*1 uncommitted paths/);
  const right = await probe({ git: { repo, branch: 'work' } });
  assert.match(line(right.out, 'git branch work'), /^PASS /);
  const none = await probe({ git: { repo: join(DIR, 'no-repo-here'), clean: true } });
  assert.match(line(none.out, 'git clean tree'), /^FAIL /);
  assert.match(fixAfter(none.out, 'git clean tree'), /is a git repository/);
});

test('a local ref that does not resolve is not fetched from a remote named after its folder', async () => {
  const r = await probe({ git: { repo: ROOT, refs: ['feature/preflight-test-missing'] } });
  assert.match(fixAfter(r.out, 'git ref feature/'), /fetch --all --tags/);
});

test('a gate that cannot start names the folder', async () => {
  const r = await probe({ gate: { command: 'true', cwd: join(DIR, 'no-such-folder') } });
  assert.match(line(r.out, 'gate true'), /^FAIL .*could not start it in .*no-such-folder/);
});

test('an unattended run without a deadline and an idle exit fails', async () => {
  const r = await probe({ run: { deadlineMinutes: 180 } }, ['--mode', 'unattended']);
  assert.match(line(r.out, 'run limits'), /^FAIL run limits: no exit a few minutes after the final report/);
  const ok = await probe({ run: { unattended: true, deadlineMinutes: 180, idleExitMinutes: 3 } });
  assert.match(line(ok.out, 'run limits'), /^PASS /);
});

test('the run-limits fix names the run key and both fields', async () => {
  const r = await probe({ run: {} }, ['--mode', 'unattended']);
  const fix = fixAfter(r.out, 'run limits');
  assert.match(fix, /"run"/);
  assert.match(fix, /deadlineMinutes/);
  assert.match(fix, /idleExitMinutes/);
});

test('unattended, a usage window with no reading fails; attended, it warns', async () => {
  const needs = { usage: { name: '5-hour window', estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 } };
  const awake = fakePmset('pmset-awake-mode', 0, 'AC Power');
  const lone = await probe(needs, ['--mode', 'unattended'], awake);
  assert.match(line(lone.out, 'usage 5-hour window'), /^FAIL .*unknown/);
  assert.match(fixAfter(lone.out, 'usage 5-hour window'), /--usage-used/);
  assert.equal(lone.code, 1);
  const present = await probe(needs, ['--mode', 'attended'], awake);
  assert.match(line(present.out, 'usage 5-hour window'), /^WARN .*unknown/);
  assert.equal(present.code, 0);
});

test('a needs file that marks the run unattended fails a usage window with no reading, even in attended mode', async () => {
  const needs = { usage: { name: 'w1', estimateHigh: 10 }, run: { unattended: true, deadlineMinutes: 60, idleExitMinutes: 3 } };
  const r = await probe(needs, ['--mode', 'attended'], fakePmset('pmset-awake-run', 0, 'AC Power'));
  assert.match(line(r.out, 'usage w1'), /^FAIL .*unknown/);
  assert.equal(r.code, 1);
});

test('attended, a later usage window and an unmatched pattern warn with the right fix', async () => {
  const later = await probe({ usage: [{ name: 'first window', estimateHigh: 10 }, { name: 'second window', estimateHigh: 10 }] }, ['--usage-used', '20']);
  assert.match(line(later.out, 'usage second window'), /^WARN .*unknown/);
  assert.match(fixAfter(later.out, 'usage second window'), /"command" and "pattern": --usage-used sets only the first window/);
  const unmatched = await probe({ usage: { command: `"${process.execPath}" -e "console.log('no numbers here')"`, pattern: 'used: (\\d+)', estimateHigh: 10 } });
  assert.match(line(unmatched.out, 'usage window'), /^WARN .*no match/);
  assert.match(fixAfter(unmatched.out, 'usage window'), /fix "pattern" so it matches/);
});

test('unattended, a usage reading from --usage-used with room left passes', async () => {
  const r = await probe({ usage: { name: '5-hour window', estimateHigh: 10 } }, ['--mode', 'unattended', '--usage-used', '40']);
  assert.match(line(r.out, 'usage 5-hour window'), /^PASS .*40 % used/);
});

test('unattended, usage output that does not match the pattern fails', async () => {
  const r = await probe(
    { usage: { command: `"${process.execPath}" -e "console.log('no numbers here')"`, pattern: 'used: (\\d+)', estimateHigh: 10 } },
    ['--mode', 'unattended'],
  );
  assert.match(line(r.out, 'usage window'), /^FAIL .*no match/);
  assert.match(fixAfter(r.out, 'usage window'), /fix "pattern" so it matches/);
});

test('unattended, --usage-used sets only the first usage window, and the fix for a later one says so', async () => {
  const needs = { usage: [{ name: 'first window', estimateHigh: 10 }, { name: 'second window', estimateHigh: 10 }] };
  const r = await probe(needs, ['--mode', 'unattended', '--usage-used', '20']);
  assert.match(line(r.out, 'usage first window'), /^PASS /);
  assert.match(line(r.out, 'usage second window'), /^FAIL .*unknown/);
  assert.match(fixAfter(r.out, 'usage second window'), /"command" and "pattern": --usage-used sets only the first window/);
});

test('a usage command that prints a reading but exits non-zero gives no reading', async () => {
  const needs = {
    usage: { name: 'w2', command: `"${process.execPath}" -e "console.log('40% used'); process.exit(3)"`, estimateHigh: 10 },
    run: { deadlineMinutes: 60, idleExitMinutes: 3 },
  };
  const awake = fakePmset('pmset-awake-exit', 0, 'AC Power');
  const lone = await probe(needs, ['--mode', 'unattended'], awake);
  assert.match(line(lone.out, 'usage w2'), /^FAIL usage w2: w2 unknown: command exited 3$/);
  assert.match(fixAfter(lone.out, 'usage w2'), /fix: make "command" exit 0 when run from this context, or pass --usage-used <percent>/);
  assert.doesNotMatch(fixAfter(lone.out, 'usage w2'), /pattern/);
  assert.equal(lone.code, 1);
  const present = await probe(needs, ['--mode', 'attended'], awake);
  assert.match(line(present.out, 'usage w2'), /^WARN usage w2: w2 unknown: command exited 3$/);
  assert.equal(present.code, 0);
});

test('the fix for a later usage window whose command fails does not offer --usage-used', async () => {
  const r = await probe({ usage: [{ name: 'w4', estimateHigh: 10 }, { name: 'w5', command: 'echo 40% used; exit 3', estimateHigh: 10 }] }, ['--usage-used', '20']);
  assert.match(line(r.out, 'usage w5'), /^WARN .*command exited 3$/);
  assert.match(fixAfter(r.out, 'usage w5'), /fix: make "command" exit 0 when run from this context\.$/);
});

test('a usage command that cannot be started does not pass', async () => {
  const r = await probe({ usage: { name: 'w3', command: 'echo 40% used; preflight-no-such-usage-command', estimateHigh: 10 } });
  assert.match(line(r.out, 'usage w3'), /^WARN usage w3: w3 unknown: command not found$/);
  assert.match(fixAfter(r.out, 'usage w3'), /make "command" exit 0/);
});

test('a usage command that kills itself did not finish, and did not time out', async () => {
  const term = await probe({ usage: { name: 'w6', command: 'echo 30% used; kill $$', estimateHigh: 10 } });
  assert.match(line(term.out, 'usage w6'), /^WARN usage w6: w6 unknown: command did not finish \(killed by SIGTERM\)$/);
  const killed = await probe({ usage: { name: 'w7', command: 'echo 30% used; kill -9 $$', estimateHigh: 10 } });
  assert.match(line(killed.out, 'usage w7'), /^WARN usage w7: w7 unknown: command did not finish \(killed by SIGKILL\)$/);
});

test('a gate that kills itself is reported as killed, not as still running', async () => {
  const r = await probe({ gate: 'kill $$' });
  assert.match(line(r.out, 'gate kill'), /^FAIL .*fails before the task, killed by SIGTERM$/);
});

test('a usage reading outside 0 to 100 gives no reading', async () => {
  for (const [name, command] of [['w8', 'echo used -50'], ['w9', 'echo used 150']]) {
    const r = await probe({ usage: { name, command, pattern: 'used (-?\\d+)', estimateHigh: 10 } });
    assert.match(line(r.out, `usage ${name}`), new RegExp(`^WARN usage ${name}: ${name} unknown: reading out of range$`));
    assert.match(fixAfter(r.out, `usage ${name}`), /fix "pattern" so its group captures the used share/);
  }
  const needs = (name, command) => ({ usage: { name, command, estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 } });
  const awake = fakePmset('pmset-awake-edges', 0, 'AC Power');
  const none = await probe(needs('w10', 'echo 0% used'), ['--mode', 'unattended'], awake);
  assert.match(line(none.out, 'usage w10'), /^PASS usage w10: w10 0 % used/);
  assert.equal(none.code, 0);
  const full = await probe(needs('w11', 'echo 100.0% used'), ['--mode', 'unattended'], awake);
  assert.match(line(full.out, 'usage w11'), /^FAIL usage w11: w11 100 % used, task needs up to 10 %/);
  assert.equal(full.code, 1);
});

test('a usage capture that is not a plain decimal is no match, even unattended', async () => {
  const awake = fakePmset('pmset-awake-capture', 0, 'AC Power');
  for (const [name, command, pattern] of [['w12', 'echo used:', 'used:(\\d*)'], ['w13', 'echo used: 0x10', 'used: (\\w+)']]) {
    const r = await probe({ usage: { name, command, pattern, estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 } }, ['--mode', 'unattended'], awake);
    assert.match(line(r.out, `usage ${name}`), new RegExp(`^FAIL usage ${name}: ${name} unknown: no match in the command's output$`));
    assert.equal(r.code, 1, name);
  }
  const spaced = await probe({ usage: { name: 'w15', command: 'echo "used: 40 ;"', pattern: 'used:([^;]*);', estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 } }, ['--mode', 'unattended'], awake);
  assert.match(line(spaced.out, 'usage w15'), /^PASS usage w15: w15 40 % used/);
  assert.equal(spaced.code, 0);
});

test('a command stopped for printing too much says so, not that it was killed', async () => {
  const flood = 'head -c 70000000 /dev/zero';
  const usage = await probe({ usage: { name: 'w14', command: flood, estimateHigh: 10 } });
  assert.match(line(usage.out, 'usage w14'), /^WARN usage w14: w14 unknown: command did not finish \(printed more than 64 MiB\)$/);
  const gated = await probe({ gate: flood });
  assert.match(line(gated.out, 'gate head'), /^FAIL .*fails before the task, printed more than 64 MiB$/);
});

test('a usage command past its time limit gives no reading, and says which limit to raise', async () => {
  const r = await probe({ usage: { name: 'w16', command: 'sleep 3; echo 40% used', timeoutSeconds: 0.3, estimateHigh: 10 } });
  assert.match(line(r.out, 'usage w16'), /^WARN usage w16: w16 unknown: command still running after 0.3 s$/);
  assert.match(fixAfter(r.out, 'usage w16'), /raise "timeoutSeconds"/);
});

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const survivors = (marker) => spawnSync('pgrep', ['-f', marker], { encoding: 'utf8' }).stdout.trim();

test('a passing gate does not leave the processes it started running', async () => {
  const marker = `sleep 33.${process.pid}`;
  const started = Date.now();
  const r = await probe({ gate: { command: `${marker} & echo started`, timeoutMinutes: 0.5 } });
  assert.match(line(r.out, 'gate'), /^PASS /);
  assert.ok(Date.now() - started < 10_000, 'the probe waited for the background process');
  await wait(300);
  assert.equal(survivors(marker), '');
});

test('a gate killed by a signal Node ignores still fails', async () => {
  for (const signal of ['PIPE', 'USR1']) {
    const r = await probe({ gate: `kill -${signal} $$` });
    assert.match(line(r.out, 'gate'), new RegExp(`^FAIL .*killed by SIG${signal}`), signal);
  }
});

test('a gate that prints the time-limit marker itself is not reported as out of time', async () => {
  const r = await probe({ gate: 'echo "run-in-own-group: stopped at the time limit" >&2; exit 124' });
  assert.match(line(r.out, 'gate'), /^FAIL .*fails before the task, exit 124: run-in-own-group/);
});

test('time limits that are not whole milliseconds do not crash a check', async () => {
  const r = await probe({ usage: { name: 'w17', command: 'echo 40% used', timeoutSeconds: 2.01, estimateHigh: 10 }, gate: { command: 'true', timeoutMinutes: 8.2 } });
  assert.match(line(r.out, 'usage w17'), /^PASS /);
  assert.match(line(r.out, 'gate true'), /^PASS /);
});

test('the gate runs through the symlinked skill folder, even when Node keeps the symlink path', () => {
  const file = join(DIR, `needs-${++count}.json`);
  writeFileSync(file, JSON.stringify({ gate: 'echo hi; exit 5' }));
  // Link to the folder of the script under test, so a copy named by PREFLIGHT_SCRIPT is tested too.
  const link = join(DIR, `linked-scripts-${count}`);
  symlinkSync(dirname(SCRIPT), link);
  const r = spawnSync(process.execPath, [join(link, 'preflight.mjs'), file], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '--preserve-symlinks-main' } });
  assert.match(line(r.stdout, 'gate'), /^FAIL .*exit 5: hi$/);
});

test('a gate killed by a signal Node has no name for still fails', async () => {
  const r = await probe({ gate: 'kill -EMT $$; exit 0' });
  assert.match(line(r.out, 'gate'), /^FAIL /);
});

test('a gate whose whole group gets a signal Node has no name for still fails', async () => {
  const gated = await probe({ gate: 'kill -EMT 0; sleep 1; exit 0' });
  assert.match(line(gated.out, 'gate'), /^FAIL /);
  const usage = await probe({ usage: { name: 'w20', command: 'echo 40% used; kill -EMT 0; sleep 1', estimateHigh: 10 } });
  assert.doesNotMatch(line(usage.out, 'usage w20'), /^PASS /);
});

test('an exit code that matches a stop signal ends the gate at once instead of stopping the probe', async () => {
  const started = Date.now();
  const r = await probe({ gate: { command: 'exit 145', timeoutMinutes: 0.05 } });
  assert.match(line(r.out, 'gate'), /^FAIL .*fails before the task, exit 145$/);
  assert.ok(Date.now() - started < 10_000, `the probe took ${Date.now() - started} ms`);
});

test('a time limit longer than one timer can wait does not stop the command at once', async () => {
  const r = await probe({ gate: { command: 'echo ok', timeoutMinutes: 40000 }, usage: { name: 'w19', command: 'echo 40% used', timeoutSeconds: 2200000, estimateHigh: 10 } });
  assert.match(line(r.out, 'gate echo'), /^PASS /);
  assert.match(line(r.out, 'usage w19'), /^PASS /);
});

test('a process that leaves the gate\'s group does not hold the probe until its backstop', async () => {
  const marker = `sleep 37.${process.pid}`;
  const started = Date.now();
  try {
    const r = await probe({ gate: { command: `set -m; ${marker} & exit 0`, timeoutMinutes: 0.5 } });
    assert.match(line(r.out, 'gate'), /^PASS /);
    assert.ok(Date.now() - started < 15_000, `the probe took ${Date.now() - started} ms`);
  } finally {
    // The escaped process is outside every group the probe stops, so the test stops it itself.
    for (const pid of survivors(marker).split('\n').filter(Boolean)) process.kill(Number(pid), 'SIGKILL');
  }
});

test('when the probe is interrupted, the gate gets time to clean up', async () => {
  const cleaned = join(DIR, `interrupted-${++count}`);
  const marker = `sleep 38.${process.pid}`;
  const file = join(DIR, `needs-${count}.json`);
  writeFileSync(file, JSON.stringify({ gate: { command: `trap 'touch ${cleaned}; exit 1' INT TERM; ${marker} & wait`, timeoutMinutes: 0.5 } }));
  const child = spawn(process.execPath, [SCRIPT, file], { cwd: ROOT, detached: true, stdio: 'ignore' });
  await wait(1_000);
  process.kill(-child.pid, 'SIGINT');
  await wait(2_000);
  assert.ok(existsSync(cleaned), 'the gate was killed before its cleanup ran');
  assert.equal(survivors(marker), '');
});

test('a usage command does not leave the processes it started running', async () => {
  const marker = `sleep 35.${process.pid}`;
  const r = await probe({ usage: { name: 'w18', command: `${marker} & echo 40% used`, timeoutSeconds: 20, estimateHigh: 10 } });
  assert.match(line(r.out, 'usage w18'), /^PASS usage w18: w18 40 % used/);
  await wait(300);
  assert.equal(survivors(marker), '');
});

test('after a passing gate, a background helper gets time to clean up before it is killed', async () => {
  const cleaned = join(DIR, `cleaned-${++count}`);
  const helper = `(trap 'sleep 2; touch ${cleaned}; exit' TERM; while :; do sleep 0.2; done) & sleep 0.5; exit 0`;
  const r = await probe({ gate: { command: helper, timeoutMinutes: 0.5 } });
  assert.match(line(r.out, 'gate'), /^PASS /);
  assert.ok(existsSync(cleaned), 'the helper was killed before its cleanup ran');
});

test('a gate stops when the probe dies, even if nothing has collected the dead probe yet', async () => {
  const marker = `sleep 36.${process.pid}`;
  const file = join(DIR, `needs-${++count}.json`);
  writeFileSync(file, JSON.stringify({ gate: { command: `${marker} & ${marker}`, timeoutMinutes: 0.5 } }));
  // Perl forks the probe, stops it after 1.5 s, and then sleeps without reaping it.
  const parent = spawn('perl', ['-e', 'my $pid = fork; if (!$pid) { exec @ARGV; exit 127 } sleep 1.5; select(undef, undef, undef, 1.5); kill "TERM", $pid; sleep 30', process.execPath, SCRIPT, file], { cwd: ROOT, stdio: 'ignore' });
  try {
    await wait(1_500);
    assert.notEqual(survivors(marker), '', 'the gate did not start');
    await wait(4_500);
    assert.equal(survivors(marker), '');
  } finally {
    parent.kill('SIGKILL');
  }
});

test('a gate outlives neither a probe killed with SIGKILL nor its own runner', async () => {
  const marker = `sleep 34.${process.pid}`;
  const file = join(DIR, `needs-${++count}.json`);
  writeFileSync(file, JSON.stringify({ gate: { command: `${marker} & ${marker}`, timeoutMinutes: 0.5 } }));
  const child = spawn(process.execPath, [SCRIPT, file], { cwd: ROOT, detached: true, stdio: 'ignore' });
  await wait(1_000);
  assert.notEqual(survivors(marker), '', 'the gate did not start');
  process.kill(-child.pid, 'SIGKILL');
  await wait(2_500);
  assert.equal(survivors(marker), '');
});

test('an lsof that is killed does not count as proof that a file is not open', async () => {
  const bin = join(DIR, 'lsof-killed');
  mkdirSync(bin);
  writeFileSync(join(bin, 'lsof'), '#!/bin/sh\nkill -9 $$\n');
  chmodSync(join(bin, 'lsof'), 0o755);
  const target = join(DIR, `data-${count}.db`);
  writeFileSync(target, 'x');
  const r = await probe({ files: [target] }, [], { PATH: `${bin}:${process.env.PATH}` });
  assert.match(line(r.out, 'file '), /^WARN .*open files not checked: lsof killed by SIGKILL/);
});

test('a gate stopped at its time limit also stops the processes it started', async () => {
  const marker = `sleep 31.${process.pid}`;
  const r = await probe({ gate: { command: `${marker} & ${marker}`, timeoutMinutes: 0.01 } });
  assert.match(line(r.out, 'gate'), /^FAIL .*fails before the task, still running after 0.01 min$/);
  // Give the group's SIGTERM a moment to land before looking for survivors.
  await new Promise((done) => setTimeout(done, 300));
  const left = spawnSync('pgrep', ['-f', marker], { encoding: 'utf8' });
  assert.equal(left.stdout.trim(), '', `processes left running: ${left.stdout}`);
});

test('a tool command that is killed or prints too much says how it ended, not exit null', async () => {
  const r = await probe({ tools: [{ name: 'selfkill', command: ['sh', '-c', 'kill -9 $$'] }, { name: 'floody', command: ['sh', '-c', 'yes | head -c 70000000'] }] });
  assert.match(line(r.out, 'tool selfkill'), /^FAIL tool selfkill: killed by SIGKILL$/);
  assert.match(line(r.out, 'tool floody'), /^FAIL tool floody: printed more than 64 MiB$/);
});

test('--usage-used takes only a number from 0 to 100', async () => {
  for (const args of [['--usage-used', ''], ['--usage-used', ' '], ['--usage-used', '-50'], ['--usage-used', '101'], ['--usage-used', 'Infinity'], ['--usage-used', '0x10'], ['--usage-used', '1e2'], ['--usage-used']]) {
    const r = await probe({ usage: { estimateHigh: 10 } }, args);
    assert.match(r.out, /--usage-used needs a number from 0 to 100/, JSON.stringify(args));
    assert.equal(r.code, 2, JSON.stringify(args));
  }
  const none = await probe({ usage: { estimateHigh: 10 } }, ['--usage-used', '0']);
  assert.match(line(none.out, 'usage window'), /^PASS .*0 % used/);
  assert.equal(none.code, 0);
  const full = await probe({ usage: { estimateHigh: 10 } }, ['--usage-used', '100']);
  assert.match(line(full.out, 'usage window'), /^FAIL .*100 % used/);
  assert.equal(full.code, 1);
});

test('a Mac on battery warns even with sleep off, and one that sleeps fails', { skip: process.platform !== 'darwin' }, async () => {
  const battery = await probe({ sleep: true }, [], fakePmset('pmset-battery', 0, 'Battery Power'));
  assert.match(line(battery.out, 'sleep'), /^WARN sleep: system sleep is off, on battery/);
  const sleeps = await probe({ sleep: true }, [], fakePmset('pmset-sleeps', 10, 'AC Power'));
  assert.match(line(sleeps.out, 'sleep'), /^FAIL sleep: system sleeps after 10 min idle/);
  assert.match(fixAfter(sleeps.out, 'FAIL sleep'), /caffeinate -i/);
  assert.equal(sleeps.code, 1);
});

test('checks that may raise a permission prompt are listed first and marked', async () => {
  const r = await probe({ tools: ['node'], volumes: ['/Volumes/preflight-test-none'], ssh: ['build-mac.local'] }, ['--list']);
  const checks = r.out.split('\n').slice(1, 4);
  assert.deepEqual(checks, ['[present] ssh build-mac.local', '[present] read /Volumes/preflight-test-none', 'tool node']);
  assert.equal(r.code, 0);
});

test('a ref that does not resolve fails with the fetch to run', async () => {
  const r = await probe({ git: { repo: ROOT, refs: ['origin/preflight-test-missing'] } });
  assert.match(line(r.out, 'git ref origin/preflight-test-missing'), /^FAIL .*does not resolve/);
  assert.match(fixAfter(r.out, 'git ref'), /fetch origin preflight-test-missing/);
});

test('a URL this context can reach passes, and one it cannot reach fails with the fix', async () => {
  const server = createServer((req, res) => res.end()).listen(0, '127.0.0.1');
  await new Promise((ready) => server.once('listening', ready));
  const port = server.address().port;
  try {
    const r = await probe({ urls: [`http://127.0.0.1:${port}/`, 'http://127.0.0.1:1/'] });
    assert.match(line(r.out, `url http://127.0.0.1:${port}/`), /^PASS .*HTTP 200/);
    assert.match(line(r.out, 'url http://127.0.0.1:1/'), /^FAIL /);
    assert.match(fixAfter(r.out, 'url http://127.0.0.1:1/'), /network rules/);
  } finally {
    server.close();
  }
});

test('a needs file with an unknown key is refused with exit 2', async () => {
  const r = await probe({ toolz: ['node'] });
  assert.match(r.out, /unknown key toolz/);
  assert.equal(r.code, 2);
});

test('a needs file of the wrong shape is refused with exit 2, so no check is dropped', async () => {
  const cases = [
    [{ volumes: [{}] }, /volumes\[0\] needs path/],
    [{ secrets: [{}] }, /secrets\[0\] needs exactly one of path, env/],
    [{ gate: true }, /gate must be an object or a command/],
    [{ git: 'main' }, /git must be an object/],
    [{ git: { branc: 'main' } }, /git has unknown field branc/],
    [{ tools: [{ name: 'node', minimum: '999' }] }, /tools\[0\] has unknown field minimum/],
    [{ tools: [{ name: 'node', min: 26.2 }] }, /tools\[0\]\.min must be a version in quotes/],
    [{ tools: [5] }, /tools\[0\]\.name must be a non-empty string/],
    [{ ssh: [{}] }, /ssh\[0\] needs host/],
    [{ ssh: ['-oProxyCommand=true'] }, /ssh\[0\]\.host must be a host name/],
    [{ files: [{ path: 'a.db', host: '-x' }] }, /files\[0\]\.host must be a host name/],
    [{ sleep: 'yes' }, /sleep must be true or false/],
    [{ usage: { command: 'true', pattern: 'used \\d+' } }, /usage\[0\]\.pattern must be a regular expression with a \(group\)/],
    [{ usage: { command: 'true', usedPercent: 10 } }, /usage\[0\] cannot have usedPercent with command/],
    [{ tools: [{ name: 'node', command: ['node', '--version'], min: '999' }] }, /tools\[0\] cannot have command with min/],
    [{ tools: [{ name: 'node', command: ['node', '--version'], host: 'other-mac' }] }, /tools\[0\] cannot have command with host/],
    [{ tools: [{ name: 'node', command: 'node --version' }] }, /tools\[0\]\.command must be a list of words/],
    [{ git: { repo: '.' } }, /git checks nothing/],
    [{ gate: { command: 'true', timeoutMinutes: 0 } }, /gate\.timeoutMinutes must be a number above 0/],
    [{ usage: { usedPercent: 150 } }, /usage\[0\]\.usedPercent must be a number from 0 to 100/],
    [{ usage: { usedPercent: -1 } }, /usage\[0\]\.usedPercent must be a number from 0 to 100/],
  ];
  for (const [needs, message] of cases) {
    const r = await probe(needs);
    assert.match(r.out, message, JSON.stringify(needs));
    assert.equal(r.code, 2, JSON.stringify(needs));
  }
});

test('wrong arguments are refused with exit 2', async () => {
  for (const args of [['--mode', 'sometimes'], ['--usage-used', 'lots'], ['--verbose']]) {
    const r = await probe({}, args);
    assert.equal(r.code, 2, args.join(' '));
  }
});
