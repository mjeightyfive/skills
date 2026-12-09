import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { firstSentence, format, skim } from '../skills/plain-english/scripts/skim.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '../skills/plain-english/scripts/skim.mjs');
const fixture = (name) => join(HERE, 'fixtures/skim', name);
const load = (name) => skim(readFileSync(fixture(name), 'utf8'), name);

test('the glance view has the title, summary, opening and each heading with its first sentence', () => {
  const result = load('plain.mdx');
  assert.equal(result.title, 'Where a coding agent spends its tokens');
  assert.match(result.summary, /^Most of what a coding agent costs/);
  assert.equal(result.opening.text, 'Most of the tokens a coding agent wastes go on reading.');
  assert.deepEqual(
    result.sections.map((s) => [s.heading, s.first.text]),
    [['Where do the tokens go?', 'Three kinds of work cost the most: building with the strongest model, checking screenshots by eye, and working in a long conversation.']],
  );
  assert.deepEqual(result.flags, []);
});

test('imports, JSX blocks and code fences are not prose', () => {
  const result = load('vague.mdx');
  assert.equal(result.opening.text, "An agent's tokens are best spent on checks that run as commands.");
  assert.deepEqual(result.sections.map((s) => s.heading), ['Measure where tokens go', 'Whilst waiting']);
  assert.equal(result.sections[1].first.text, '(table)');
});

test('a first sentence over 25 words is flagged with its line', () => {
  const result = load('vague.mdx');
  const long = result.flags.filter((f) => f.includes('first sentence has'));
  assert.equal(long.length, 1);
  assert.match(long[0], /^vague\.mdx:16 - first sentence has 34 words/);
});

test('a summary sentence over 25 words is flagged with its line, and a short one is not', () => {
  const long = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six.';
  const page = (summary) => `---\ntitle: 'T'\nsummary: '${summary}'\n---\n\nA short opening.\n`;
  const flags = skim(page(`A short first sentence. ${long}`), 'long.mdx').flags;
  assert.deepEqual(flags, ['long.mdx:3 - summary sentence has 26 words (over 25) -> split it so each sentence makes one point']);
  assert.deepEqual(skim(page('A short first sentence. A short second one.'), 'short.mdx').flags, []);
});

test('a regional word is flagged with a plain replacement, in the summary and in headings', () => {
  const flags = load('vague.mdx').flags.filter((f) => f.includes('->') && f.includes('"'));
  assert.deepEqual(flags, ['vague.mdx:3 - "dearer" -> "more expensive"', 'vague.mdx:23 - "Whilst" -> "while"']);
});

test('a regional word in a table cell is flagged at its line, and the table still shows as a table', () => {
  const page = ['## Costs', '', '| Stage | Note |', '|---|---|', '| Build | paid fortnightly whilst running |'].join('\n');
  const result = skim(page, 'table.md');
  assert.deepEqual(result.flags, ['table.md:5 - "whilst" -> "while"']);
  assert.equal(result.sections[0].first.text, '(table)');
});

test('a file with Windows line endings gives the same result as one with Unix line endings', () => {
  const page = "---\ntitle: 'Agent costs'\nsummary: 'Tokens go dearer.'\n---\n\n## Why\n\nA short line.\n";
  const crlf = skim(page.replace(/\n/g, '\r\n'), 'page.md');
  assert.equal(crlf.title, 'Agent costs');
  assert.deepEqual(crlf, skim(page, 'page.md'));
});

test('a sentence ends at a full stop before a capital, not inside a number', () => {
  assert.equal(firstSentence('The lens is f/2.8 at 1.5 m. Then it focuses.'), 'The lens is f/2.8 at 1.5 m.');
  assert.equal(firstSentence('No full stop here'), 'No full stop here');
});

test('a sentence that starts with a lower-case name is a new sentence', () => {
  assert.equal(firstSentence('It reads the grid. rekordbox writes it back.'), 'It reads the grid.');
});

test('a list under a heading counts from its first item, not as one long sentence', () => {
  const page = [
    '## Resources',
    '',
    '- [Soft proof and ICC profiles for every paper the lab sells](https://example.com/a)',
    '- [Soft proof in Lightroom, Photoshop and other programs](https://example.com/b)',
    '- [Resolution, colour space and file formats](https://example.com/c)',
  ].join('\n');
  const result = skim(page, 'list.mdx');
  assert.equal(result.sections[0].first.text, 'Soft proof and ICC profiles for every paper the lab sells');
  assert.deepEqual(result.flags, []);
});

test('an abbreviation or three dots before a lower-case word do not end a sentence', () => {
  assert.equal(firstSentence('Use a meter, e.g. the one on the mixer. Then go.'), 'Use a meter, e.g. the one on the mixer.');
  assert.equal(firstSentence('Pads, knobs, etc. all map. Then go.'), 'Pads, knobs, etc. all map.');
  assert.equal(firstSentence('I waited... then it worked. Then go.'), 'I waited... then it worked.');
});

test('the CLI exits 1 on flags and 0 on a clean page', () => {
  const vague = spawnSync('node', [SCRIPT, '--flags', fixture('vague.mdx')], { encoding: 'utf8' });
  assert.equal(vague.status, 1);
  assert.match(vague.stdout, /3 flagged/);
  const plain = spawnSync('node', [SCRIPT, fixture('plain.mdx')], { encoding: 'utf8' });
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /## Where do the tokens go\?/);
  assert.match(plain.stdout, /pass$/m);
});

test('the CLI still runs when called through a symlinked skill folder, as .claude/skills links it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skim-link-'));
  try {
    const link = join(dir, 'plain-english');
    symlinkSync(resolve(HERE, '../skills/plain-english'), link);
    const vague = spawnSync('node', [join(link, 'scripts/skim.mjs'), '--flags', fixture('vague.mdx')], { encoding: 'utf8' });
    assert.equal(vague.status, 1);
    assert.match(vague.stdout, /3 flagged/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('format prints a heading with nothing under it as such', () => {
  const text = format(skim('## Empty\n\n## Next\n\nA line.\n', 'x.md'));
  assert.match(text, /## Empty\n {4}\(nothing under this heading\)/);
});
