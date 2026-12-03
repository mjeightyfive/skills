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

// A pasted block runs one command per line, and a line ending in `&&` stops the
// rest when it fails. Two commands joined on one line are hard to read, so the
// examples agents copy keep to one per line. `&&` inside `( ... )` stays one command.
function chainedLines(text, file) {
  const found = [];
  let inShell = false;
  let depth = 0;
  text.split('\n').forEach((line, i) => {
    const fence = line.match(/^\s*```(\w*)/);
    if (fence) {
      inShell = !inShell && /^(bash|sh|zsh|shell)$/.test(fence[1]);
      depth = 0;
      return;
    }
    if (!inShell) return;
    let flat = line;
    while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, 'group');
    if (depth === 0 && /&&\s*\S/.test(flat)) found.push(file + ':' + (i + 1) + ': ' + line.trim());
    depth = Math.max(0, depth + (flat.match(/\(/g) || []).length - (flat.match(/\)/g) || []).length);
  });
  return found;
}

test('the one-command check flags chains, not groups', () => {
  const block = (lines) => ['```bash', ...lines, '```'].join('\n');
  assert.equal(chainedLines(block(['cd x && node y']), 'f').length, 1);
  assert.equal(chainedLines(block(['cd x && (node y)']), 'f').length, 1);
  assert.equal(chainedLines(block(['(cd x && node y)']), 'f').length, 0);
  assert.equal(chainedLines(block(['(', 'cd x && node y', ')']), 'f').length, 0);
  assert.equal(chainedLines(block(['cd x &&', 'node y']), 'f').length, 0);
  assert.equal(chainedLines(['```js', 'a && b()', '```'].join('\n'), 'f').length, 0);
});

test('shell examples put one command on each line', () => {
  const files = [...skillFiles('skills'), ...skillFiles('template'), ...skillFiles('docs'), 'README.md']
    .filter((file) => file.endsWith('.md'));
  assert.deepEqual(files.flatMap((file) => chainedLines(readFileSync(join(ROOT, file), 'utf8'), file)), []);
});
