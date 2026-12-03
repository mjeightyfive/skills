import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALLOWED = new Set(['usage-calibration.jsonl', 'subscriptions.json', 'skills-consumers']);
const DATA_PATH = /(?:<data>|~\/\.ai|\$SKILLS_DATA_DIR)\/(?<path>(?:<[\w -]+>|[^\s`"'<>()[\],;:])*)|data folder's `(?<namedPath>[^`]+)`/g;

function filesWithExtension(folder, extension, recursive = false) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (recursive && entry.isDirectory()) return filesWithExtension(path, extension, true);
    return entry.isFile() && entry.name.endsWith(extension) ? [path] : [];
  });
}

test('the data folder is used only for calibration and config', () => {
  const files = [
    ...filesWithExtension('skills', '.md', true),
    ...filesWithExtension('template', '.md', true),
    ...filesWithExtension('docs', '.md'),
    ...filesWithExtension('docs/diagrams', '.svg'),
    'README.md',
  ];
  const violations = [];

  for (const file of files) {
    const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
    for (const [index, line] of lines.entries()) {
      for (const match of line.matchAll(DATA_PATH)) {
        const path = match.groups.namedPath ?? match.groups.path.replace(/\.$/, '');
        if (!ALLOWED.has(path)) violations.push(`${file}:${index + 1}: ${match[0]}`);
      }
    }
  }

  assert.equal(violations.length, 0, `Unexpected data folder paths:\n${violations.join('\n')}`);
});
