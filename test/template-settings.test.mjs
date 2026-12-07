// A rule added to the template later reaches a project that already has `.claude/settings.json`:
// `init` and `update` add the template's missing deny, ask and sandbox write rules to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedTemplate, syncTemplateSettings, writeSkillOverrides } from '../bin/cli.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, '../bin/cli.mjs');
const template = JSON.parse(readFileSync(resolve(HERE, '../template/claude/settings.json'), 'utf8'));
const { deny: templateDeny, ask: templateAsk, allow: templateAllow } = template.permissions;
const templateDenyWrite = template.sandbox.filesystem.denyWrite;

function consumer(t, settings) {
  const dir = mkdtempSync(join(tmpdir(), 'template-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (settings !== undefined) {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'settings.json'), typeof settings === 'string' ? settings : `${JSON.stringify(settings, null, 2)}\n`);
  }
  return dir;
}

const settingsOf = (dir) => JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));

test('init adds every template deny, ask and sandbox write rule an existing settings file lacks', (t) => {
  t.mock.method(console, 'log', () => {});
  const dir = consumer(t, { permissions: { deny: ['Bash(git commit:*)'], ask: ['Bash(git push:*)'] } });

  seedTemplate(dir);

  const settings = settingsOf(dir);
  for (const rule of templateDeny) assert.ok(settings.permissions.deny.includes(rule), `deny lacks ${rule}`);
  for (const rule of templateAsk) assert.ok(settings.permissions.ask.includes(rule), `ask lacks ${rule}`);
  assert.deepEqual(settings.sandbox?.filesystem?.denyWrite, templateDenyWrite);
  assert.equal(settings.permissions.deny.length, templateDeny.length, 'a rule the project had is listed twice');
});

test('the project keeps its own entries in their order, its other keys, and no template allow rule is added', (t) => {
  const own = {
    $schema: 'https://json.schemastore.org/claude-code-settings.json',
    env: { NODE_ENV: 'test' },
    permissions: {
      allow: ['Bash(npm test:*)'],
      deny: ['Bash(npm publish:*)', 'Bash(git commit:*)', 'Bash(npm publish:*)'],
      defaultMode: 'default',
    },
    skillOverrides: { 'some-skill': 'user-invocable-only' },
    sandbox: { enabled: false, filesystem: { denyWrite: ['./secrets'], allowWrite: ['./tmp'] } },
  };
  const dir = consumer(t, own);

  syncTemplateSettings(dir);

  const settings = settingsOf(dir);
  assert.deepEqual(Object.keys(settings), Object.keys(own), 'top-level keys moved');
  assert.deepEqual(Object.keys(settings.permissions), ['allow', 'deny', 'defaultMode', 'ask']);
  assert.deepEqual(settings.permissions.deny.slice(0, 3), own.permissions.deny, 'the project\'s own deny rules moved or changed');
  assert.ok(settings.permissions.deny.length > own.permissions.deny.length, 'no template deny rule was added');
  assert.deepEqual(settings.permissions.allow, own.permissions.allow, `template allow rules such as ${templateAllow[0]} were added`);
  assert.equal(settings.permissions.defaultMode, 'default');
  assert.deepEqual(settings.env, own.env);
  assert.deepEqual(settings.skillOverrides, own.skillOverrides);
  assert.deepEqual(settings.sandbox, { enabled: false, filesystem: { denyWrite: ['./secrets', ...templateDenyWrite], allowWrite: ['./tmp'] } });
});

test('a second run adds nothing and leaves the file byte-identical', (t) => {
  const dir = consumer(t, { permissions: { deny: ['Bash(git commit:*)'] } });
  const file = join(dir, '.claude', 'settings.json');

  const first = syncTemplateSettings(dir);
  const written = readFileSync(file, 'utf8');
  const second = syncTemplateSettings(dir);

  assert.ok(first.added.length > 0, 'the first run added nothing');
  assert.deepEqual(second.added, []);
  assert.equal(readFileSync(file, 'utf8'), written);
});

