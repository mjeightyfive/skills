import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sessionCost } from '../scripts/session-cost.mjs';

const { profiles } = JSON.parse(readFileSync(new URL('../skills.json', import.meta.url), 'utf8'));
// Re-based on 2026-12-07 for the measure that counts what Claude Code loads: the whole
// AGENTS.md, every skill the model may invoke, and 3 characters per token.
const budgets = {
  core: 7360,
  web: 8470,
  motion: 10360,
  cli: 7360,
  mobile: 7650,
  swift: 7530,
};

for (const profile of Object.keys(profiles)) {
  test(`${profile} stays within its session cost budget`, () => {
    const { total } = sessionCost(profile);
    const budget = budgets[profile];
    assert.ok(total <= budget, `${profile}: ${total} tokens exceeds the budget of ${budget}`);
  });
}

const template = readFileSync(new URL('../template/AGENTS.md', import.meta.url), 'utf8');
const frontMatter = (name, extra = '') =>
  `---\nname: ${name}\ndescription: "${'A description long enough to count. '.repeat(10)}"\n${extra}---\n\nBody.\n`;
const allUpstream = (chars) => new Proxy({}, { get: () => ({ chars, invocable: true }) });

test('an own skill that only the user can invoke adds no description tokens', () => {
  const options = { snapshot: allUpstream(0) };
  const listed = sessionCost('core', { ...options, readSkill: (name) => frontMatter(name) });
  const hidden = sessionCost('core', { ...options, readSkill: (name) => frontMatter(name, 'disable-model-invocation: true\n') });
  assert.ok(listed.descriptions > 0, 'own skills without the flag are counted');
  assert.equal(hidden.descriptions, 0);
});

test('a skill list entry counts at most 1,536 characters, as Claude Code caps it', () => {
  const readSkill = (name) => frontMatter(name, 'disable-model-invocation: true\n');
  const short = sessionCost('core', { snapshot: allUpstream(300), readSkill }).descriptions;
  const long = sessionCost('core', { snapshot: allUpstream(300000), readSkill }).descriptions;
  assert.equal(long, (short / 100) * 512);
});

test('a profile skill missing from the snapshot names the command that refreshes it', () => {
  assert.throws(
    () => sessionCost('core', { snapshot: {} }),
    /vercel\/writing-guidelines[\s\S]*skills-setup descriptions/,
  );
});

test('the unmarked Non-negotiable section of AGENTS.md is counted', () => {
  const section = template.match(/^## Non-negotiable\n[\s\S]*?(?=^<!-- |^## )/m)[0];
  const without = template.replace(section, '');
  const full = sessionCost('core', { template }).agentsMd;
  const cut = sessionCost('core', { template: without }).agentsMd;
  assert.ok(full - cut >= Math.floor(section.length / 3), `${full} - ${cut} does not cover ${section.length} characters`);
});
