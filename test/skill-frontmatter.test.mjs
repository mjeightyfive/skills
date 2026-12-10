// Every skill's frontmatter must parse as YAML, because the skills installer skips a skill whose
// frontmatter does not parse, and a consumer then keeps the old copy without an error.
// The repository has no YAML parser, so this checks the plain-scalar rules that one-line
// `name:` and `description:` values break most often.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const skillsDir = join(import.meta.dirname, '..', 'skills');
const skillFiles = readdirSync(skillsDir)
  .map((name) => join(skillsDir, name, 'SKILL.md'))
  .filter((path) => existsSync(path));

// Returns why an unquoted one-line YAML value is invalid, or null when it is valid.
export function plainScalarProblem(value) {
  if (value.startsWith('"')) {
    return /^"(?:[^"\\]|\\.)*"$/.test(value) ? null : 'opens a double-quoted string that does not close cleanly; escape inner " and \\';
  }
  if (value.startsWith("'")) {
    return /^'(?:[^']|'')*'$/.test(value) ? null : "opens a single-quoted string that does not close cleanly; double any inner '";
  }
  if (/^(~|null|true|false|yes|no|on|off|[-+]?(\d[\d_]*(\.\d*)?|\.\d+)([eE][-+]?\d+)?)$/i.test(value)) {
    return 'reads as a null, a boolean or a number, not text; quote the value';
  }
  if (/^[-?:,[\]{}#&*!|>%@`]/.test(value)) return 'starts with a YAML indicator character; quote the value';
  if (/:\s/.test(value) || value.endsWith(':')) return 'contains ": ", which YAML reads as a nested mapping; quote the value';
  if (/\s#/.test(value)) return 'contains " #", which YAML reads as a comment; quote the value';
  return null;
}

test('plainScalarProblem flags the cases YAML rejects', () => {
  assert.match(plainScalarProblem('Audit a codebase, or anything answerable inline: ask'), /nested mapping/);
  assert.match(plainScalarProblem('Run it # now'), /comment/);
  assert.match(plainScalarProblem('- a list'), /indicator/);
  assert.match(plainScalarProblem("'tis the season"), /single-quoted/);
  assert.match(plainScalarProblem('"Quoted" and then prose'), /double-quoted/);
  assert.match(plainScalarProblem('"An unclosed quote'), /double-quoted/);
  assert.match(plainScalarProblem('true'), /not text/);
  assert.match(plainScalarProblem('123'), /not text/);
  assert.equal(plainScalarProblem('"Quoted: fine"'), null);
  assert.equal(plainScalarProblem('"An escaped \\" quote"'), null);
  assert.equal(plainScalarProblem("'It''s fine'"), null);
  assert.equal(plainScalarProblem('Plain text, with commas. And full stops.'), null);
});

for (const path of skillFiles) {
  test(`frontmatter of ${path.split('/skills/')[1]} parses`, () => {
    const text = readFileSync(path, 'utf8');
    const match = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(match, 'SKILL.md starts with a --- frontmatter block');
    for (const line of match[1].split('\n')) {
      const field = line.match(/^(name|description): (.+)$/);
      if (!field) continue;
      const problem = plainScalarProblem(field[2]);
      assert.equal(problem, null, `${field[1]} ${problem}`);
    }
  });
}
