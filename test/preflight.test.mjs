// The preflight probe reads a needs file and prints one line per check, with a fix under each
// failure, and exits 1 when anything blocks. These tests write needs files to a temp folder,
// run the script as a person would, and assert what it prints and its exit code.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { constants as osConstants, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = process.env.PREFLIGHT_SCRIPT ?? join(ROOT, 'skills/preflight/scripts/preflight.mjs');
const RUNNER = join(dirname(SCRIPT), 'run-in-own-group.mjs');
const DIR = mkdtempSync(join(tmpdir(), 'preflight-test-'));
after(() => rmSync(DIR, { recursive: true, force: true }));
// Give installed-tool cases the same PATH on machines without Codex.
symlinkSync(process.execPath, join(DIR, 'codex'));
symlinkSync(process.execPath, join(DIR, 'claude'));
let count = 0;
// The tests may run inside a chat. Without this they would judge that chat's own mode.
delete process.env.CLAUDE_CODE_SESSION_ID;
delete process.env.CLAUDE_CODE_ENTRYPOINT;

/** Writes the needs file, runs the probe on it, and resolves to { code, out }. */
function probe(needs, args = [], env = {}) {
  const file = join(DIR, `needs-${++count}.json`);
  writeFileSync(file, typeof needs === 'string' ? needs : JSON.stringify(needs));
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, file, ...args], { cwd: ROOT, env: { ...process.env, PATH: DIR + ':' + process.env.PATH, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => done({ code, out }));
  });
}

// An unattended needs file must also say what the run deletes and what it may run. These keys
// say: nothing to delete, a brief that names no command, and no settings files, so other checks
// stand alone.
const NOTHING_BLOCKS = { permissions: { tool: 'claude', settings: [] }, briefs: [join(ROOT, 'test/fixtures/preflight-blocking/brief-quiet.md')], deletes: [] };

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
  const needs = (name, command) => ({ usage: { name, command, estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 }, ...NOTHING_BLOCKS });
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
  const spaced = await probe({ usage: { name: 'w15', command: 'echo "used: 40 ;"', pattern: 'used:([^;]*);', estimateHigh: 10 }, run: { deadlineMinutes: 60, idleExitMinutes: 3 }, ...NOTHING_BLOCKS }, ['--mode', 'unattended'], awake);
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

// On macOS the one signal Node has no name for is SIGEMT. A process it kills makes macOS write a
// crash report and show a pop-up, so in these tests no process dies by it.

test('a gate that ends with the code of a signal Node has no name for still fails', async () => {
  // A shell gives 128 + 7 for a command that SIGEMT killed.
  const r = await probe({ gate: 'exit 135' });
  assert.match(line(r.out, 'gate'), /^FAIL /);
});

test('a gate whose whole group gets a signal Node has no name for still fails', async () => {
  // The command ignores the signal and ends with 0, so only the shell that leads the group can fail it.
  const gated = await probe({ gate: 'trap "" EMT; kill -EMT 0; sleep 1; exit 0' });
  assert.match(line(gated.out, 'gate'), /^FAIL .*exit 135$/);
  const usage = await probe({ usage: { name: 'w20', command: 'trap "" EMT; echo 40% used; kill -EMT 0; sleep 1', estimateHigh: 10 } });
  assert.match(line(usage.out, 'usage w20'), /exited 135$/);
});

test('the runner exits with the code of a crash signal instead of crashing too', () => {
  // A runner that killed itself with SIGSEGV would make macOS write a second crash report.
  const r = spawnSync(process.execPath, [RUNNER, '60000', 'exit 139'], { encoding: 'utf8' });
  assert.equal(r.signal, null);
  assert.equal(r.status, 139);
  assert.match(r.stderr, /killed by SIGSEGV\n$/);
});

test('the runner names the signal even when its reader falls behind', () => {
  // The command fills the pipe, and the reader starts only half a second after the command has
  // ended, so the runner's last line is still queued by then. The shell prints the runner's exit
  // code after it. The reader waits at most 10 s, in case the command never ends.
  const done = join(DIR, `command-done-${++count}`);
  const command = `head -c 262144 /dev/zero | tr "\\0" x >&2; touch '${done}'; exit 139`;
  const reader = 'tries=0; while [ ! -e "$4" ] && [ $tries -lt 100 ]; do sleep 0.1; tries=$((tries + 1)); done; sleep 0.5; cat';
  const script = `{ "$1" "$2" 60000 "$3"; echo "runner exited $?" >&2; } 2>&1 >/dev/null | { ${reader}; }`;
  const r = spawnSync('/bin/sh', ['-c', script, 'sh', process.execPath, RUNNER, command, done], { encoding: 'utf8', maxBuffer: 1024 * 1024, timeout: 30_000 });
  assert.match(r.stdout.slice(-60), /\nkilled by SIGSEGV\nrunner exited 139\n$/);
});

test('the runner ends even when nothing reads its last line', async () => {
  const runner = spawn(process.execPath, [RUNNER, '60000', 'head -c 262144 /dev/zero | tr "\\0" x >&2; exit 139'], { stdio: ['ignore', 'ignore', 'pipe'] });
  runner.stderr.pause();
  // A runner still waiting after 15 s is stopped, so the test fails instead of hanging.
  const hung = setTimeout(() => runner.kill('SIGKILL'), 15_000);
  const [code, signal] = await new Promise((settle) => runner.on('exit', (...ended) => settle(ended)));
  clearTimeout(hung);
  assert.equal(signal, null);
  assert.equal(code, 139);
});

test('a gate or usage command that a crash signal ended is named by its signal', async () => {
  const gated = await probe({ gate: 'exit 139' });
  assert.match(line(gated.out, 'gate'), /^FAIL .*fails before the task, killed by SIGSEGV$/);
  const usage = await probe({ usage: { name: 'w21', command: 'echo 40% used; exit 134', estimateHigh: 10 } });
  assert.match(line(usage.out, 'usage w21'), /command did not finish \(killed by SIGABRT\)$/);
});

test('a crash signal is named even after output that has no line end', async () => {
  const r = await probe({ gate: 'printf diagnostic >&2; exit 139' });
  assert.match(line(r.out, 'gate'), /^FAIL .*fails before the task, killed by SIGSEGV$/);
});

