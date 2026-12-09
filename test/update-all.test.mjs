// `update --all` runs `update --profile <profile>` in every project listed in `skills-consumers`
// in the data folder. Every run here points SKILLS_DATA_DIR and HOME at a temporary folder, so
// the author's real list is never read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin/cli.mjs');
const ANSI = /\x1b\[[0-9;]*m/g;
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A scratch world: a data folder, a working folder to run from, and a stand-in for npx that
 * logs when it starts and ends in each project. It fails in a project holding a `fail-npx`
 * file, which makes that project's `update` exit non-zero. In a project holding a `kill-npx`
 * file it kills the `update` process itself, as the system would on running out of memory.
 */
function world(t) {
  const root = mkdtempSync(join(tmpdir(), 'update-all-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'fake-bin');
  const data = join(root, 'data');
  const home = join(root, 'home');
  const work = join(root, 'work');
  const trace = join(root, 'npx-trace.log');
  for (const dir of [bin, data, home, work]) mkdirSync(dir);
  writeFileSync(join(bin, 'npx'), [
    '#!/bin/sh',
    'echo "start $PWD" >> "$TRACE"',
    'sleep 0.2',
    'echo "end $PWD" >> "$TRACE"',
    '[ -e fail-npx ] && exit 1',
    '[ -e kill-npx ] && kill -9 $PPID',
    'exit 0',
    '',
  ].join('\n'));
  chmodSync(join(bin, 'npx'), 0o755);

  // A project that `init` already set up holds a skills-lock.json; `{ lock: false }` leaves it out.
  const project = (name, { lock = true } = {}) => {
    const dir = join(root, name);
    mkdirSync(dir);
    if (lock) writeFileSync(join(dir, 'skills-lock.json'), `${JSON.stringify({ version: 1, skills: {} })}\n`);
    return dir;
  };
  const run = (args, { env = {} } = {}) => {
    const result = spawnSync(process.execPath, [CLI, ...args], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TRACE: trace, SKILLS_DATA_DIR: data, HOME: home, ...env },
    });
    return { ...result, out: result.stdout.replace(ANSI, ''), err: result.stderr.replace(ANSI, '') };
  };
  const writeList = (text) => writeFileSync(join(data, 'skills-consumers'), text);
  const traceLines = () => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : []);
  return { root, data, home, work, project, run, writeList, traceLines };
}

const recorded = (dir) => readFileSync(join(dir, 'AGENTS.md'), 'utf8').match(/^Profile `([\w-]+)`\./m)?.[1];

test('update --all updates each listed project with its own profile, one after the other', (t) => {
  const w = world(t);
  const first = w.project('first');
  const second = w.project('second');
  w.writeList(`${first}:core\n${second}:cli\n`);

  const run = w.run(['update', '--all']);

  assert.equal(run.status, 0, run.err + run.out);
  assert.equal(recorded(first), 'core');
  assert.equal(recorded(second), 'cli');
  assert.equal(existsSync(join(w.work, 'AGENTS.md')), false, 'the folder the command ran from was updated');
  const [a, b] = [first, second].map((dir) => realpathSync(dir));
  // update calls npx more than once per project; each call must end before the next starts, and
  // every call in the first project must come before any in the second.
  const trace = w.traceLines();
  const folders = [];
  for (let i = 0; i < trace.length; i += 2) {
    const folder = trace[i].replace(/^start /, '');
    assert.deepEqual(trace.slice(i, i + 2), [`start ${folder}`, `end ${folder}`], 'two npx runs overlapped');
    folders.push(folder);
  }
  assert.ok(folders.includes(a) && folders.includes(b), `a project did not run:\n${trace.join('\n')}`);
  assert.deepEqual(folders, [...folders.filter((f) => f === a), ...folders.filter((f) => f === b)], 'projects ran out of order');
  assert.match(run.out, new RegExp(`pass +${escape(first)}\\n`));
  assert.match(run.out, new RegExp(`pass +${escape(second)}\\n`));
});

test('update --all keeps going after a failure, prints each result and exits non-zero', (t) => {
  const w = world(t);
  const broken = w.project('broken');
  const killed = w.project('killed');
  const missing = join(w.root, 'missing');
  const aFile = join(w.root, 'a-file');
  const healthy = w.project('healthy');
  writeFileSync(join(broken, 'fail-npx'), '');
  writeFileSync(join(killed, 'kill-npx'), '');
  writeFileSync(aFile, '');
  w.writeList(`${broken}:core\n${killed}:core\n${missing}:core\n${aFile}:core\n${healthy}:core\n`);

  const run = w.run(['update', '--all']);

  assert.equal(run.status, 1, 'a failed project must make the exit code non-zero');
  assert.equal(existsSync(join(healthy, 'AGENTS.md')), true, 'the project after the failures was skipped');
  assert.match(run.out, new RegExp(`fail +${escape(broken)} \\(exit 1\\)`));
  assert.match(run.out, new RegExp(`fail +${escape(killed)} \\(exit SIGKILL\\)`));
  assert.match(run.out, new RegExp(`fail +${escape(missing)} \\(folder not found\\)`));
  assert.match(run.out, new RegExp(`fail +${escape(aFile)} \\(not a folder\\)`));
  assert.match(run.out, new RegExp(`pass +${escape(healthy)}\\n`));
  assert.match(run.out, /4 of 5 projects failed/);
});

