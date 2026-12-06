import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedTemplate } from '../bin/cli.mjs';

test('init seeds the policy files for Claude Code and Cursor', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skills-seed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});

  seedTemplate(dir);

  for (const file of ['AGENTS.md', '.claude/settings.json', '.cursor/rules/engineering-policy.mdc']) {
    assert.ok(existsSync(join(dir, file)), `${file} was not written`);
  }
  const deny = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8')).permissions.deny;
  assert.ok(deny.includes('Bash(git commit:*)'));
});

test('seeded Claude Code settings block what AGENTS.md never runs, ask before a push or a pull request, and block a force push', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skills-seed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});

  seedTemplate(dir);

  const { deny, ask } = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8')).permissions;
  const agents = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  const never = agents.match(/never history\.\*\*[^:]*:([^.]*)\./)?.[1] ?? '';
  const commands = [...never.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]);
  assert.ok(commands.length >= 10, `AGENTS.md item 2 lists ${commands.length} git commands`);
  for (const command of commands) {
    assert.ok(deny.includes(`Bash(git ${command}:*)`), `AGENTS.md never runs git ${command}, but settings do not deny it`);
  }
  for (const rule of ['Bash(git push:*)', 'Bash(gh pr create:*)']) {
    assert.ok(ask.includes(rule), `${rule} should ask, as AGENTS.md item 3 says`);
    assert.ok(!deny.includes(rule), `${rule} is denied, so the author's yes cannot run it`);
  }
  assert.ok(deny.includes('Bash(git push --force:*)'), 'a force push should stay denied, as AGENTS.md item 3 says');
});

test('seeding leaves an existing .claude/settings.json alone', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skills-seed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});

  seedTemplate(dir);
  const settings = join(dir, '.claude/settings.json');
  writeFileSync(settings, '{}\n');
  seedTemplate(dir);

  assert.equal(readFileSync(settings, 'utf8'), '{}\n');
});
