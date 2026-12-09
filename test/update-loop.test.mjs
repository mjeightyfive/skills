// docs/updating.md sets up a machine with a `while read` loop over the project list, running
// `init` or `update` in each project. Both must leave the loop's input alone, or every project
// after the first is skipped without an error. The loop must also read the list as
// `update --all` does: blank lines skipped, and the profile after the last colon. `update --all`
// reads the list itself and has its own tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), '../bin/cli.mjs');

test('the setup loop in docs/updating.md sets up every project in the list', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'update-loop-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  // A stand-in for npx that reads all the input it is given, as the real skills command can, and
  // logs the folder it ran in and its arguments.
  const bin = join(root, 'fake-bin');
  const calls = join(root, 'npx-calls.log');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npx'), `#!/bin/sh\ncat >/dev/null\necho "$(pwd -P) $*" >>"${calls}"\nexit 0\n`);
  chmodSync(join(bin, 'npx'), 0o755);

  const projects = ['first', 'second', 'with:colon', 'third'].map((name) => {
    const dir = join(root, name);
    mkdirSync(dir);
    return dir;
  });
  const second = projects[1];
  // `second` was set up before, so the loop runs `update` there.
  writeFileSync(join(second, 'skills-lock.json'), `${JSON.stringify({ version: 1, skills: {} })}\n`);
  const list = join(root, 'skills-consumers');
  writeFileSync(list, projects.map((dir, index) => `${dir}:core\n${index === 0 ? '\n' : ''}`).join(''));

  // The loop from docs/updating.md, with the node and list paths passed in.
  const loop = [
    'while IFS= read -r line || [ -n "$line" ]; do',
    '  if [ -z "$line" ]; then continue; fi',
    '  dir=${line%:*}',
    '  profile=${line##*:}',
    '  if [ -f "$dir/skills-lock.json" ]; then step=update; else step=init; fi',
    '  (cd "$dir" && "$NODE" "$CLI" "$step" --profile "$profile")',
    'done < "$LIST"',
  ].join('\n');
  // Run from the scratch folder, so a loop that cds nowhere cannot set up this repository.
  const run = spawnSync('/bin/sh', ['-c', loop], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, NODE: process.execPath, CLI, LIST: list },
  });

  assert.equal(run.status, 0, run.stderr);
  const skipped = projects.filter((dir) => !existsSync(join(dir, 'AGENTS.md')));
  assert.deepEqual(skipped, [], 'the loop skipped these projects');
  // A blank line in the list names no project. Run as one, it fails with an empty profile.
  assert.doesNotMatch(run.stderr, /unknown profile ""/, 'the loop ran a step for the blank line');
  const secondCalls = readFileSync(calls, 'utf8').split('\n').filter((line) => line.startsWith(`${realpathSync(second)} `));
  assert.ok(secondCalls.some((line) => / update /.test(line)), `the loop did not run update in ${second}:\n${secondCalls.join('\n')}`);
});
