import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

// Claude Code matches a Bash rule against the whole command text, line breaks included.
// `*` matches any run of characters. `:*` at the end means ` *`, and a trailing ` *` that is
// the rule's only wildcard also matches the bare command.
function matches(rules, command) {
  return rules.some((rule) => {
    let body = rule.match(/^Bash\((.*)\)$/s)?.[1];
    if (body === undefined) return false;
    if (body.endsWith(':*')) body = `${body.slice(0, -2)} *`;
    const parts = body.split('*');
    if (parts.length === 2 && parts[1] === '' && parts[0].endsWith(' ') && command === parts[0].slice(0, -1)) return true;
    const pattern = parts.map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${pattern}$`, 's').test(command);
  });
}

// The same git command written after global options, as an agent might write it.
const optionForms = (command) => [
  `git -C /repo ${command}`,
  `git -C /repo ${command} --quiet`,
  `git -c color.ui=never ${command}`,
  `git --git-dir=/repo/.git --work-tree=/repo ${command} x`,
  `git --no-pager ${command}`,
  `git -C /repo ${command} -m "$(cat <<'EOF'\nmessage\nEOF\n)"`,
];

test('seeded Claude Code settings also catch a git command they deny or ask about when it follows a global option such as -C or -c', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skills-seed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});

  seedTemplate(dir);

  const settings = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
  const { deny, allow, ask } = settings.permissions;
  const plainGit = (rules) => rules.map((rule) => rule.match(/^Bash\(git ([^*]+):\*\)$/)?.[1]).filter(Boolean);

  const denied = plainGit(deny);
  assert.ok(denied.includes('commit') && denied.includes('push --force'), 'settings deny no plain git command or force push');
  for (const command of denied) {
    for (const form of optionForms(command)) assert.ok(matches(deny, form), `settings deny git ${command} but not ${form}`);
  }
  const asked = plainGit(ask);
  assert.ok(asked.includes('push'), 'settings ask before no plain git command');
  for (const command of asked) {
    for (const form of optionForms(command)) assert.ok(matches(ask, form), `settings ask before git ${command} but not before ${form}`);
    assert.ok(!matches(deny, `git -C /repo ${command} origin main`), `git -C /repo ${command} is denied, so the author's yes cannot run it`);
  }
  for (const rule of ask.filter((r) => r.endsWith(':*)'))) {
    const command = `${rule.slice('Bash('.length, -':*)'.length)} x`;
    assert.ok(!matches(deny, command), `${command} should ask, but a deny rule matches it, so the author's yes cannot run it`);
  }

  const readOnly = ['git -C /repo status', 'git -C /repo diff --stat', 'git --no-pager log -1',
    'git -C /repo merge-base HEAD main', 'git -C addons/theme status', 'git --no-pager log -- commitlint.config.js',
    ...denied.flatMap((command) => [`git log --grep ${command}`, `git log --grep ${command} --oneline`])];
  for (const command of readOnly) assert.ok(!matches(deny, command), `${command} only reads, but a deny rule matches it`);

  const otherWrites = ['stage', 'mv', 'update-index', 'read-tree', 'update-ref', 'symbolic-ref', 'commit-tree',
    'filter-branch', 'replace', 'am'];
  for (const command of otherWrites) {
    for (const form of [`git ${command}`, `git ${command} x`, ...optionForms(command)]) {
      assert.ok(matches(deny, form), `${form} stages, commits, moves a ref or rewrites history, but no deny rule matches it`);
    }
  }
  const forcePushes = ['git push origin main --force', 'git push -u origin HEAD -f', 'git push origin main -f --quiet',
    'git push origin main --force-with-lease', 'git push origin main --force-with-lease=main:abc123',
    'git push origin main --force-if-includes', 'git push origin main --delete', 'git push origin -d main',
    'git push -d origin main', 'git -C /repo push -d origin main',
    'git push origin main --mirror', 'git push origin +main', 'git push origin +HEAD:main',
    'git -C /repo push origin main --force', 'git -C /repo push -u origin HEAD -f', 'git -C /repo push origin +main'];
  for (const command of forcePushes) assert.ok(matches(deny, command), `${command} forces or deletes, but no deny rule matches it`);
  const plainPushes = ['git push', 'git push origin main', 'git push -u origin HEAD', 'git push --set-upstream origin feature-x',
    'git push origin main --follow-tags', 'git -C /repo push -u origin HEAD', 'git push origin release-d'];
  for (const command of plainPushes) assert.ok(!matches(deny, command), `${command} should ask, but a deny rule matches it`);

  const wrapperRules = [...deny, ...allow, ...ask].filter((rule) => /^Bash\((\S*\/)?(env|command)\b/.test(rule));
  assert.deepEqual(wrapperRules, [], 'Claude Code already denies git run through env or command, so a rule for them only adds noise');
  assert.ok(settings.sandbox?.filesystem?.denyWrite?.includes('./.git'), 'when the sandbox is on, no command form may write to .git');
});
