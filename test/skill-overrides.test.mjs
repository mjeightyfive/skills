// A skill the manifest marks user-invoked is hidden from Claude Code's skill list through the
// consumer's `.claude/settings.json`, so `npx skills update` cannot undo it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveProfile, skillOverrides, writeSkillOverrides } from '../bin/cli.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../skills.json');
const snapshot = read('../data/skill-descriptions.json').skills;
const HIDDEN = 'user-invocable-only';

function consumer(settings) {
  const dir = mkdtempSync(join(tmpdir(), 'skill-overrides-'));
  if (settings !== undefined) {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'settings.json'), settings);
  }
  return dir;
}

test('a skill the profile makes user-invoked is hidden under the name it installs as', () => {
  const web = skillOverrides({}, 'web');
  assert.equal(web['vercel-react-view-transitions'], HIDDEN);
  assert.equal(web['vercel-optimize'], HIDDEN);
  assert.equal(web['vercel-react-best-practices'], undefined);
  assert.equal(web.gestures, undefined, 'a motion skill is not installed by web');
  const motion = skillOverrides({}, 'motion');
  assert.equal(motion.gestures, HIDDEN);
  assert.equal(motion.animate, undefined);
});

test('off on a marked skill stays, and entries for unmarked or undeclared skills stay', () => {
  const next = skillOverrides({ 'my-own': 'off', 'vercel-optimize': 'off', 'better-ui': 'name-only' }, 'web');
  assert.equal(next['my-own'], 'off');
  assert.equal(next['vercel-optimize'], 'off', 'off already hides more than user-invocable-only');
  assert.equal(next['better-ui'], 'name-only');
});

test('a marked skill set to name-only is hidden, as the manifest decides', () => {
  const next = skillOverrides({ 'vercel-optimize': 'name-only' }, 'web');
  assert.equal(next['vercel-optimize'], HIDDEN);
});

test('the manifest value goes from a declared skill it no longer marks or installs', () => {
  const next = skillOverrides({
    gestures: HIDDEN,
    'vercel-react-best-practices': HIDDEN,
    'not-in-the-manifest': HIDDEN,
  }, 'web');
  assert.equal(next.gestures, undefined);
  assert.equal(next['vercel-react-best-practices'], undefined);
  assert.equal(next['not-in-the-manifest'], HIDDEN);
});

test('a profile with nothing marked writes no settings file', () => {
  const dir = consumer();
  try {
    assert.deepEqual(skillOverrides({}, 'core'), {});
    assert.equal(writeSkillOverrides('core', dir), false);
    assert.equal(existsSync(join(dir, '.claude', 'settings.json')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the settings file keeps its other keys, and a second run leaves it byte-identical', () => {
  const deny = ['Bash(git commit:*)'];
  const dir = consumer(`${JSON.stringify({ permissions: { deny } }, null, 2)}\n`);
  const file = join(dir, '.claude', 'settings.json');
  try {
    assert.equal(writeSkillOverrides('web', dir), true);
    const first = readFileSync(file, 'utf8');
    const settings = JSON.parse(first);
    assert.deepEqual(settings.permissions.deny, deny);
    assert.equal(settings.skillOverrides['vercel-optimize'], HIDDEN);
    assert.equal(writeSkillOverrides('web', dir), false);
    assert.equal(readFileSync(file, 'utf8'), first);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('moving to a profile with nothing marked removes the key the manifest wrote', () => {
  const dir = consumer(`${JSON.stringify({ skillOverrides: { 'vercel-optimize': HIDDEN } }, null, 2)}\n`);
  const file = join(dir, '.claude', 'settings.json');
  try {
    assert.equal(writeSkillOverrides('cli', dir), true);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), {});
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a settings file that is not valid JSON is reported and left untouched', () => {
  const broken = '{ "permissions": ';
  const dir = consumer(broken);
  const file = join(dir, '.claude', 'settings.json');
  try {
    assert.throws(() => writeSkillOverrides('web', dir), /\.claude\/settings\.json is not valid JSON/);
    assert.equal(readFileSync(file, 'utf8'), broken);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a skillOverrides that is not an object is reported and left untouched', () => {
  for (const value of [['x'], 'off']) {
    const text = `${JSON.stringify({ skillOverrides: value }, null, 2)}\n`;
    const dir = consumer(text);
    const file = join(dir, '.claude', 'settings.json');
    try {
      assert.throws(() => writeSkillOverrides('core', dir), /skillOverrides that is not an object/);
      assert.equal(readFileSync(file, 'utf8'), text);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('a settings file that starts with a byte-order mark is read', () => {
  const dir = consumer(`\uFEFF${JSON.stringify({ permissions: { deny: [] } })}\n`);
  try {
    assert.equal(writeSkillOverrides('web', dir), true);
    const settings = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
    assert.equal(settings.skillOverrides['vercel-optimize'], HIDDEN);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every user-invoked skill has a reason, is installed, is upstream, and would be listed', () => {
  const installed = new Set(Object.keys(manifest.profiles).flatMap((name) => resolveProfile(name)));
  const wrong = Object.entries(manifest.userInvoked ?? {}).flatMap(([ref, { reason } = {}]) => [
    ...(reason ? [] : [`${ref}: give a reason`]),
    ...(installed.has(ref) ? [] : [`${ref}: no profile installs it`]),
    ...(ref.startsWith('mine/') ? [`${ref}: set disable-model-invocation in its own SKILL.md instead`] : []),
    ...(ref.startsWith('mine/') || snapshot[ref]?.invocable ? [] : [`${ref}: not listed anyway, so marking it saves nothing`]),
  ]);
  assert.deepEqual(wrong, []);
  assert.ok(Object.keys(manifest.userInvoked ?? {}).length > 0, 'skills.json marks no skill user-invoked');
});
