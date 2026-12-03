import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DOWNLOAD_AND_RUN = /\bnpx\s+(?:--yes\b|-y\b|github:)|\bcurl\b[^|\n]*(?:\\\r?\n[^|\n]*)*\|\s*(?:sudo\s+)?(?:[\w/.-]+\/)?(?:sh|bash|zsh|dash|ksh)\b/g;

function skillFiles(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return skillFiles(path);
    return entry.isFile() ? [path] : [];
  });
}

test('skills use local commands instead of downloading code to run', () => {
  const violations = [];
  for (const file of skillFiles('skills')) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const match of text.matchAll(DOWNLOAD_AND_RUN)) {
      const line = text.slice(0, match.index).split('\n').length;
      violations.push(file + ':' + line + ': ' + match[0]);
    }
  }
  assert.deepEqual(violations, []);
});
