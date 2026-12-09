// npm installs the `skills-setup` command as a link to bin/cli.mjs, and `npx` runs it through
// that link. The command must run the same through the link as when it is called directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin/cli.mjs');

test('the command runs when it is started through a link, as npm installs it', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'cli-entry-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const link = join(dir, 'skills-setup');
  symlinkSync(CLI, link);

  const run = spawnSync(process.execPath, [link, 'list'], { cwd: ROOT, encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  const lines = run.stdout.split('\n').filter((line) => line.trim());
  assert.ok(lines.length > 0, 'the command printed nothing through the link');
});
