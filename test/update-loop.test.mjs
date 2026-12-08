// docs/updating.md updates every project with a `while read` loop over the project list.
// `update` must leave the loop's input alone, or every project after the first is skipped
// without an error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), '../bin/cli.mjs');

test('the update loop in docs/updating.md updates every project in the list', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'update-loop-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  // A stand-in for npx that reads all the input it is given, as the real skills command can.
  const bin = join(root, 'fake-bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npx'), '#!/bin/sh\ncat >/dev/null\nexit 0\n');
  chmodSync(join(bin, 'npx'), 0o755);

  const projects = ['first', 'second', 'third'].map((name) => {
    const dir = join(root, name);
    mkdirSync(dir);
    return dir;
  });
  const list = join(root, 'skills-consumers');
  writeFileSync(list, projects.map((dir) => `${dir}:core\n`).join(''));

  const loop = 'while IFS=: read -r dir profile; do (cd "$dir" && "$NODE" "$CLI" update --profile "$profile"); done < "$LIST"';
  const run = spawnSync('/bin/sh', ['-c', loop], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, NODE: process.execPath, CLI, LIST: list },
  });

  assert.equal(run.status, 0, run.stderr);
  const skipped = projects.filter((dir) => !existsSync(join(dir, 'AGENTS.md')));
  assert.deepEqual(skipped, [], 'the loop skipped these projects');
});
