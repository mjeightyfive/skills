// Everything in this repository is generic and name-free: it is installed into projects it
// knows nothing about. This checks the parts a command can: absolute home paths, author fields
// in skill frontmatter, and the names of the repositories that consume this one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.agents', '.claude']);
// The author is named where a licence or a package needs it, and a fork names its source.
const ALLOWED = [/^LICENSE$/, /^package\.json$/, /^\.claude-plugin\//, /^skills\/[^/]+\/UPSTREAM\.md$/];
const TEXT = /\.(md|mjs|js|json|jsonl|svg|txt|ya?ml)$/;

export function files(dir = ROOT) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (TEXT.test(name) || name === 'LICENSE') out.push(relative(ROOT, path));
  }
  return out;
}

// The allowlist covers the author's name only: a home path or a consumer's name fails anywhere.
const checkedForAuthor = () => files().filter((f) => !ALLOWED.some((re) => re.test(f)) && f !== 'test/generic.test.mjs');
const checkedAll = () => files().filter((f) => f !== 'test/generic.test.mjs');

/** Each line matching `re`, as `file:line: found -> fix`. */
export function findings(file, text, re, fix) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    const m = line.match(re);
    if (m) hits.push(`${file}:${i + 1}: ${m[0]} -> ${fix}`);
  });
  return hits;
}

function consumerNames() {
  const dataDir = process.env.SKILLS_DATA_DIR || join(homedir(), '.ai');
  const list = join(dataDir, 'skills-consumers');
  if (!existsSync(list)) return null;
  return readFileSync(list, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const sep = l.lastIndexOf(':');
      return basename(sep === -1 ? l : l.slice(0, sep));
    })
    .filter((n) => n.length > 2);
}

test('no absolute home paths', () => {
  const hits = checkedAll().flatMap((f) =>
    findings(f, readFileSync(join(ROOT, f), 'utf8'), /\/(Users|home)\/[A-Za-z][\w.-]*/, 'use ~ or a neutral path such as /srv/code'),
  );
  assert.deepEqual(hits, []);
});

test('skill frontmatter names no author', () => {
  const hits = readdirSync(join(ROOT, 'skills')).flatMap((s) => {
    const f = `skills/${s}/SKILL.md`;
    if (!existsSync(join(ROOT, f))) return [];
    const front = readFileSync(join(ROOT, f), 'utf8').split('\n---')[0];
    return findings(f, front, /^\s*author:.*/m, "move it to the skill's UPSTREAM.md licence line");
  });
  assert.deepEqual(hits, []);
});

test("the author's name appears only where a licence or a package needs it", () => {
  const author = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).author;
  const name = typeof author === 'string' ? author : author?.name;
  if (!name) return;
  const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const hits = checkedForAuthor().flatMap((f) =>
    findings(f, readFileSync(join(ROOT, f), 'utf8'), re, 'say "the author"'),
  );
  assert.deepEqual(hits, []);
});

test('no consuming repository is named', (t) => {
  const names = consumerNames();
  if (!names || names.length === 0) return t.skip('no skills-consumers list in the data folder');
  // A name counts only as a whole word, so a project called "able" does not flag "capable".
  const alternatives = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(?<![A-Za-z0-9])(?:${alternatives})(?![A-Za-z0-9])`, 'i');
  const hits = checkedAll().flatMap((f) =>
    findings(f, readFileSync(join(ROOT, f), 'utf8'), re, 'describe the case generically, or move it to that repository'),
  );
  assert.deepEqual(hits, []);
});