test('update --all skips a project with no skills-lock.json, says to run init, and counts it as failed', (t) => {
  const w = world(t);
  const fresh = w.project('fresh', { lock: false });
  const ready = w.project('ready');
  w.writeList(`${fresh}:core\n${ready}:core\n`);

  const run = w.run(['update', '--all']);

  assert.equal(run.status, 1, 'an uninitialised project must make the exit code non-zero');
  assert.match(run.out, new RegExp(`fail +${escape(fresh)} \\(skip: no skills-lock\\.json, run init\\)`));
  assert.match(run.out, new RegExp(`pass +${escape(ready)}\\n`));
  assert.equal(existsSync(join(fresh, 'AGENTS.md')), false, 'update ran in the uninitialised project');
  assert.ok(w.traceLines().every((line) => line.endsWith(` ${realpathSync(ready)}`)), 'npx ran in the uninitialised project');
  assert.match(run.out, /1 of 2 projects failed/);
});

test('update --all reads the list as written: blank lines, CRLF, spaces, colons and no final line break', (t) => {
  const w = world(t);
  const first = w.project('first');
  const second = w.project('second');
  const third = w.project('third');
  const colon = w.project('with:colon');
  w.writeList(`\n${first}:core\r\n   \n\r\n  ${second} : cli  \n${colon}:core\n${third}:cli`);

  const run = w.run(['update', '--all']);

  assert.equal(run.status, 0, run.err + run.out);
  assert.equal(recorded(first), 'core');
  assert.equal(recorded(second), 'cli');
  assert.equal(recorded(colon), 'core');
  assert.equal(recorded(third), 'cli');
});

test('update --all refuses a malformed line before it touches any project', (t) => {
  const w = world(t);
  const good = w.project('good');
  const cases = [
    ['has no colon', `${good}-core`, /line 2: there is no colon/],
    ['has no path', ':core', /line 2: the path is empty/],
    ['has no profile', `${good}:`, /line 2: the profile is empty/],
    ['has a relative path', 'projects/shop:core', /line 2: the path is not absolute/],
    ['names an unknown profile', `${good}:nonesuch`, /line 2: "nonesuch" is not a known profile/],
    ['repeats a folder', `${good}/:cli`, /line 2: this folder is already listed on line 1/],
  ];
  for (const [label, line, expected] of cases) {
    w.writeList(`${good}:core\n${line}\n`);
    const run = w.run(['update', '--all']);
    assert.equal(run.status, 1, `a line that ${label} must fail`);
    assert.match(run.err, expected, label);
    assert.match(run.err, /path:profile/, 'the message shows the format');
    assert.equal(existsSync(join(good, 'AGENTS.md')), false, `a line that ${label} left a project updated`);
  }
});

test('update --all says so when the list is missing or empty', (t) => {
  const w = world(t);

  const missing = w.run(['update', '--all']);
  assert.equal(missing.status, 1);
  assert.match(missing.err, /skills-consumers does not exist/);

  w.writeList('\n  \n');
  const empty = w.run(['update', '--all']);
  assert.equal(empty.status, 1);
  assert.match(empty.err, /lists no projects/);
});

test('update --all reads ~/.ai when SKILLS_DATA_DIR is unset or empty', (t) => {
  const w = world(t);
  const project = w.project('project');
  mkdirSync(join(w.home, '.ai'));
  writeFileSync(join(w.home, '.ai', 'skills-consumers'), `${project}:core\n`);

  const run = w.run(['update', '--all'], { env: { SKILLS_DATA_DIR: '' } });

  assert.equal(run.status, 0, run.err + run.out);
  assert.equal(recorded(project), 'core');
});

test('update --all refuses the options it would otherwise ignore', (t) => {
  const w = world(t);
  const project = w.project('project');
  w.writeList(`${project}:core\n`);

  for (const options of [['--profile', 'cli'], ['--agents', 'claude-code'], ['--local']]) {
    const run = w.run(['update', '--all', ...options]);
    assert.equal(run.status, 1, `${options[0]} must be refused`);
    assert.match(run.err, new RegExp(`Drop ${options[0]}`));
    assert.equal(existsSync(join(project, 'AGENTS.md')), false, `${options[0]} was refused after a project ran`);
  }
});

test('the README and the updating guide show update --all and no longer paste the loop', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const guide = readFileSync(join(ROOT, 'docs/updating.md'), 'utf8');
  assert.match(readme, /^\| `update --all` \|/m);
  assert.match(guide, /^node bin\/cli\.mjs update --all$/m);
  assert.doesNotMatch(guide, /cli\.mjs update --profile "\$profile"\); done/);
});