test('a file that already has every template rule is left byte-identical, whatever its layout', (t) => {
  const text = `${JSON.stringify({ ...template, model: 'opus' })}\n`;
  const dir = consumer(t, text);

  assert.deepEqual(syncTemplateSettings(dir).added, []);
  assert.equal(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'), text);
});

test('a settings file that is not valid JSON, holds no object, or holds a list of the wrong type stops the merge and is left untouched', (t) => {
  for (const [text, message] of [
    ['{ "permissions": ', /\.claude\/settings\.json is not valid JSON, so the template rules were not added/],
    ['null\n', /\.claude\/settings\.json holds no object, so the template rules were not added/],
    [`${JSON.stringify({ permissions: { deny: 'Bash(git commit:*)' } })}\n`, /\.claude\/settings\.json has a permissions\.deny that is not a list/],
    [`${JSON.stringify({ sandbox: ['./.git'] })}\n`, /\.claude\/settings\.json has a sandbox that is not an object/],
  ]) {
    const dir = consumer(t, text);
    assert.throws(() => syncTemplateSettings(dir), message);
    assert.equal(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'), text);
  }
});

test('a settings file that holds null is reported by the skillOverrides writer too, not taken as missing', (t) => {
  const dir = consumer(t, 'null\n');

  assert.throws(() => writeSkillOverrides('web', dir), /\.claude\/settings\.json holds no object/);
  assert.equal(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'), 'null\n');
});

test('a template ask rule the project denies stays denied, and the result says so', (t) => {
  const dir = consumer(t, { permissions: { deny: ['Bash(git push:*)'] } });

  const { kept } = syncTemplateSettings(dir);

  const { deny, ask } = settingsOf(dir).permissions;
  assert.ok(deny.includes('Bash(git push:*)'));
  assert.ok(!ask.includes('Bash(git push:*)'), 'the rule is now under both deny and ask');
  assert.ok(ask.includes('Bash(gh pr create:*)'), 'the other ask rules were not added');
  assert.deepEqual(kept, [{ entry: 'Bash(git push:*)', template: 'ask', project: 'deny' }]);
});

test('a template sandbox write rule for a path the project allows writes to is left out, and the result says so', (t) => {
  const dir = consumer(t, { sandbox: { enabled: true, filesystem: { allowWrite: templateDenyWrite } } });

  const { kept } = syncTemplateSettings(dir);

  const { filesystem } = settingsOf(dir).sandbox;
  assert.equal(filesystem.denyWrite, undefined, 'a path is now under both allowWrite and denyWrite');
  assert.deepEqual(filesystem.allowWrite, templateDenyWrite);
  assert.deepEqual(kept, templateDenyWrite.map((entry) => ({ entry, template: 'denyWrite', project: 'allowWrite' })));
});

test('without a settings file, the update path writes none', (t) => {
  const dir = consumer(t);

  assert.deepEqual(syncTemplateSettings(dir), { missing: true });
  assert.equal(existsSync(join(dir, '.claude', 'settings.json')), false);
});

// Run `skills-setup update` with a stand-in `npx` that does nothing, so no network is used.
function update(dir, profile) {
  const bin = join(dir, 'fake-bin');
  if (!existsSync(bin)) {
    mkdirSync(bin);
    writeFileSync(join(bin, 'npx'), '#!/bin/sh\nexit 0\n');
    chmodSync(join(bin, 'npx'), 0o755);
  }
  return spawnSync(process.execPath, [CLI, 'update', '--profile', profile], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
}

test('update without a settings file: a profile with nothing to hide leaves it missing, and one that writes skillOverrides gets the rules in the same run', (t) => {
  const plain = consumer(t);
  assert.equal(update(plain, 'core').status, 0);
  assert.equal(existsSync(join(plain, '.claude', 'settings.json')), false);

  const hiding = consumer(t);
  const file = join(hiding, '.claude', 'settings.json');
  assert.equal(update(hiding, 'web').status, 0);
  const first = readFileSync(file, 'utf8');
  const settings = JSON.parse(first);
  assert.ok(Object.keys(settings.skillOverrides ?? {}).length > 0, 'the web profile wrote no skillOverrides');
  assert.equal(settings.permissions?.deny?.length, templateDeny.length, 'the new file did not get the template rules');

  const second = update(hiding, 'web');
  assert.equal(second.status, 0);
  assert.equal(readFileSync(file, 'utf8'), first, 'the second update changed the file');
  assert.match(second.stdout, /\.claude\/settings\.json .*has every template rule/);
});

test('skills-setup update adds the missing rules and prints one line saying how many', (t) => {
  const dir = consumer(t, { permissions: { deny: ['Bash(git commit:*)'] } });

  const run = update(dir, 'core');

  assert.equal(run.status, 0, run.stderr);
  const lines = run.stdout.split('\n').filter((line) => line.includes('.claude/settings.json'));
  assert.equal(lines.length, 1, `expected one settings line, got:\n${lines.join('\n')}`);
  assert.match(lines[0], new RegExp(`${templateDeny.length - 1} deny, ${templateAsk.length} ask and ${templateDenyWrite.length} sandbox denyWrite rules added from the template`));
  assert.equal(settingsOf(dir).permissions.deny.length, templateDeny.length);
});
