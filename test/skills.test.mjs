// The manifest, the skill folders and the commands the docs name must agree, so a rename
// that misses one place fails here instead of in a consumer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'skills.json'), 'utf8'));
const own = [...new Set(Object.values(manifest.profiles).flatMap((p) => p.skills).filter((r) => r.startsWith('mine/')))].map((r) => r.slice(5));
// A built-in command of one tool, and an example URL path in the reporting sample.
const NOT_SKILLS = new Set(['plan', 'products']);

test('every own skill in a profile has a folder whose SKILL.md declares that name', () => {
  const wrong = own.filter((name) => {
    const file = join(ROOT, 'skills', name, 'SKILL.md');
    return !existsSync(file) || !new RegExp(`^name: ${name}$`, 'm').test(readFileSync(file, 'utf8'));
  });
  assert.deepEqual(wrong, []);
});

// Every markdown file under a folder, so the references agents load at run time are read too.
function markdownFiles(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.isFile() && entry.name.endsWith('.md') ? [path] : [];
  });
}

test('every /command the docs name is an own skill', () => {
  const docs = ['template/AGENTS.md', 'AGENTS.md', 'README.md',
    ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
    ...markdownFiles('skills')];
  const hits = docs.flatMap((f) => [...readFileSync(join(ROOT, f), 'utf8').matchAll(/`\/([a-z][a-z-]*)[` ]/g)]
    .map((m) => m[1]).filter((c) => !own.includes(c) && !NOT_SKILLS.has(c)).map((c) => `${f}: /${c} -> name an own skill`));
  assert.deepEqual(hits, []);
});

test('no skill a profile installs is also excluded on purpose', () => {
  const excluded = Object.keys(manifest.exclude);
  const isExcluded = (ref) => excluded.some((key) => key === ref || (key.endsWith('/*') && ref.startsWith(key.slice(0, -1))));
  const installed = [...Object.values(manifest.profiles).flatMap((p) => p.skills), ...manifest.global.skills];
  const both = [...new Set(installed.filter(isExcluded))].map((ref) => `${ref}: in a profile and in exclude, keep one`);
  assert.deepEqual(both, []);
});
