import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DESCRIPTIONS_FILE, skillEntry, userInvokedRefs } from '../bin/cli.mjs';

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