test('a command that prints a killed-by line itself is not reported as killed', async () => {
  const code = 128 + osConstants.signals.SIGSTOP;
  const r = await probe({ gate: `echo "killed by SIGSTOP" >&2; exit ${code}` });
  assert.match(line(r.out, 'gate'), new RegExp(`^FAIL .*fails before the task, exit ${code}: killed by SIGSTOP$`));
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

// ---------- model and steps ----------
// The table the probe checks against is the one the scope skill's picker reads.

const routing = JSON.parse(readFileSync(join(ROOT, 'skills/scope/references/routing.json'), 'utf8'));
const retryCost = routing.tiers.standard.execute.find((c) => c.tool === 'Codex' && c.fromAttempt === 3).costPerStep;
const retryCostShown = Number(retryCost.toFixed(2));
const standardCodexRetry = { tier: 'standard', role: 'execute', tool: 'Codex', attempt: 3, name: 'gpt-6.2-sol', effort: 'high' };

test('a model the role tables give the step passes, naming the table cell', async () => {
  const r = await probe({ model: { tier: 'deep', role: 'execute', tool: 'Claude Code', attempt: 1, name: 'Opus 5.6', effort: 'high' } });
  assert.match(line(r.out, 'model deep execute'), /^PASS model deep execute, attempt 1: Opus 5\.6 High \(Claude Code\)/);
  assert.equal(r.code, 0);
});

test('a model or effort other than the table gives fails, with the table answer as the fix', async () => {
  const r = await probe({ model: { ...standardCodexRetry, name: 'gpt-6.3-astra', effort: 'medium' } });
  assert.match(line(r.out, 'model standard execute'), /^FAIL .*gpt-6\.3-astra medium on Codex differs from the role tables/);
  assert.match(fixAfter(r.out, 'model standard execute'), /fix: run gpt-6\.2-sol High \(Codex, after two failed tries\): set "name": "gpt-6\.2-sol", "effort": "high"\./);
  assert.equal(r.code, 1);
  const name = await probe({ model: { ...standardCodexRetry, name: 'gpt-6.2-astra' } });
  assert.match(line(name.out, 'model standard execute'), /^FAIL .*gpt-6\.2-astra high on Codex differs from the role tables/);
  assert.equal(name.code, 1);
  const effort = await probe({ model: { tier: 'deep', role: 'execute', tool: 'Claude Code', name: 'Opus 5.6', effort: 'medium' } });
  assert.match(fixAfter(effort.out, 'model deep execute'), /fix: run Opus 5\.6 High \(Claude Code\)/);
  assert.equal(effort.code, 1);
});

test('a step the tables give its tool no model for fails, with the refusal as the fix', async () => {
  for (const attempt of [1, 2, 3]) {
    const refused = await probe({ model: { ...standardCodexRetry, tier: 'deep', attempt } });
    assert.equal(refused.code, 1);
    assert.match(refused.out, /the table gives Codex no executor/);
  }
  const r = await probe({ model: { ...standardCodexRetry, tier: 'deep', attempt: 1 } });
  assert.match(line(r.out, 'model deep execute'), /^FAIL .*the role tables give no model for this step/);
  assert.match(fixAfter(r.out, 'model deep execute'), /fix: Deep: the table gives Codex no executor; use Opus 5\.6 High \(Claude Code\)\./);
  assert.equal(r.code, 1);
});

test('steps times the table cost per step fills the window of the model tool', async () => {
  const steps = Math.ceil(50 / retryCost);
  const r = await probe({
    model: standardCodexRetry,
    steps,
    usage: [
      { name: 'Codex 5-hour window', tool: 'codex', usedPercent: 42 },
      { name: 'Claude window', tool: 'Claude Code', usedPercent: 42 },
    ],
  });
  assert.match(line(r.out, 'usage Codex 5-hour window'), new RegExp(`^FAIL .*task needs up to [\\d.]+ % \\(${steps} steps × ${retryCostShown} % per step, from the role table\\)`));
  assert.doesNotMatch(line(r.out, 'usage Codex 5-hour window'), /\d\.\d{3,}/);
  assert.match(line(r.out, 'usage Claude window'), /^PASS .*no estimate to compare/);
  assert.equal(r.code, 1);
});

test('one step that fits passes, and a larger estimateHigh wins over the table', async () => {
  const fits = await probe({ model: standardCodexRetry, steps: 1, usage: [{ name: 'Codex window', tool: 'Codex', usedPercent: 0 }] });
  assert.match(line(fits.out, 'usage Codex window'), new RegExp(`^PASS .*task needs up to ${retryCostShown} % \\(1 steps × ${retryCostShown} % per step`));
  assert.equal(fits.code, 0);
  const own = await probe({ model: standardCodexRetry, steps: 1, usage: [{ name: 'Codex window', tool: 'Codex', usedPercent: 0, estimateHigh: 95 }] });
  assert.match(line(own.out, 'usage Codex window'), /^FAIL .*task needs up to 95 %, /);
  assert.equal(own.code, 1);
});

test('a model or steps key that cannot be checked is refused with exit 2', async () => {
  const cases = [
    [{ steps: 3 }, /steps needs a model key/],
    [{ model: standardCodexRetry, steps: 3, usage: [{ name: 'w', usedPercent: 1 }] }, /steps needs a usage window with "tool": "Codex"/],
    [{ model: standardCodexRetry, steps: 0, usage: [{ name: 'w', tool: 'Codex', usedPercent: 1 }] }, /steps must be a whole number from 1/],
    [{ model: { ...standardCodexRetry, tier: 'huge' } }, /model\.tier must be deep, standard or mechanical/],
    [{ model: { ...standardCodexRetry, role: 'run' } }, /model\.role must be plan, review or execute/],
    [{ model: { ...standardCodexRetry, attempt: 1.5 } }, /model\.attempt must be a whole number from 1/],
    [{ model: { tier: 'deep', role: 'execute', tool: 'Codex' } }, /model needs name/],
  ];
  for (const [needs, message] of cases) {
    const r = await probe(needs);
    assert.match(r.out, message, JSON.stringify(needs));
    assert.equal(r.code, 2, JSON.stringify(needs));
  }
});

test('the usage sum is compared unrounded: 99.99 % passes, 100 % and 100.01 % fail', async () => {
  const at = (used, estimateHigh) => probe({ usage: [{ name: 'w', usedPercent: used, estimateHigh }] });
  assert.equal((await at(49.99, 42)).code, 0);
  assert.equal((await at(50, 42)).code, 1);
  assert.equal((await at(50.04, 41.97)).code, 1);
});

test('a model with no table effort passes only with no effort, never with a junk one', async () => {
  const haiku = { tier: 'mechanical', role: 'execute', tool: 'Claude Code', name: 'Haiku 5.5' };
  assert.equal((await probe({ model: haiku })).code, 0);
  const junk = await probe({ model: { ...haiku, effort: ' - ' } });
  assert.match(fixAfter(junk.out, 'model mechanical execute'), /set "name": "Haiku 5\.5" and no "effort"/);
  assert.equal(junk.code, 1);
  const spaced = await probe({ model: { tier: 'deep', role: 'execute', tool: 'Claude Code', name: 'Opus 5.6', effort: 'h!i!g!h' } });
  assert.equal(spaced.code, 1);
});

const fallback = { tier: 'standard', role: 'execute', tool: 'Claude Code', name: 'Opus 5.6', effort: 'medium' };

test('a fallback the tables give only once another tool runs out fails when no window of that tool is checked', async () => {
  const r = await probe({ model: fallback });
  assert.match(line(r.out, 'model standard execute'), /^FAIL .*only once Codex has run out/);
  assert.equal(r.code, 1);
  assert.match(fixAfter(r.out, 'model standard execute'), /while it has room, run gpt-6\.2-sol Medium \(Codex\)/);
});

test('a fallback fails while its tool has room, and passes once that tool is full', async () => {
  const room = await probe({ model: fallback, usage: [{ name: 'Codex window', tool: 'Codex', usedPercent: 0 }] });
  assert.match(line(room.out, 'fallback Opus 5.6'), /^FAIL .*Codex has room/);
  assert.match(fixAfter(room.out, 'fallback Opus 5.6'), /fix: run gpt-6\.2-sol Medium \(Codex\)\./);
  assert.equal(room.code, 1);
  const full = await probe({ model: fallback, usage: [{ name: 'Codex window', tool: 'Codex', usedPercent: 95 }] });
  assert.match(line(full.out, 'fallback Opus 5.6'), /^PASS .*Codex has run out/);
  assert.match(line(full.out, 'model standard execute'), /^PASS /);
  assert.equal(full.code, 0);
});

test('one full window of the tool is enough for a fallback, and a window with no reading blocks it', async () => {
  const mixed = await probe({ model: fallback, usage: [{ name: 'Codex 5-hour', tool: 'Codex', usedPercent: 95 }, { name: 'Codex weekly', tool: 'Codex', usedPercent: 10 }] });
  assert.match(line(mixed.out, 'fallback Opus 5.6'), /^PASS .*Codex has run out/);
  assert.equal(mixed.code, 0);
  const unread = await probe({ model: fallback, usage: [{ name: 'Codex weekly', tool: 'Codex', command: 'exit 3' }] });
  assert.match(line(unread.out, 'fallback Opus 5.6'), /^FAIL .*cannot tell whether Codex has run out/);
  assert.equal(unread.code, 1);
});

test('a window whose command says the limit was reached is full, whatever share it prints', async () => {
  const said = { name: 'Codex 5-hour', tool: 'Codex', command: "echo '5-hour window 10% used; limit reached: primary'", pattern: '5-hour window ([0-9.]+)% used', fullPattern: 'limit reached' };
  const run = await probe({ model: standardCodexRetry, steps: 1, usage: [said] });
  assert.match(line(run.out, 'usage Codex 5-hour'), /^FAIL .*limit reached/);
  assert.equal(run.code, 1);
  const back = await probe({ model: fallback, usage: [said] });
  assert.match(line(back.out, 'fallback Opus 5.6'), /^PASS /);
  assert.equal(back.code, 0);
});

test('the limit signal is read from the command even when --usage-used gives the share', async () => {
  const said = { name: 'Codex 5-hour', tool: 'Codex', command: "echo 'codex usage plan plus: 5-hour window 10% used; limit reached: primary'", fullPattern: '^codex usage( plan \\S+)?: .*; limit reached: \\S+$' };
  const r = await probe({ model: standardCodexRetry, steps: 1, usage: [said] }, ['--usage-used', '10']);
  assert.match(line(r.out, 'usage Codex 5-hour'), /^FAIL .*limit reached/);
  assert.equal(r.code, 1);
});

test('the usage patterns in executors.md read a Codex reading line, never an unknown one', () => {
  const text = readFileSync(join(ROOT, 'skills/scope/references/executors.md'), 'utf8');
  const found = (key) => [...text.matchAll(new RegExp(`"${key}": ("(?:[^"\\\\]|\\\\.)*")`, 'g'))].map((m) => new RegExp(JSON.parse(m[1]), 'm'));
  const reached = 'codex usage plan plus: 5-hour window 100% used, resets 2026-12-14T12:26Z; weekly window 40% used; limit reached: primary';
  const unknown = 'codex usage unknown: could not verify 5-hour window 100% used, weekly window 100% used, limit reached: primary';
  const full = found('fullPattern');
  assert.equal(full.length, 2);
  for (const re of full) {
    assert.ok(re.test(reached));
    assert.ok(!re.test(unknown));
    assert.ok(!re.test('codex usage plan plus: 5-hour window 10% used; weekly window 4% used'));
  }
  const shares = found('pattern');
  assert.deepEqual(shares.map((re) => reached.match(re)?.[1]), ['40', '100']);
  for (const re of shares) assert.equal(unknown.match(re), null);
});

test('a failed limit command keeps the share --usage-used gives, and fullPattern needs a command', async () => {
  const failing = { name: 'Codex 5-hour', tool: 'Codex', command: 'exit 3', fullPattern: 'limit reached' };
  const r = await probe({ model: standardCodexRetry, steps: 1, usage: [failing] }, ['--usage-used', '99']);
  assert.match(line(r.out, 'usage Codex 5-hour'), /^FAIL .*99 % used/);
  assert.equal(r.code, 1);
  const alone = await probe({ usage: [{ name: 'w', fullPattern: 'limit reached' }] });
  assert.match(alone.out, /usage\[0\] has fullPattern, which needs command/);
  assert.equal(alone.code, 2);
});

test('with --usage-used, output the pattern does not match is no reading, so the run cannot start unattended', async () => {
  const unknown = { name: 'Codex 5-hour', tool: 'Codex', command: "echo 'codex usage unknown: no answer'", pattern: '^codex usage(?: plan \\S+)?: .*5-hour window ([0-9.]+)% used', fullPattern: 'limit reached' };
  const r = await probe({ model: standardCodexRetry, steps: 1, usage: [unknown] }, ['--usage-used', '10', '--mode', 'unattended']);
  assert.match(line(r.out, 'usage Codex 5-hour'), /^FAIL .*unknown: no match/);
  assert.equal(r.code, 1);
});

test('with --usage-used, a captured share that is no valid reading blocks an unattended run', async () => {
  for (const shown of ['1..2', '101']) {
    const window = { name: 'Codex 5-hour', tool: 'Codex', command: `echo '5-hour window ${shown}% used'`, pattern: '5-hour window ([0-9.]+)% used', fullPattern: 'limit reached' };
    const r = await probe({ model: standardCodexRetry, steps: 1, usage: [window] }, ['--usage-used', '10', '--mode', 'unattended']);
    assert.match(line(r.out, 'usage Codex 5-hour'), /^FAIL .*unknown/, shown);
    assert.equal(r.code, 1, shown);
  }
});

test('a share from the flag with no reading behind it is no proof that the tool ran out', async () => {
  const unknown = { name: 'Codex 5-hour', tool: 'Codex', command: "echo 'codex usage unknown: no answer'", pattern: '5-hour window ([0-9.]+)% used', fullPattern: 'limit reached' };
  const r = await probe({ model: fallback, usage: [unknown] }, ['--usage-used', '95']);
  assert.match(line(r.out, 'fallback Opus 5.6'), /^FAIL .*cannot tell whether Codex has run out/);
  assert.equal(r.code, 1);
});

test('a fallback waits only while one step of the first choice still fits, whatever the step count', async () => {
  const firstChoice = routing.tiers.standard.execute.find((c) => c.tool === 'Codex').costPerStep;
  const used = Number((100 - 8 - firstChoice - 0.5).toFixed(1));
  const r = await probe({ model: fallback, steps: 20, usage: [{ name: 'Claude window', tool: 'Claude Code', usedPercent: 0 }, { name: 'Codex 5-hour', tool: 'Codex', usedPercent: used }] });
  assert.match(line(r.out, 'fallback Opus 5.6'), /^FAIL .*Codex has room/);
  assert.equal(r.code, 1);
  const own = await probe({ model: fallback, usage: [{ name: 'Codex 5-hour', tool: 'Codex', usedPercent: used, estimateHigh: 50 }] });
  assert.match(line(own.out, 'fallback Opus 5.6'), /^FAIL .*Codex has room/);
  assert.equal(own.code, 1);
});

test('a count too large to hold exactly is refused with exit 2', async () => {
  for (const needs of [{ model: { ...standardCodexRetry, attempt: 2 ** 53 } }, { model: standardCodexRetry, steps: 2 ** 53, usage: [{ name: 'w', tool: 'Codex', usedPercent: 1 }] }]) {
    assert.equal((await probe(needs)).code, 2, JSON.stringify(needs));
  }
});

test('an unknown model tool is refused with exit 2, like an unknown usage tool', async () => {
  const r = await probe({ model: { ...standardCodexRetry, tool: 'Co!dex' } });
  assert.match(r.out, /unknown tool Co!dex/);
  assert.equal(r.code, 2);
});

test('a tier or role given as a list, or a usage tool the tables do not list, is refused with exit 2', async () => {
  const cases = [
    [{ model: { ...standardCodexRetry, tier: ['deep'] } }, /model\.tier must be deep, standard or mechanical/],
    [{ model: { ...standardCodexRetry, role: ['execute'] } }, /model\.role must be plan, review or execute/],
    [{ model: standardCodexRetry, steps: 1, usage: [{ name: 'a', tool: 'Codex', usedPercent: 1 }, { name: 'b', tool: 'Codxe', usedPercent: 99 }] }, /unknown tool Codxe/],
  ];
  for (const [needs, message] of cases) {
    const r = await probe(needs);
    assert.match(r.out, message, JSON.stringify(needs));
    assert.equal(r.code, 2, JSON.stringify(needs));
  }
});

test('a weekly-only Pro reading lets a Codex step pass without a 5-hour window', async () => {
  const { model, steps, usage, run } = JSON.parse(readFileSync(join(ROOT, 'skills/preflight/references/needs-example.json'), 'utf8'));
  const env = fakePmset('pmset-pro', 0, 'AC Power');
  const check = (reading) => probe({
    model, steps, run, ...NOTHING_BLOCKS, usage: usage.map((entry) => ({ ...entry, command: `echo 'codex usage plan ${reading}'` })),
  }, [], env);
  const result = await check('prolite: weekly window 0% used, resets 2026-12-21T00:00Z');
  assert.match(line(result.out, 'usage Codex 5-hour'), /^PASS /);
  assert.match(line(result.out, 'usage Codex weekly'), /^PASS .*0 % used/);
  assert.equal(result.code, 0, result.out);
  assert.match(line((await check('pro: weekly window 99% used')).out, 'usage Codex weekly'), /^FAIL /);
  assert.match(line((await check('plus: weekly window 0% used')).out, 'usage Codex 5-hour'), /^FAIL /);
});

const claudePlan = { tier: 'deep', role: 'plan', tool: 'Claude Code', name: 'Opus 5.6', effort: 'high' };
const fablePlan = { ...claudePlan, name: 'Fable 5.2', effort: 'high' };

test('Fable needs a request by name even when Codex is full', async () => {
  const r = await probe({ model: fablePlan, usage: [{ tool: 'Codex', usedPercent: 95 }] });
  assert.equal(r.code, 1, r.out);
  assert.match(line(r.out, 'model deep plan'), /^FAIL .*Fable 5\.2 .*differs/);
  assert.doesNotMatch(r.out, /PASS fallback Fable/);
});

test('authorAsked accepts only true', async () => {
  for (const authorAsked of ['true', false, 1, null]) {
    const r = await probe({ model: { ...fablePlan, authorAsked } });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /model\.authorAsked must be true/);
  }
});

test('authorAsked names the requested planner and table choice and still requires the tool', async () => {
  const model = { ...fablePlan, authorAsked: true };
  const r = await probe({ model });
  assert.equal(r.code, 0, r.out);
  assert.match(line(r.out, 'model deep plan'), /^PASS .*Fable 5\.2 high .*author asked for it by name.*Opus 5\.6 High/);
  assert.match(r.out, /estimate is unknown/);
  const missing = await probe({ model }, [], { PATH: '/usr/bin:/bin' });
  assert.equal(missing.code, 1, missing.out);
  assert.match(missing.out, /FAIL .*claude/);
});

test('authorAsked checks the requested step estimate without borrowing the planner cost', async () => {
  const model = { ...fablePlan, authorAsked: true };
  const check = estimateHigh => probe({ model, steps: 100, usage: [{ tool: model.tool, usedPercent: 91, estimateHigh }] });
  assert.equal((await check(0.5)).code, 0);
  assert.equal((await check(1)).code, 1);
  const unknown = await check();
  assert.match(unknown.out, /WARN usage .*estimate is unknown/);
});

test('authorAsked with an unknown estimate fails once the reserve fills the window, or when unattended', async () => {
  const model = { ...fablePlan, authorAsked: true };
  const run = { unattended: true, deadlineMinutes: 60, idleExitMinutes: 3 };
  const window = (usedPercent) => [{ name: 'claude week', tool: model.tool, usedPercent }];
  assert.match(line((await probe({ model, usage: window(91.99) })).out, 'usage claude week'), /^WARN /);
  assert.match(line((await probe({ model, usage: window(92) })).out, 'usage claude week'), /^FAIL .*estimate is unknown/);
  assert.match(line((await probe({ model, usage: window(10), run })).out, 'usage claude week'), /^FAIL .*estimate is unknown/);
  assert.match(line((await probe({ model, run })).out, 'usage Claude Code'), /^FAIL .*estimate is unknown/);
});

test('authorAsked does not wait for Codex to run out', async () => {
  const r = await probe({ model: { ...fablePlan, authorAsked: true }, usage: [{ name: 'codex week', tool: 'Codex', usedPercent: 10 }] });
  assert.equal(r.code, 0, r.out);
  assert.match(line(r.out, 'usage codex week'), /^PASS /);
  assert.doesNotMatch(r.out, /fallback/);
});

test('authorAsked picks the model but not a step the tables refuse', async () => {
  const model = { tier: 'deep', role: 'execute', tool: 'Codex', name: 'gpt-6.3-astra', effort: 'high', authorAsked: true };
  const r = await probe({ model });
  assert.equal(r.code, 1, r.out);
  assert.match(line(r.out, 'model deep execute'), /^FAIL .*give no model for this step/);
  assert.doesNotMatch(r.out, /estimate is unknown/);
});

test('missing Codex lets the Standard fallback run, and a Claude plan never waits for Codex', async () => {
  const missing = await probe({ model: fallback }, [], { PATH: '/usr/bin:/bin' });
  assert.equal(missing.code, 0, missing.out);
  assert.match(line(missing.out, 'fallback Opus 5.6'), /^PASS .*Codex executable is missing/);
  const plan = await probe({ model: claudePlan, usage: [{ tool: 'Codex', usedPercent: 0 }] });
  assert.equal(plan.code, 0, plan.out);
  assert.doesNotMatch(plan.out, /fallback/);
});

test('an Astra plan fails until the author asks for Astra by name', async () => {
  for (const tier of ['deep', 'standard']) {
    const model = { tier, role: 'plan', tool: 'Codex', name: 'gpt-6.3-astra', effort: 'high' };
    const unasked = await probe({ model });
    assert.equal(unasked.code, 1, unasked.out);
    assert.match(line(unasked.out, `model ${tier} plan`), /^FAIL .*the author has not asked for it by name/);
    assert.match(fixAfter(unasked.out, `model ${tier} plan`), /run Opus 5\.6 High \(Claude Code\)/);
    const asked = await probe({ model: { ...model, authorAsked: true } });
    assert.match(line(asked.out, `model ${tier} plan`), /^PASS .*the author asked for it by name/);
  }
});

test('Mechanical validates both tools and preserves precision across many steps', async () => {
  const model = { tier: 'mechanical', role: 'execute', tool: 'Codex', name: 'gpt-6.1-terra', effort: 'low' };
  assert.equal((await probe({ model })).code, 0);
  for (const name of ['Haiku 5.5', 'Opus 5.6']) assert.equal((await probe({ model: { ...model, tool: 'Claude Code', name } })).code, 1);
  const codex = routing.tiers.mechanical.execute.find(c => c.tool === model.tool);
  const usage = [{ tool: 'Codex', usedPercent: 100 - 8 - 29.5 * codex.costPerStep }];
  assert.equal((await probe({ model, usage, steps: 30 })).code, 1);
  assert.equal((await probe({ model, usage, steps: 29 })).code, 0);
});

test('Mechanical accepts Haiku without effort and displays the rounded cost', async () => {
  const model = { tier: 'mechanical', role: 'execute', tool: 'Claude Code', name: 'Haiku 5.5' };
  const result = await probe({ model });
  assert.equal(result.code, 0, result.out);
  const haiku = routing.tiers.mechanical.execute.find(c => c.model === model.name);
  assert.ok(result.out.includes(`${haiku.costPerStep.toFixed(1)} % of a week per step`), result.out);
});

// ---------- deletes and blocking commands ----------
// An unattended run must list what it deletes and be checked for commands its permissions would
// refuse or ask about, so it never stops halfway on a prompt nobody can answer.

const BLOCKING = join(ROOT, 'test/fixtures/preflight-blocking');

/** Runs the probe on a needs file in the worked example's folder, where its relative paths point. */
function probeExample(needs, args = ['--mode', 'unattended']) {
  const file = join(BLOCKING, `.needs-${process.pid}-${++count}.json`);
  writeFileSync(file, JSON.stringify(needs));
  const r = spawnSync(process.execPath, [SCRIPT, file, ...args], { cwd: BLOCKING, encoding: 'utf8', env: { ...process.env, ...fakePmset(`pmset-blocking-${count}`, 0, 'AC Power') } });
  rmSync(file);
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

const example = (name) => JSON.parse(readFileSync(join(BLOCKING, name), 'utf8'));
const claudeRun = (permissions = {}) => ({ tool: 'claude', settings: [], ...permissions });

test('an unattended run with no deletes list fails, and so does one with no permissions or briefs', () => {
  const { deletes, ...noDeletes } = example('needs-after.json');
  const a = probeExample(noDeletes);
  assert.match(line(a.out, 'deletes:'), /^FAIL deletes: an unattended run must say what it will delete/);
  assert.match(fixAfter(a.out, 'deletes:'), /write "deletes": \[\] when the run deletes nothing/);
  assert.equal(a.code, 1);
  const { briefs, ...noBriefs } = example('needs-after.json');
  const b = probeExample(noBriefs);
  assert.match(line(b.out, 'blocking commands'), /^FAIL blocking commands: no brief in "briefs", so commands that would stop the run halfway are not checked$/);
  assert.equal(b.code, 1);
  const c = probeExample({ run: { unattended: true, deadlineMinutes: 60, idleExitMinutes: 3 } }, []);
  assert.match(line(c.out, 'deletes:'), /^FAIL deletes:/);
  assert.match(line(c.out, 'blocking commands'), /^FAIL blocking commands: no "permissions" key/);
  assert.equal(c.code, 1);
  // Attended, without the unattended flag, neither key is required.
  const d = probeExample({}, []);
  assert.doesNotMatch(d.out, /^FAIL (deletes|blocking commands)/m);
  assert.equal(d.code, 0);
});

test('the worked example: the first draft is blocked with one question per item, and the answered one is ready', () => {
  const before = probeExample(example('needs-before.json'));
  assert.match(line(before.out, 'delete ~/Documents'), /^FAIL .*not approved yet: step "When done" deletes ~\/Documents\/reports\/2025 with `uv run report prune --year 2025`, because last year's reports hold the wrong totals$/);
  assert.match(line(before.out, 'delete ~/Dev/scratch'), /^PASS .*the delete guard and the permissions let it run, so it needs no yes$/);
  assert.match(fixAfter(before.out, 'delete ~/Documents'), /ask the author: .*Allow it in the brief, or change the plan so the run does not need it\?/);
  assert.match(line(before.out, 'command git push origin HEAD'), /^FAIL .*brief-before\.md:22: it pushes to a remote; Bash\(git push:\*\) in settings\.json asks before/);
  assert.match(line(before.out, 'command git commit:'), /^FAIL .*brief-before\.md:7: Bash\(git commit:\*\) in settings\.json refuses `git commit`/);
  assert.match(line(before.out, 'command git -c core.fsmonitor=false diff'), /^FAIL .*no allow rule covers/);
  assert.match(fixAfter(before.out, 'command git -c core.fsmonitor=false diff'), /add Bash\(git -c core\.fsmonitor=false diff:\*\) to the run's allow list/);
  assert.match(before.out, /preflight: blocked\. 4 pass, 0 warn, 4 fail/);
  assert.equal(before.code, 1);
  const after = probeExample(example('needs-after.json'));
  assert.match(line(after.out, 'delete ~/Documents'), /^PASS .*approved \("yes, prune last year's reports"\), and the permissions let it run$/);
  assert.match(after.out, /preflight: ready\. 8 pass, 0 warn, 0 fail/);
  assert.equal(after.code, 0, after.out);
});

test('a shell delete gets the answer of the delete guard, with or without a yes from the author', () => {
  const check = (path, command, extra = {}) => {
    const r = probeExample({ permissions: claudeRun({ allow: ['Bash(rm:*)', 'Bash(cd:*)', 'Bash(node:*)', 'Bash(git reset:*)'] }), deletes: [{ path, why: 'it is old', step: 'end', command, ...extra }] }, []);
    return line(r.out, 'delete ');
  };
  const task = '~/Dev/scratch/shop/prices';
  for (const command of [`rm -r ${task}`, `rm ${task}/*.log`, 'rm -rf "$HOME/Dev/scratch/shop/prices/copy"', `cd ${task} && rm -rf copy`]) {
    assert.match(check(task, command), /^PASS .*needs no yes/, command);
  }
  // The whole scratch folder, another place, build output that is not there yet, or more than the listed path.
  for (const command of ['rm -r ~/Dev/scratch', 'rm -r ~/Music/old', 'rm -r "$TMPDIR/x"', 'rm -rf dist', `rm -r ${task} ~/Music/old`]) {
    assert.match(check(task, command, { approved: 'yes' }), /^FAIL .*the delete guard refuses it: /, command);
  }
  // A project's own tool, and lost edits, are not the guard's to judge, so the author's yes decides.
  assert.match(check('~/Music/old', 'node clean-music.mjs', { approved: 'yes' }), /^PASS .*approved/);
  assert.match(check('~/Music/old', 'node clean-music.mjs'), /^FAIL .*not approved yet/);
  assert.match(check('edits', `git reset --hard && rm -r ${task}`), /^FAIL .*not approved yet/);
});

test('a delete still fails when a deny rule covers its command or no allow rule does', () => {
  const task = '~/Dev/scratch/shop/prices';
  const check = (entry, permissions) => probeExample({ permissions: claudeRun(permissions), deletes: [{ why: 'it is old', step: 'end', ...entry }] }, []);
  // One the author approved, by the project's own tool, and one the delete guard lets run.
  for (const [entry, before] of [
    [{ path: 'reports', command: 'node prune.mjs reports', approved: 'yes' }, 'approved, but '],
    [{ path: task, command: `rm -r ${task}` }, ''],
  ]) {
    const { path, command } = entry;
    const rule = `Bash(${command})`;
    const wide = `Bash(${command.split(' ')[0]}:*)`;
    const denied = check(entry, { allow: [rule], deny: [wide] });
    assert.ok(line(denied.out, `delete ${path}`).startsWith(`FAIL delete ${path}: ${before}${wide} in the deny list refuses \`${command}\``), denied.out);
    assert.match(fixAfter(denied.out, `delete ${path}`), /deny rules beat allow rules/);
    const allowed = check(entry, { allow: [rule] });
    assert.match(line(allowed.out, `delete ${path}`), /^PASS /);
    assert.equal(allowed.code, 0);
    // A prefix rule never stands in for a narrower one: reports-other is not reports.
    const other = check({ ...entry, command: `${command}-other` }, { allow: [rule] });
    assert.ok(line(other.out, `delete ${path}`).startsWith(`FAIL delete ${path}: ${before}no allow rule covers \`${command}-other\``), other.out);
    assert.ok(fixAfter(other.out, `delete ${path}`).includes(`add Bash(${command}-other) to`), other.out);
  }
});

test('a brief that deletes with a command the deletes list lacks fails, wherever the command hides', () => {
  const brief = join(DIR, 'brief-hidden-deletes.md');
  writeFileSync(brief, [
    '# Run', '',
    'Clean up with `find "$TMPDIR/out" -name "*.tmp" -delete` at the end.', '',
    '```sh', 'ls out | xargs rm', 'git -C repo branch -D old-work', '```', '',
    '```json', '{ "note": "rm -rf / is not a command in JSON" }', '```', '',
  ].join('\n'));
  const r = probeExample({ permissions: claudeRun({ allow: ['Bash(find:*)', 'Bash(ls:*)', 'Bash(xargs:*)', 'Bash(git -C repo branch:*)'] }), briefs: [brief], deletes: [] }, []);
  assert.match(line(r.out, 'command find'), /^FAIL .*brief-hidden-deletes\.md:3 names a delete \(find -delete deletes files\)/);
  assert.match(line(r.out, 'command ls out | xargs rm'), /^FAIL .*:6 names a delete \(xargs deletes files\)/);
  assert.match(line(r.out, 'command git -C repo branch -D'), /^FAIL .*:7 names a delete \(git branch deletes a branch\)/);
  assert.doesNotMatch(r.out, /rm -rf \//);
  assert.equal(r.code, 1);
});

test('a heredoc body is no command, and the line that closes it starts a new one', () => {
  const brief = join(DIR, 'brief-heredoc.md');
  writeFileSync(brief, ['```bash', 'git commit -m "$(cat <<\'EOF\'', 'rm -rf everything', 'EOF', ')" &&', 'git push -u origin HEAD', '```', ''].join('\n'));
  const r = probeExample({ permissions: claudeRun(), briefs: [brief], commands: [{ command: 'git commit -m "$(cat <<\'EOF\'', forbidden: true }] }, []);
  assert.doesNotMatch(r.out, /rm -rf everything/);
  assert.doesNotMatch(r.out, /command \)"/);
  assert.match(line(r.out, 'command git push -u origin HEAD'), /^FAIL .*:6: it pushes to a remote; no allow rule covers/);
});

test('a command that reaches past the project needs the author\'s words even when the permissions allow it', () => {
  const push = { command: 'git push origin HEAD', why: 'to open the preview', step: 'last' };
  const permissions = claudeRun({ allow: ['Bash(git push:*)'] });
  const asked = probeExample({ permissions, commands: [push] }, []);
  assert.match(line(asked.out, 'command git push origin HEAD'), /^FAIL .*not approved yet: step "last" runs `git push origin HEAD`, because to open the preview; it pushes to a remote$/);
  const yes = probeExample({ permissions, commands: [{ ...push, approved: 'yes, push it' }] }, []);
  assert.match(line(yes.out, 'command git push origin HEAD'), /^PASS .*approved, it pushes to a remote, and the permissions let it run$/);
  assert.equal(yes.code, 0);
});

test('a forbidden command passes when the permissions refuse it and warns when they let it run', () => {
  const refused = probeExample({ permissions: claudeRun({ deny: ['Bash(git commit:*)'] }), commands: [{ command: 'git commit', forbidden: true }] }, []);
  assert.match(line(refused.out, 'command git commit'), /^PASS .*forbidden, and the permissions refuse it$/);
  const open = probeExample({ permissions: claudeRun({ allow: ['Bash(git:*)'] }), commands: [{ command: 'git commit', forbidden: true }] }, []);
  assert.match(line(open.out, 'command git commit'), /^WARN .*the brief forbids it, but the run's permissions let it run$/);
});

test('settings files add their rules, and a named one that is missing fails', () => {
  const settings = join(DIR, 'settings-ask.json');
  writeFileSync(settings, JSON.stringify({ permissions: { ask: ['Bash(node prune.mjs:*)'] } }));
  const entry = { path: 'tmp', why: 'scratch', step: 'end', command: 'node prune.mjs tmp', approved: 'yes' };
  const r = probeExample({ permissions: claudeRun({ settings: [settings], allow: ['Bash(node prune.mjs tmp)'] }), deletes: [entry] }, []);
  assert.match(line(r.out, 'delete tmp'), /^FAIL .*approved, but Bash\(node prune\.mjs:\*\) in .*settings-ask\.json asks before `node prune\.mjs tmp`/);
  assert.match(fixAfter(r.out, 'delete tmp'), /ask rules beat allow rules/);
  const missing = probeExample({ permissions: claudeRun({ settings: ['no-such-settings.json'] }) }, []);
  assert.match(line(missing.out, 'permissions:'), /^FAIL permissions: settings file no-such-settings\.json not found$/);
});

test('a Codex run cannot write .git or delete outside its writable folders', () => {
  const codex = { tool: 'codex', writable: [DIR] };
  const r = probeExample({ permissions: codex, commands: [{ command: 'git -c core.fsmonitor=false commit -m x', why: 'save', step: 'end', approved: 'yes' }] }, []);
  assert.match(line(r.out, 'command git'), /^FAIL .*Codex's workspace-write sandbox keeps \.git read-only/);
  const inside = { path: `${DIR}/scratch/*`, why: 'scratch', step: 'end', command: `rm ${DIR}/scratch/a`, approved: 'yes' };
  assert.match(line(probeExample({ permissions: codex, deletes: [inside] }, []).out, 'delete '), /^PASS /);
  const outside = { ...inside, path: '/Volumes/elsewhere/*', command: 'rm /Volumes/elsewhere/a' };
  assert.match(line(probeExample({ permissions: codex, deletes: [outside] }, []).out, 'delete '), /^FAIL .*outside the folders Codex's sandbox can write/);
});

test('a needs file with deletes or commands but no permissions, or a command without why and step, is refused', async () => {
  for (const [needs, message] of [
    [{ deletes: [] }, /deletes needs a permissions key/],
    [{ briefs: ['x.md'] }, /briefs needs a permissions key/],
    [{ permissions: { tool: 'claude' }, commands: [{ command: 'make' }] }, /commands\[0\] needs why and step, or "forbidden": true/],
    [{ permissions: { tool: 'claude' }, deletes: [{ path: 'a', why: 'b', step: 'c' }] }, /deletes\[0\] needs command/],
    [{ permissions: { tool: 'codex', allow: [] } }, /allow, deny and settings are for claude/],
    [{ permissions: { tool: 'other' } }, /permissions\.tool must be claude or codex/],
    [{ permissions: { tool: 'claude' }, commands: [{ command: 'x', forbidden: true, approved: 'yes' }] }, /cannot have forbidden with approved/],
  ]) {
    const r = await probe(needs);
    assert.match(r.out, message, JSON.stringify(needs));
    assert.equal(r.code, 2, JSON.stringify(needs));
  }
});

/** Writes a brief, runs the probe with these permissions on it, and returns the output. */
function scanBrief(name, lines, permissions = claudeRun(), extra = {}) {
  const brief = join(DIR, `${name}.md`);
  writeFileSync(brief, `${lines.join('\n')}\n`);
  return probeExample({ permissions, briefs: [brief], deletes: [], ...extra }, []);
}

test('the scanner finds commands past comments, here-strings, quoted << and in scripts given to a shell', () => {
  const r = scanBrief('brief-scanner', [
    '# Run', '', '## When done', '',
    '```bash', 'uv run pytest', '# clean up', 'rm -rf build-a', 'cat <<< hello', 'rm -rf build-b',
    'echo $((1<<2))', 'rm -rf build-c', 'echo "write <<EOF to start"', 'rm -rf build-d',
    'bash <<\'SCRIPT\'', 'rm -rf build-e', 'SCRIPT', "sh -c 'rm -rf build-f'", '```', '',
    '```shell-session', '$ rm -rf build-g', '```', '',
    '```bash', 'cat <<NEVER_ENDS', 'rm -rf build-h', '```', '',
    'Then run `./scripts/clean.sh --all`.',
  ], claudeRun({ allow: ['Bash(uv run:*)', 'Bash(cat:*)', 'Bash(echo:*)', 'Bash(bash:*)', 'Bash(sh:*)'] }));
  for (const name of ['a', 'b', 'c', 'd', 'e', 'g', 'h']) assert.match(line(r.out, `command rm -rf build-${name}`), /^FAIL .*names a delete \(rm deletes files\)/, name);
  assert.match(line(r.out, "command sh -c 'rm -rf build-f'"), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command ./scripts/clean.sh --all'), /^FAIL .*no allow rule covers/);
  // A section ends at the next heading, not at a # comment in a code block.
  const section = probeExample({ permissions: claudeRun({ allow: ['Bash(uv run:*)'] }), briefs: [{ path: join(DIR, 'brief-scanner.md'), section: 'When done' }], deletes: [] }, []);
  assert.match(line(section.out, 'command rm -rf build-a'), /^FAIL /);
});

test('a delete is found behind variable settings, wrappers, paths, groups and command substitution', () => {
  const r = scanBrief('brief-wrapped', ['```bash', 'LC_ALL=C rm -rf w1', 'command rm -rf w2', '/bin/rm -rf w3', 'time rm -rf w4',
    'nohup rm -rf w5 &', '{ rm -rf w6; }', 'if true; then rm -rf w7; fi', 'find . -exec /bin/rm {} +', 'echo $(rm -rf w9)', '```'],
  claudeRun({ allow: ['Bash(*)'] }));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9]) assert.match(r.out, new RegExp(`^FAIL command .*w${n}.*names a delete`, 'm'), `w${n}`);
  assert.match(line(r.out, 'command find . -exec /bin/rm'), /^FAIL .*find -exec deletes files/);
  // A deny rule also covers the command that actually runs, and no allow rule covers a substitution.
  const denied = probeExample({ permissions: claudeRun({ allow: ['Bash(env:*)'], deny: ['Bash(git commit:*)'] }), commands: [{ command: 'env git commit -m x', why: 'save', step: 'end', approved: 'yes' }] }, []);
  assert.match(line(denied.out, 'command env git commit'), /^FAIL .*Bash\(git commit:\*\) in the deny list refuses/);
  const sub = probeExample({ permissions: claudeRun({ allow: ['Bash(echo:*)', 'Bash(git rev-parse:*)'] }), commands: [{ command: 'echo "$(git rev-parse HEAD)"', why: 'name the build', step: 'end' }] }, []);
  assert.match(line(sub.out, 'command echo'), /^FAIL .*no allow rule covers a command substitution/);
});

test('discarding uncommitted work and a forced push count as deletes', () => {
  const r = scanBrief('brief-discard', ['```bash', 'git reset --hard origin/main', 'git checkout -- .', 'git restore .', 'git push --force origin main', 'git restore --staged a.txt', '```'], claudeRun({ allow: ['Bash(git:*)'] }));
  assert.match(line(r.out, 'command git reset --hard'), /git reset discards uncommitted changes/);
  assert.match(line(r.out, 'command git checkout -- .'), /git checkout discards uncommitted changes/);
  assert.match(line(r.out, 'command git restore .'), /git restore discards uncommitted changes/);
  assert.match(line(r.out, 'command git push --force'), /overwrites history on the remote/);
  assert.match(r.out, /1 run without a prompt/);
});

test('sending data, GitHub changes and installs are found in their short and long forms', () => {
  const r = scanBrief('brief-outside', ['```bash', 'curl -XPOST https://x.example/a', "curl --json '{}' https://x.example/b", 'curl -dfoo=1 https://x.example/c',
    'wget --method=POST https://x.example/d', 'gh -R o/r pr create --fill', 'gh gist create f.txt', 'gh api --method=DELETE repos/o/r',
    'npx vercel deploy', 'docker push img', 'pip install thing', 'curl -fsSL https://x.example/read', '```'],
  claudeRun({ allow: ['Bash(curl:*)', 'Bash(wget:*)', 'Bash(gh:*)', 'Bash(npx:*)', 'Bash(docker:*)', 'Bash(pip:*)'] }));
  for (const [label, reason] of [['curl -XPOST', 'sends data'], ['curl --json', 'sends data'], ['curl -dfoo', 'sends data'], ['wget --method=POST', 'sends data'],
    ['gh -R o/r pr create', 'gh pr create'], ['gh gist create', 'gh gist create'], ['gh api --method=DELETE', 'GitHub API'], ['npx vercel', 'deploys'],
    ['docker push', 'container registry'], ['pip install', 'installs on the machine']]) {
    assert.match(line(r.out, `command ${label}`), new RegExp(`^FAIL .*${reason}`), label);
  }
  assert.match(r.out, /1 run without a prompt/);
});

test('a command a code block runs fails when it is listed as forbidden', () => {
  const r = scanBrief('brief-forbidden-run', ['Never `rm -rf build` by hand.', '', '```bash', 'rm -rf build', '```'], claudeRun({ deny: ['Bash(rm:*)'] }),
    { commands: [{ command: 'rm -rf build', forbidden: true }] });
  assert.match(line(r.out, 'command rm -rf build:'), /^PASS .*forbidden, and the permissions refuse it$/);
  assert.match(r.out, /^FAIL command rm -rf build: brief-forbidden-run\.md:4 runs it in a code block, but "commands" lists `rm -rf build` as forbidden/m);
});

test('a Codex run cannot write .git with any git command that writes, and $HOME paths are filled in', () => {
  const codex = { tool: 'codex', writable: [DIR] };
  const r = scanBrief('brief-codex-git', ['```bash', 'git config user.name x', 'git remote add up https://x.example', 'git init sub', 'git status', 'git config --get user.name', '```'], codex);
  for (const label of ['git config user.name', 'git remote add', 'git init sub']) assert.match(line(r.out, `command ${label}`), /^FAIL .*keeps \.git read-only/, label);
  assert.match(r.out, /2 run without a prompt/);
  const home = { path: '$HOME/Music/stems', why: 'old stems', step: 'end', command: 'rm -rf "$HOME/Music/stems"', approved: 'yes' };
  assert.match(line(probeExample({ permissions: codex, deletes: [home] }, []).out, 'delete '), /^FAIL .*outside the folders Codex's sandbox can write/);
  const unknown = { ...home, path: '$STEMS/old', command: 'rm -rf "$STEMS/old"' };
  assert.match(line(probeExample({ permissions: codex, deletes: [unknown] }, []).out, 'delete '), /^FAIL .*cannot tell where \$STEMS\/old points/);
});

test('an unattended run with an empty briefs list fails', () => {
  const r = probeExample({ ...example('needs-after.json'), briefs: [] });
  assert.match(line(r.out, 'blocking commands'), /^FAIL blocking commands: no brief in "briefs"/);
  assert.equal(r.code, 1);
});

test('fences in list items and quotes, terminal output, nested fences and double-backtick spans are read as markdown reads them', () => {
  const r = scanBrief('brief-markdown', [
    '1. ```bash', '   rm -rf "$TMPDIR/list"', '   ```', '',
    '> ```bash', '> rm -rf quoted', '> ```', '',
    '```console', '$ uv run pytest', '===== 3 passed =====', '% rm -rf prompt', '```', '',
    '````bash', '```', 'uv run pytest', '````', '',
    'Run ``rm -rf `pwd`/span`` and then `./deploy.sh`.',
  ], claudeRun({ allow: ['Bash(uv run:*)'] }));
  assert.match(line(r.out, 'command rm -rf "$TMPDIR/list"'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command rm -rf quoted'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command rm -rf prompt'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command rm -rf `pwd`/span'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command ./deploy.sh'), /^FAIL .*no allow rule covers `\.\/deploy\.sh`/);
  assert.doesNotMatch(r.out, /command (=====|```)/);
});

test('wrapper options, $\'...\' quotes, function and case bodies, and nested -exec scripts hide no delete', () => {
  const r = scanBrief('brief-wrappers-2', ['```bash', 'caffeinate -i rm -rf c1', 'time -p rm -rf c2', 'command -p rm -rf c3', 'nice -n 10 rm -rf c4', '\\rm -rf c5',
    "echo $'it\\'s' ; rm -rf c6", 'case "$m" in clean) rm -rf c7;; esac', 'f() { rm -rf c8; }; f', "find . -exec sh -c 'rm \"$1\"' _ {} \;", 'mv build ~/.Trash/',
    'git checkout HEAD src/a.py', 'git checkout main', 'git update-ref -d refs/heads/old', 'git gc --prune=now', '```'], claudeRun({ allow: ['Bash(*)'] }));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) assert.match(r.out, new RegExp(`^FAIL command .*c${n}\\b.*names a delete`, 'm'), `c${n}`);
  for (const label of ['find . -exec sh -c', 'mv build ~/.Trash/', 'git checkout HEAD src/a.py', 'git update-ref -d', 'git gc --prune=now']) assert.match(line(r.out, `command ${label}`), /^FAIL .*names a delete/, label);
  assert.match(r.out, /1 run without a prompt/);
  assert.match(line(r.out, 'permissions Bash(*)'), /^WARN .*lets the run start any command through/);
});

test('curl -sX, publish with options and crontab need the author\'s yes', () => {
  const r = scanBrief('brief-outside-2', ['```bash', 'curl -sX POST https://x.example/hook', 'curl -sSX DELETE https://x.example/x', 'uv publish', 'pnpm -r publish', 'npm --workspace web publish', 'crontab job.cron', 'crontab -l', '```'],
    claudeRun({ allow: ['Bash(curl:*)', 'Bash(uv:*)', 'Bash(pnpm:*)', 'Bash(npm:*)', 'Bash(crontab:*)'] }));
  for (const [label, reason] of [['curl -sX POST', 'sends data'], ['curl -sSX DELETE', 'sends data'], ['uv publish', 'publishes'], ['pnpm -r publish', 'publishes'], ['npm --workspace web publish', 'publishes'], ['crontab job.cron', 'system setting']]) {
    assert.match(line(r.out, `command ${label}`), new RegExp(`^FAIL .*${reason}`), label);
  }
  assert.match(r.out, /1 run without a prompt/);
});

test('a script given on standard input is read when a shell runs it, and fails when another program does', () => {
  const r = scanBrief('brief-stdin', ['```bash', "docker exec -i web bash <<'EOF'", 'rm -rf /srv/cache', 'EOF', "cat > clean.sh <<'EOF'", 'rm -rf built', 'EOF', "uv run python - <<'PY'", 'import shutil; shutil.rmtree("x")', 'PY', '```'], claudeRun());
  assert.match(line(r.out, 'command rm -rf /srv/cache'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command rm -rf built'), /^FAIL .*names a delete/);
  assert.match(line(r.out, 'command uv run python -'), /^FAIL .*gives a program a script on standard input, which the probe cannot read/);
  assert.doesNotMatch(r.out, /shutil/);
});

test('a shell script named under briefs is read whole, and cd inside the working folder needs no rule', () => {
  const script = join(DIR, 'run-step.sh');
  writeFileSync(script, '#!/bin/sh\ncd packages/app && uv run pytest\nrm -rf "$TMPDIR/out"\n');
  const r = probeExample({ permissions: claudeRun({ allow: ['Bash(uv run:*)'] }), briefs: [script], deletes: [] }, []);
  assert.match(line(r.out, 'command rm -rf "$TMPDIR/out"'), /^FAIL .*run-step\.sh:3 names a delete/);
  assert.match(r.out, /2 commands named, 1 run without a prompt/);
  const up = scanBrief('brief-cd', ['```bash', 'cd ../other && uv run pytest', '```'], claudeRun({ allow: ['Bash(uv run:*)'] }));
  assert.match(line(up.out, 'command cd ../other'), /^FAIL .*no allow rule covers `cd \.\.\/other`/);
});

test('a permission rule with many stars is matched in linear time', () => {
  const started = Date.now();
  const r = scanBrief('brief-stars', ['```bash', `uv run ${'a'.repeat(60)}`, '```'], claudeRun({ allow: [`Bash(u${'*a'.repeat(14)}*b)`] }));
  assert.ok(Date.now() - started < 5000, `took ${Date.now() - started} ms`);
  assert.match(r.out, /^FAIL command uv run a+: .*no allow rule covers/m);
});

test('ordinary briefs stay quiet: file paths in prose, new branches, lookups, and push as a plain word', () => {
  const r = scanBrief('brief-ordinary', [
    'Edit `./src/report.py` and read `../plans/080.md`.', '',
    '```bash', 'git checkout -b fix/report-totals', 'command -v trash >/dev/null', 'uv run rbx push rekordbox --dry-run', 'uv run pytest -k push', '```',
  ], claudeRun({ allow: ['Bash(git checkout -b:*)', 'Bash(command -v:*)', 'Bash(uv run:*)'] }));
  assert.doesNotMatch(r.out, /^(FAIL|WARN) /m, r.out);
  assert.match(r.out, /4 commands named, 4 run without a prompt/);
});

test('git checkout of a path that exists here discards changes, and of a branch name does not', () => {
  const folder = join(DIR, 'checkout-here');
  mkdirSync(join(folder, 'src'), { recursive: true });
  const brief = join(folder, 'brief.md');
  writeFileSync(brief, ['```bash', 'git checkout src', 'git checkout v1.2.0', '```', ''].join('\n'));
  const needs = join(folder, 'needs.json');
  writeFileSync(needs, JSON.stringify({ permissions: claudeRun({ allow: ['Bash(git checkout:*)'] }), briefs: ['brief.md'], deletes: [] }));
  const r = spawnSync(process.execPath, [SCRIPT, needs], { cwd: folder, encoding: 'utf8' });
  assert.match(line(r.stdout, 'command git checkout src'), /^FAIL .*git checkout discards uncommitted changes/);
  assert.doesNotMatch(r.stdout, /command git checkout v1\.2\.0/);
});

test('a terminal block with no prompts is read line by line, and one with prompts only after them', () => {
  const r = scanBrief('brief-console', ['```console', 'uv run pytest', 'rm -rf "$TMPDIR/fix/pytest"', '```', '', '```console', '$ uv run pytest', 'rm -rf shown-output', '```'], claudeRun({ allow: ['Bash(uv run:*)'] }));
  assert.match(line(r.out, 'command rm -rf "$TMPDIR/fix/pytest"'), /^FAIL .*names a delete/);
  assert.doesNotMatch(r.out, /shown-output/);
});

test('a script\'s lines need no allow rule of their own, but its deletes still count', () => {
  const script = join(DIR, 'step-plain.sh');
  writeFileSync(script, ['#!/bin/bash', 'set -euo pipefail', 'out="$TMPDIR/x"', 'mkdir -p "$out"', 'if [ -f x ]; then', '  echo done', 'fi', 'rm -rf "$out/old"', ''].join('\n'));
  const r = probeExample({ permissions: claudeRun({ allow: [`Bash(${script})`] }), briefs: [script], deletes: [] }, []);
  assert.match(line(r.out, 'command rm -rf "$out/old"'), /^FAIL .*names a delete/);
  assert.equal(r.out.split('\n').filter((l) => l.startsWith('FAIL')).length, 1, r.out);
});

test('a program given a script on standard input fails until the author approves that exact command, options or not', () => {
  const lines = ['```bash', "node --input-type=module <<'EOF'", "rmSync('dist', { recursive: true })", 'EOF', "python3 -u - <<'PY'", 'import shutil', 'PY', '```'];
  const r = scanBrief('brief-programs', lines, claudeRun({ allow: ['Bash(node:*)', 'Bash(python3:*)'] }));
  assert.match(line(r.out, 'command node --input-type=module'), /^FAIL .*gives a program a script on standard input/);
  assert.match(line(r.out, 'command python3 -u -'), /^FAIL .*gives a program a script on standard input/);
  const approved = scanBrief('brief-programs-ok', lines, claudeRun({ allow: ['Bash(node:*)', 'Bash(python3:*)'] }), {
    commands: [
      { command: "node --input-type=module <<'EOF'", why: 'build step', step: 'Build', approved: 'yes, I read it' },
      { command: "python3 -u - <<'PY'", why: 'report', step: 'Report', approved: 'yes, I read it' },
    ],
  });
  assert.doesNotMatch(approved.out, /^FAIL /m, approved.out);
});

test('a backtick inside single quotes is no command substitution, and npx rimraf deletes', () => {
  const r = scanBrief('brief-quotes', ['```bash', "git commit -m 'Fix the `rm` call'", 'npx rimraf dist', '```'], claudeRun({ allow: ['Bash(git commit:*)', 'Bash(npx:*)'] }));
  assert.doesNotMatch(r.out, /command git commit/);
  assert.match(line(r.out, 'command npx rimraf dist'), /^FAIL .*rimraf deletes files/);
});

/** Runs the probe on a brief in a folder of its own, with the files `files` names made in it. */
function probeInFolder(name, lines, permissions, files = []) {
  const folder = join(DIR, name);
  for (const f of files) {
    mkdirSync(join(folder, dirname(f)), { recursive: true });
    writeFileSync(join(folder, f), '');
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'brief.md'), `${lines.join('\n')}\n`);
  writeFileSync(join(folder, 'needs.json'), JSON.stringify({ permissions, briefs: ['brief.md'], deletes: [] }));
  const r = spawnSync(process.execPath, [SCRIPT, 'needs.json'], { cwd: folder, encoding: 'utf8' });
  return `${r.stdout}${r.stderr}`;
}

test('a Codex run fails on a git write inside a script given to a shell', () => {
  const out = probeInFolder('codex-script-git', ['```bash', "bash <<'EOF'", 'git commit -am save', 'EOF', '```'], { tool: 'codex' });
  assert.match(line(out, 'command git commit -am save'), /^FAIL .*keeps \.git read-only/);
});

test('git checkout of a glob, of a path after cd or -C, with -f, or with -B discards work', () => {
  // The cd stays in force for the lines after it, as in a script, so it comes last.
  const lines = ['```bash', 'git checkout src/*.ts', 'git -C pkg checkout lib/a.ts', 'git checkout -f -b fresh', 'git checkout -B main origin/main', 'git checkout -b feature origin/main', 'cd pkg && git checkout lib/a.ts', '```'];
  const out = probeInFolder('checkout-forms', lines, claudeRun({ allow: ['Bash(git checkout:*)', 'Bash(git -C pkg checkout:*)'] }), ['pkg/lib/a.ts', 'src/b.ts']);
  for (const label of ['git checkout src/*.ts', 'cd pkg && git checkout lib/a.ts', 'git -C pkg checkout lib/a.ts', 'git checkout -f -b fresh']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*git checkout discards uncommitted changes/, label);
  }
  assert.match(line(out, 'command git checkout -B main'), /^FAIL .*resets a branch/);
  assert.doesNotMatch(out, /command git checkout -b feature/);
});

test('publishing through a workspace, exec or changeset needs the author\'s yes', () => {
  const lines = ['```bash', 'pnpm changeset publish', 'yarn workspace pkg npm publish', 'pnpm --filter web exec npm publish', 'npm view pkg --tag publish', '```'];
  const out = probeInFolder('publish-forms', lines, claudeRun({ allow: ['Bash(pnpm:*)', 'Bash(yarn:*)', 'Bash(npm view:*)'] }));
  for (const label of ['pnpm changeset publish', 'yarn workspace pkg npm publish', 'pnpm --filter web exec npm publish']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*publishes a package/, label);
  }
  assert.doesNotMatch(out, /command npm view/);
});

test('an apostrophe inside double quotes does not hide $( ), and cd into $( ) needs a rule', () => {
  const lines = ['```bash', 'echo "it\'s built on $(date)" \'done\'', 'cd "$(mktemp -d)"', '```'];
  const out = probeInFolder('substitution-quotes', lines, claudeRun({ allow: ['Bash(echo:*)', 'Bash(date:*)', 'Bash(mktemp:*)'] }));
  assert.match(line(out, 'command echo "it'), /^FAIL .*command substitution/);
  assert.match(line(out, 'command cd "$(mktemp -d)"'), /^FAIL .*command substitution/);
});

test('a heredoc given to a named script file is data, and a run sentence makes a lone script path a command', () => {
  const lines = ['```bash', "node scripts/fill.mjs <<'EOF'", '{"rows": 3}', 'EOF', '```', '', 'When done, run `./scripts/clean.py`.', '', 'The config lives in `./scripts/settings.py`.'];
  const out = probeInFolder('script-file-heredoc', lines, claudeRun({ allow: ['Bash(node scripts/fill.mjs:*)'] }));
  assert.doesNotMatch(out, /standard input/);
  assert.match(line(out, 'command ./scripts/clean.py'), /^FAIL .*no allow rule covers/);
  assert.doesNotMatch(out, /settings\.py/);
});

test('a terminal block of output alone names no command', () => {
  const out = probeInFolder('console-output', ['The tests end like this:', '', '```console', '===== 12 passed in 0.4s =====', '```'], claudeRun());
  assert.match(out, /preflight: ready/, out);
});

test('a program reading its script from a heredoc fails even after options with values', () => {
  const lines = ['```bash', "python3 -W ignore - <<'EOF'", 'import shutil', 'EOF', "node --input-type module <<'EOF'", 'x()', 'EOF', "node -r ./setup.cjs <<'EOF'", 'y()', 'EOF', '```'];
  const out = probeInFolder('program-heredoc-values', lines, claudeRun({ allow: ['Bash(node:*)', 'Bash(python3:*)'] }));
  for (const label of ['python3 -W ignore -', 'node --input-type module', 'node -r ./setup.cjs']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*script on standard input/, label);
  }
});

test('a terminal block with no prompt reads lines that start with shell syntax', () => {
  const out = probeInFolder('console-syntax', ['```console', '[ -d build ] && rm -r build', 'if true; then git push; fi', '(rm -rf dist)', '```'], claudeRun());
  assert.match(line(out, 'command [ -d build ]'), /^FAIL .*names a delete/);
  assert.match(line(out, 'command if true'), /^FAIL .*pushes to a remote/);
  assert.match(line(out, 'command (rm -rf dist)'), /^FAIL .*names a delete/);
});

test('git checkout after a cd line, with bundled -f, or in an unknown or chained -C folder discards work', () => {
  const lines = ['```bash', 'cd pkg', 'git checkout lib/a.ts', '```', '', '```bash', 'git checkout -fb fresh', 'git -C "$REPO" checkout main', 'git -C pkg -C lib checkout a.ts', 'pushd pkg && git checkout lib/a.ts', '```'];
  const out = probeInFolder('checkout-folders', lines, claudeRun({ allow: ['Bash(git:*)', 'Bash(pushd:*)'] }), ['pkg/lib/a.ts']);
  for (const label of ['git checkout lib/a.ts', 'git checkout -fb fresh', 'git -C "$REPO" checkout main', 'git -C pkg -C lib checkout a.ts', 'pushd pkg && git checkout lib/a.ts']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*git checkout discards uncommitted changes/, label);
  }
});

test('publish is read as a subcommand: test names stay quiet, and runners and scoped packages are followed', () => {
  const lines = ['```bash', 'pnpm --filter web test publish', 'npm test -- publish', 'pnpm --filter web exec vitest --testNamePattern publish', 'pnpm add publish',
    'pnpm exec -- changeset publish', 'npx @changesets/cli publish', 'bun publish', 'python -m twine upload dist/x.whl', '```'];
  const out = probeInFolder('publish-subcommand', lines, claudeRun({ allow: ['Bash(pnpm:*)', 'Bash(npm:*)', 'Bash(npx:*)', 'Bash(bun:*)', 'Bash(python:*)'] }));
  for (const label of ['pnpm --filter web test publish', 'npm test -- publish', 'pnpm --filter web exec vitest', 'pnpm add publish']) assert.doesNotMatch(out, new RegExp(`command ${label.replace(/[-]/g, '\\-')}`), label);
  for (const label of ['pnpm exec -- changeset publish', 'npx @changesets/cli publish', 'bun publish', 'python -m twine upload']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*publishes a package/, label);
  }
});

test('a $\'...\' quote does not hide a substitution after it', () => {
  const out = probeInFolder('dollar-quote', ['```bash', "echo $'it\\'s' $(date)", '```'], claudeRun({ allow: ['Bash(echo:*)', 'Bash(date:*)'] }));
  assert.match(line(out, 'command echo $'), /^FAIL .*command substitution/);
});

test('a lone program file is a command only when a run verb stands just before it', () => {
  const lines = ['Run the tests, then read `./src/report.py`.', '', 'Rerun `./scripts/rerun.py`.', '', 'Run `scripts/clean2.py`.'];
  const out = probeInFolder('run-verb', lines, claudeRun());
  assert.doesNotMatch(out, /report\.py/);
  assert.match(line(out, 'command ./scripts/rerun.py'), /^FAIL /);
  assert.match(line(out, 'command scripts/clean2.py'), /^FAIL /);
});

test('a large brief with many code spans is read in linear time', () => {
  const lines = Array.from({ length: 40000 }, (_, i) => `Line ${i} mentions \`foo${i}\` and more text here so it is long.`);
  const started = Date.now();
  const out = probeInFolder('many-spans', lines, claudeRun());
  assert.match(out, /preflight: ready/);
  assert.ok(Date.now() - started < 3000, `took ${Date.now() - started} ms`);
});

test('publish is found after options with values, through run scripts, nx, uv, versions and package flags', () => {
  const lines = ['```bash', 'pnpm --reporter silent publish', 'pnpm nx release publish', 'npm run publish', 'npx lerna@8 publish', 'npx -p @changesets/cli changeset publish',
    'uv run twine upload dist/x.whl', 'uvx twine upload dist/x.whl', 'python -m twine --verbose upload dist/x.whl', 'pnpm --filter web test publish', 'npm view publish', '```'];
  const out = probeInFolder('publish-more', lines, claudeRun({ allow: ['Bash(pnpm:*)', 'Bash(npm:*)', 'Bash(npx:*)', 'Bash(uv:*)', 'Bash(uvx:*)', 'Bash(python:*)'] }));
  for (const label of ['pnpm --reporter silent publish', 'pnpm nx release publish', 'npm run publish', 'npx lerna@8 publish', 'npx -p @changesets/cli changeset publish', 'uv run twine upload', 'uvx twine upload', 'python -m twine --verbose upload']) {
    assert.match(line(out, `command ${label}`), /^FAIL .*publishes a package/, label);
  }
  assert.doesNotMatch(out, /command pnpm --filter web test publish|command npm view publish/);
});

test('terminal output that looks like a group, a test or a path stays quiet', () => {
  const lines = ['```console', '[main 1a2b3c4] Add the parser', ' ! [rejected] main -> main', '(node:4242) Warning: something', '{', '  "name": "web"', '}', '[INFO] done', '[1/3] Building', '...', '.venv created', 'if all is well the run ends here', 'export done', '```'];
  const out = probeInFolder('console-quiet', lines, claudeRun());
  assert.match(out, /preflight: ready/, out);
});

test('a branch name bundled after -b is no -f, -I is a plain Python flag, and = options still load code', () => {
  const lines = ['```bash', 'git checkout -bfoo', "python3 -I fill.py <<'EOF'", 'a,b', 'EOF', "node --require=./s.cjs fill.mjs <<'EOF'", 'x', 'EOF', '```'];
  const out = probeInFolder('flag-forms', lines, claudeRun({ allow: ['Bash(git checkout:*)', 'Bash(python3:*)', 'Bash(node:*)'] }));
  assert.doesNotMatch(out, /command git checkout -bfoo|command python3 -I/);
  assert.match(line(out, 'command node --require=./s.cjs'), /^FAIL .*script on standard input/);
});

test('a program file after not run, or after a verb that does not run it, is no command', () => {
  const out = probeInFolder('run-verb-negative', ['Do not run `scripts/x.py`.', '', 'Never call `./scripts/y.py` by hand.'], claudeRun());
  assert.match(out, /preflight: ready/, out);
});

test('the same command after a cd is checked again in the new folder', () => {
  const out = probeInFolder('repeat-after-cd', ['```bash', 'git checkout a.ts', 'cd src', 'git checkout a.ts', '```'], claudeRun({ allow: ['Bash(git checkout:*)'] }), ['src/a.ts']);
  assert.match(line(out, 'command git checkout a.ts'), /^FAIL .*brief\.md:4 names a delete/);
});

test('a run verb followed by punctuation or a few words still runs the program file', () => {
  const out = probeInFolder('run-verb-punctuation', ['Run: `./scripts/clean.py`.', '', 'Run **`./scripts/wipe.py`**.', '', 'Run (`./scripts/tidy.py`).', '', 'Run the cleanup script `./scripts/purge.py`.'], claudeRun());
  for (const name of ['clean', 'wipe', 'tidy', 'purge']) assert.match(line(out, `command ./scripts/${name}.py`), /^FAIL /, name);
});

test('publish after several options with values is found, and a flag before a subcommand hides no argument', () => {
  const lines = ['```bash', 'npm --tag next --access public publish', 'npm --json view publish', 'npm -g ls publish', 'pnpm -r test publish', 'npm -D install publish', '```'];
  const out = probeInFolder('publish-flags', lines, claudeRun({ allow: ['Bash(npm:*)', 'Bash(pnpm:*)'] }));
  assert.match(line(out, 'command npm --tag next --access public publish'), /^FAIL .*publishes a package/);
  for (const label of ['npm --json view', 'npm -g ls', 'pnpm -r test', 'npm -D install']) assert.doesNotMatch(out, new RegExp(`command ${label}`), label);
});

test('a terminal block with no prompt reads source, dot, variable and arithmetic lines', () => {
  const lines = ['```console', 'source ./env.sh', '. ./env2.sh', '"$HOME"/bin/x.sh', '${BIN:-./bin}/y.sh', '((n++)); rm -rf dist', '```'];
  const out = probeInFolder('console-shell', lines, claudeRun());
  for (const label of ['source ./env.sh', '. ./env2.sh', '"$HOME"/bin/x.sh', '${BIN:-./bin}/y.sh', '((n++)); rm -rf dist']) assert.match(line(out, `command ${label}`), /^FAIL /, label);
});

// ---------- the chat that starts the run ----------

/** A home folder whose chat log ends in the given modes, with the given ask rules in its settings. */
function fakeChat(name, modes, ask = [], lastRows = []) {
  const home = join(DIR, `chat-${name}`);
  mkdirSync(join(home, '.claude/projects/some-project'), { recursive: true });
  const rows = modes.map((permissionMode) => JSON.stringify({ type: 'user', permissionMode, message: { role: 'user', content: 'go on' } }));
  rows.push(...lastRows.map((row) => JSON.stringify(row)));
  // What a command printed is text in the log. It says nothing about this chat's mode.
  rows.push(JSON.stringify({ type: 'user', toolUseResult: { permissionMode: 'none' }, message: { content: '{"permissionMode":"plan"}' } }), '{"type":"user","permissionMode":"pl');
  writeFileSync(join(home, '.claude/projects/some-project/chat-1.jsonl'), rows.join('\n'));
  writeFileSync(join(home, '.claude/settings.json'), JSON.stringify({ permissions: { ask } }));
  return { HOME: home, CLAUDE_CONFIG_DIR: '', CLAUDE_CODE_SESSION_ID: 'chat-1', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' };
}
const RUN = { run: { deadlineMinutes: 60, idleExitMinutes: 5 } };

test('a chat in a mode that asks blocks the run, and the last mode in its log decides', async () => {
  for (const [mode, shown] of [['acceptEdits', 'Accept edits'], ['default', 'Manual'], ['plan', 'Plan']]) {
    const r = await probe(RUN, [], fakeChat(`asks-${mode}`, ['auto', mode]));
    assert.equal(r.code, 1, r.out);
    assert.match(line(r.out, 'chat mode'), new RegExp(`^FAIL.*${shown} mode`));
    assert.match(fixAfter(r.out, 'chat mode'), /pick Auto/);
  }
  const auto = await probe(RUN, [], fakeChat('auto', ['acceptEdits', 'auto']));
  assert.match(line(auto.out, 'chat mode'), /^PASS/);
});

test('an ask rule that covers a delete blocks the run in Auto mode too', async () => {
  for (const [i, rule] of ['Bash(rm -r:*)', 'Bash(rm -rf:*)', 'Bash(rm --recursive:*)', 'Bash(rm:*)', 'Bash'].entries()) {
    const r = await probe(RUN, [], fakeChat(`rm-${i}`, ['auto'], ['Bash(git push:*)', rule]));
    assert.equal(r.code, 1, r.out);
    assert.ok(line(r.out, 'chat ask rules').startsWith('FAIL') && line(r.out, 'chat ask rules').includes(rule), r.out);
  }
});

test('an ask rule for another command or tool warns and names it', async () => {
  const r = await probe(RUN, [], fakeChat('push', ['auto'], ['Bash(git push:*)', 'WebFetch']));
  assert.equal(r.code, 0, r.out);
  assert.match(line(r.out, 'chat ask rules'), /^WARN.*Bash\(git push:\*\).*WebFetch/);
  assert.match(line((await probe(RUN, [], fakeChat('one-tool', ['auto'], ['WebFetch']))).out, 'chat ask rules'), /^WARN.*WebFetch/);
  assert.match(line((await probe(RUN, [], fakeChat('no-rules', ['auto']))).out, 'chat ask rules'), /^(PASS|WARN(?!.*WebFetch))/);
});

test('settings that cannot be read block the run, because their ask rules are not known', async () => {
  const chat = fakeChat('bad-settings', ['auto']);
  writeFileSync(join(chat.HOME, '.claude/settings.json'), '{ not json');
  const r = await probe(RUN, [], chat);
  assert.equal(r.code, 1, r.out);
  assert.match(line(r.out, 'chat ask rules'), /^FAIL.*not valid JSON/);
});

test('the chat is checked at the start of an unattended run too', async () => {
  const asks = await probe(RUN, ['--mode', 'unattended'], fakeChat('unattended', ['acceptEdits']));
  assert.match(line(asks.out, 'chat mode'), /^FAIL.*Accept edits mode/);
});

test('modes that never wait for an answer pass', async () => {
  for (const mode of ['bypassPermissions', 'dontAsk']) {
    assert.match(line((await probe(RUN, [], fakeChat(mode, [mode]))).out, 'chat mode'), /^PASS/);
  }
});

test('after a plan is approved, the mode in the log is out of date, and the mode the app reports decides', async () => {
  const chat = fakeChat('plan-approved', ['auto', 'plan'], [], [{ type: 'attachment', attachment: { type: 'plan_mode_exit', planExists: true } }]);
  const unknown = await probe(RUN, [], chat);
  assert.equal(unknown.code, 1, unknown.out);
  assert.match(line(unknown.out, 'chat mode'), /^FAIL.*a plan was approved after/);
  assert.match(line((await probe(RUN, ['--chat-mode', 'auto'], chat)).out, 'chat mode'), /^PASS.*Auto mode/);
  assert.match(line((await probe(RUN, ['--chat-mode', 'acceptEdits'], chat)).out, 'chat mode'), /^FAIL.*Accept edits mode/);
  assert.equal((await probe(RUN, ['--chat-mode', 'automatic'], chat)).code, 2);
});

test('the log is found in the config folder that CLAUDE_CONFIG_DIR names', async () => {
  const chat = fakeChat('second-account', ['auto']);
  const r = await probe(RUN, [], { ...chat, HOME: DIR, CLAUDE_CONFIG_DIR: join(chat.HOME, '.claude') });
  assert.match(line(r.out, 'chat mode'), /^PASS/);
});

test('a chat whose log cannot be found blocks the run instead of passing unseen', async () => {
  const r = await probe(RUN, [], { ...fakeChat('lost', ['auto']), CLAUDE_CODE_SESSION_ID: 'another-chat' });
  assert.equal(r.code, 1, r.out);
  assert.match(line(r.out, 'chat mode'), /^FAIL.*cannot read the mode/);
});

test('the chat is checked only for a run that goes on alone, and a background run has no chat to check', async () => {
  const chat = fakeChat('short-task', ['acceptEdits']);
  assert.doesNotMatch((await probe({ disk: 0.001 }, [], chat)).out, /chat mode/);
  assert.match(line((await probe(RUN, [], { ...chat, CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' })).out, 'chat mode'), /^SKIP/);
  const inherited = fakeChat('inherited', ['acceptEdits'], ['Bash(rm:*)'], [{ type: 'user', entrypointInherited: true }]);
  const r = await probe(RUN, [], inherited);
  assert.match(line(r.out, 'chat mode'), /^SKIP/);
  assert.match(line(r.out, 'chat ask rules'), /^SKIP/);
});

test('attended, a launcher that hides the chat gives a warning that says where to run the probe', async () => {
  const r = await probe(RUN);
  assert.match(line(r.out, 'chat mode'), /^WARN.*no chat found/);
  assert.match(fixAfter(r.out, 'chat mode'), /from that chat/);
  assert.match(line((await probe(RUN, ['--mode', 'unattended'])).out, 'chat mode'), /^SKIP.*no chat found/);
});
