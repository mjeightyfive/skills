import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, recordedProfile, routingBlock } from '../bin/cli.mjs';

const own = 'mjeightyfive/skills';
const lock = {
  improve: { source: own },
  orchestrate: { source: own },
  animate: { source: 'emilkowalski/skills' },
  'vercel-react-best-practices': { source: 'vercel-labs/agent-skills' },
  'hand-picked': { source: 'someone/else' },
};

test('a renamed own skill is installed under its new name and removed under its old one', () => {
  const { add, remove } = reconcile(lock, ['mine/improve', 'mine/scope', 'emil/animate'], own);
  assert.deepEqual(add, ['mine/scope']);
  assert.deepEqual(remove, ['orchestrate']);
});

test('a skill the profile lists under a mapped install name is already installed', () => {
  const { add } = reconcile(lock, ['vercel/react-best-practices'], own);
  assert.deepEqual(add, []);
});

test('skills from other sources stay, even when the profile does not list them', () => {
  const { remove } = reconcile(lock, ['mine/improve', 'mine/orchestrate'], own);
  assert.deepEqual(remove, []);
});

test('update reads the profile the generated block records', () => {
  assert.equal(recordedProfile('# Agent instructions\n\n## Installed skills\n\nProfile `cli`. Generated from the skills manifest.\n'), 'cli');
  assert.equal(recordedProfile('# Agent instructions\n\nNo generated block yet.\n'), null);
});

test('the profile the routing block writes is the one update reads back', () => {
  assert.equal(recordedProfile(routingBlock('cli')), 'cli');
});

test('a missing skill whose folder is already on disk is skipped, not overwritten', () => {
  const { add, skipped } = reconcile(lock, ['mine/improve', 'mine/explore'], own, new Set(['explore']));
  assert.deepEqual(add, []);
  assert.deepEqual(skipped, ['explore']);
});
