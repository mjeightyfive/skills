// Claude Code's built-in run skill uses a project skill only when its description says it
// launches and drives the app. /drive must tell the skill it generates to say so, or run
// improvises a launch instead of using the driver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const drive = readFileSync(join(ROOT, 'skills', 'drive', 'SKILL.md'), 'utf8');

test('/drive requires the generated description to say it launches and drives the app', () => {
  const step = drive.split(/^## /m).find((s) => s.startsWith('2. Generate the skill'));
  assert.ok(step, 'step 2 "Generate the skill" is missing from skills/drive/SKILL.md');
  assert.match(step, /`description` that starts "Launches and drives <app>"/);
});
