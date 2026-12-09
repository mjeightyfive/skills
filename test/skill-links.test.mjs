// A skill reads its references and scripts by path, so a renamed or deleted file breaks the
// run that needs it. Every path a skill or the policy names must exist in this checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = join(ROOT, 'skills');
// Only folders are skills; Finder drops a .DS_Store file beside them.
const skillFolders = () => readdirSync(SKILLS).filter((name) => statSync(join(SKILLS, name)).isDirectory());

function markdownFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.isFile() && entry.name.endsWith('.md') ? [path] : [];
  });
}

const MARKDOWN_LINK = /\]\((?!https?:|#|mailto:)([^)\s#]+)(?:#[^)]*)?\)/g;
const INSTALLED_PATH = /\.agents\/skills\/([a-z][a-z-]*)\/((?:references|scripts)\/[\w./-]*[\w-])/g;
const SKILL_PATH = /(?<![\w./-])((?:references|scripts)\/[\w./-]*[\w-])/g;

// UPSTREAM.md records history, including files a local change removed.
const isHistory = (file) => file.endsWith('/UPSTREAM.md');

/** Each path the file names, once, with the file it should resolve to. */
function namedPaths(file, text, skillRoot) {
  const found = [];
  for (const match of text.matchAll(MARKDOWN_LINK)) {
    found.push({ name: match[1], target: join(dirname(file), match[1]) });
  }
  for (const match of text.matchAll(INSTALLED_PATH)) {
    found.push({ name: match[0], target: join(SKILLS, match[1], match[2]) });
  }
  if (skillRoot && !isHistory(file)) {
    for (const match of text.replaceAll(INSTALLED_PATH, '').matchAll(SKILL_PATH)) {
      found.push({ name: match[1], target: join(skillRoot, match[1]) });
    }
  }
  const seen = new Set();
  return found.filter(({ name, target }) => !seen.has(`${name} ${target}`) && seen.add(`${name} ${target}`));
}

test('a missing reference is reported with the file that names it', () => {
  const skillRoot = join(SKILLS, 'improve');
  const file = join(skillRoot, 'SKILL.md');
  // A bare path, not a markdown link, so only SKILL_PATH can find it.
  const text = 'See `references/gone.md`, then `.agents/skills/scope/references/gone.md`.';
  const missing = namedPaths(file, text, skillRoot).filter(({ target }) => !existsSync(target)).map(({ name }) => name);
  assert.deepEqual(missing, ['.agents/skills/scope/references/gone.md', 'references/gone.md']);
});

test('every reference and script a skill or the policy names exists', () => {
  const files = [
    ...skillFolders().flatMap((skill) => markdownFiles(join(SKILLS, skill)).map((file) => ({ file, skillRoot: join(SKILLS, skill) }))),
    { file: join(ROOT, 'AGENTS.md') },
    { file: join(ROOT, 'template/AGENTS.md') },
  ];
  const missing = files.flatMap(({ file, skillRoot }) => {
    const text = readFileSync(file, 'utf8');
    return namedPaths(file, text, skillRoot)
      .filter(({ target }) => !existsSync(target))
      .map(({ name }) => `${relative(ROOT, file)}: ${name}`);
  });
  assert.deepEqual(missing, []);
});
