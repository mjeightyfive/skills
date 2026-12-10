import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePolicySections, syncAgentsMd } from '../bin/agents-md.mjs';
import { routingBlock } from '../bin/cli.mjs';
import { projectRules, projectRulesReport, PROJECT_RULES_BUDGET } from '../bin/project-rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
const GENERATED = syncAgentsMd(TEMPLATE, { sections: parsePolicySections(TEMPLATE), routing: routingBlock('core') }).body;
const DEPLOY = `## Deploy\n${'x'.repeat(9000)}\n`;

function project(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'project-rules-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test('a generated AGENTS.md counts only its own text, and the largest own section comes first', (t) => {
  const dir = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  const { total, sections } = projectRules(dir);
  assert.equal(sections[0].heading, '## Deploy');
  assert.ok(sections[0].tokens >= 3000 && sections[0].tokens <= 3010, `Deploy counted ${sections[0].tokens}`);
  assert.ok(GENERATED.length > 15000, 'the generated file should hold the policy sections and routing block');
  assert.ok(total - sections[0].tokens < 1000, `text besides Deploy counted ${total - sections[0].tokens} tokens`);
  assert.match(projectRulesReport(dir)[1], /^largest: ## Deploy \d+/);
});

test('a CLAUDE.md symlinked to AGENTS.md is counted once', (t) => {
  const plain = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  const linked = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  symlinkSync('AGENTS.md', join(linked, 'CLAUDE.md'));
  assert.equal(projectRules(linked).total, projectRules(plain).total);
});

test('a separate CLAUDE.md counts its own text but not the @AGENTS.md import line', (t) => {
  const plain = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  const both = project(t, {
    'AGENTS.md': `${GENERATED}\n${DEPLOY}`,
    'CLAUDE.md': `@AGENTS.md\n${'y'.repeat(2999)}\n`,
  });
  assert.equal(projectRules(both).total, projectRules(plain).total + 1000);
});

test('a total at or below the budget prints one line and no largest sections', (t) => {
  const small = project(t, { 'AGENTS.md': `${GENERATED}\n## Notes\nKeep it short.\n` });
  const lines = projectRulesReport(small);
  assert.equal(lines.length, 1);
  assert.match(lines[0], new RegExp(`^project rules: \\d+ tokens outside the generated blocks \\(budget ${PROJECT_RULES_BUDGET}\\)$`));
  const atBudget = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  assert.equal(projectRulesReport(atBudget, projectRules(atBudget).total).length, 1);
});

test('above the budget the warning names the three largest of five sections, and no file changes', (t) => {
  const sizes = { One: 1200, Two: 3000, Three: 1800, Four: 4200, Five: 2400 };
  const own = Object.entries(sizes).map(([name, n]) => `## ${name}\n${'z'.repeat(n)}\n`).join('\n');
  const dir = project(t, { 'AGENTS.md': `${GENERATED}\n${own}`, 'CLAUDE.md': `@AGENTS.md\n## Local\nshort\n` });
  const before = ['AGENTS.md', 'CLAUDE.md'].map((name) => readFileSync(join(dir, name)));
  const lines = projectRulesReport(dir);
  assert.equal(lines.length, 2);
  assert.match(lines[1], /^largest: ## Four \d+, ## Two \d+, ## Five \d+\. Move rarely needed sections into a skill that loads only when called\.$/);
  const after = ['AGENTS.md', 'CLAUDE.md'].map((name) => readFileSync(join(dir, name)));
  assert.deepEqual(after, before);
});

test('a CLAUDE.md that links to a folder is skipped instead of crashing the report', (t) => {
  const dir = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  mkdirSync(join(dir, 'docs'));
  symlinkSync('docs', join(dir, 'CLAUDE.md'));
  const plain = project(t, { 'AGENTS.md': `${GENERATED}\n${DEPLOY}` });
  assert.equal(projectRules(dir).total, projectRules(plain).total);
  assert.match(projectRulesReport(dir)[0], /^project rules: \d+ tokens/);
});
