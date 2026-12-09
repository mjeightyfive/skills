import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DESCRIPTIONS_FILE, resolveProfile, routingBlock, skillEntry, userInvokedRefs } from '../bin/cli.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../skills.json'));
const snapshot = JSON.parse(read(`../${DESCRIPTIONS_FILE}`)).skills;
const userInvoked = new Set(userInvokedRefs());

/** Whether the model can invoke a skill on its own, or null when nothing records it. */
function invocable(ref) {
  if (userInvoked.has(ref)) return false;
  const [source, name] = ref.split('/');
  if (source === 'mine') {
    const path = new URL(`../skills/${name}/SKILL.md`, import.meta.url);
    return existsSync(path) ? skillEntry(readFileSync(path, 'utf8')).invocable : null;
  }
  return snapshot[ref]?.invocable ?? null;
}

const declared = new Set([
  ...Object.values(manifest.profiles).flatMap((profile) => profile.skills),
  ...(manifest.global?.skills ?? []),
]);
const skillRefs = (text) => (text.match(/\b[a-z][\w-]*\/[\w-]+/g) ?? []).filter((ref) => declared.has(ref));

// skillRefs drops refs that no profile declares, so a misspelled or renamed skill would pass
// every check below. A ref whose source is in the manifest must name a declared skill.
test('every skill a routing entry names from a known source is declared in a profile', () => {
  const undeclared = manifest.routing.flatMap(({ domain, rule }) => (rule.match(/\b[a-z][\w-]*\/[\w-]+/g) ?? [])
    .filter((ref) => Object.hasOwn(manifest.sources, ref.split('/')[0]) && !declared.has(ref))
    .map((ref) => `routing entry "${domain}" names ${ref}, which no profile or global list declares`));
  assert.deepEqual(undeclared, []);
});

test('every skill a routing entry names records whether the model can invoke it', () => {
  for (const { domain, rule } of manifest.routing) {
    for (const ref of skillRefs(rule)) {
      assert.notEqual(invocable(ref), null, `routing entry "${domain}" names ${ref}, which has no SKILL.md here and no entry in ${DESCRIPTIONS_FILE}. Run \`skills-setup descriptions\`.`);
    }
  }
});

// A routing line is read on every request. One about a skill only the author can start changes nothing.
test('no routing sentence names only skills the model cannot invoke', () => {
  for (const { domain, rule } of manifest.routing) {
    for (const sentence of rule.split(/(?<=\.)\s+/)) {
      const refs = skillRefs(sentence);
      if (!refs.length || refs.some((ref) => invocable(ref))) continue;
      assert.fail(`routing entry "${domain}" says "${sentence}", but the model cannot invoke ${refs.join(' or ')}. Remove that sentence from skills.json, or the whole entry when nothing else in it is needed.`);
    }
  }
});

test('every routing line names an installed skill or comes from an owner with a skill in the profile', () => {
  for (const profile of Object.keys(manifest.profiles)) {
    const refs = new Set(resolveProfile(profile));
    for (const line of routingBlock(profile).split('\n').filter((l) => l.startsWith('- **'))) {
      const rule = manifest.routing.find((r) => line.startsWith(`- **${r.domain}**`));
      const ownerInstalled = [...refs].some((ref) => ref.startsWith(`${rule.owner}/`));
      const namesInstalled = (line.match(/\b[a-z][\w-]*\/[\w-]+/g) ?? []).some((ref) => refs.has(ref));
      assert.ok(ownerInstalled || namesInstalled, `${profile} routes ${rule.domain}, but installs no ${rule.owner} skill and the line names no installed skill`);
    }
  }
  assert.ok(!routingBlock('core').includes('**motion and animation**'), 'core installs no motion skill, but routes motion');
  assert.match(routingBlock('web'), /\*\*motion and animation\*\*.*jakub\/better-ui is installed for static polish only/, 'web lost the better-ui instruction');
  assert.ok(routingBlock('motion').includes('**motion and animation**'), 'the motion profile lost its motion line');
});
