import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sessionCost } from '../scripts/session-cost.mjs';

const { profiles } = JSON.parse(readFileSync(new URL('../skills.json', import.meta.url), 'utf8'));
// Re-based on 2026-12-07 for the measure that counts what Claude Code loads: the whole
// AGENTS.md, every skill the model may invoke, and 3 characters per token. Web and motion
// lowered by 420 and 2,120 when skills.json marked rarely needed upstream skills user-invoked.
// Every profile lowered by about 1,120 when the estimate rules moved into the scope skill's reference,
// and by 440 to 500 when routing entries about skills the model cannot invoke were cut.
// Every profile lowered by about 100 when plain-english took over vercel/writing-guidelines.
// Every profile raised by 40 for the 100-character secret-scan line in the printed commit block.
// Core and cli lowered by 30 when a routing line that names no installed skill was left out.
// Every profile lowered by 140 when the fresh-review rules moved into the drive skill's reference.
// Every profile raised by 60 for the description of check-links, a user-level skill the model invokes.
// Every profile raised by 40 on 2026-12-14 for the rule that passes prose as a file or heredoc.
// Every profile raised by 150 on 2026-12-18 for the rule that hand steps name only confirmed controls.
// Every profile raised by 130 on 2026-12-18 for the rule that a Needs you decision uses the author's own words.
const budgets = {
  core: 6080,
  web: 6760,
  motion: 6920,
  cli: 6080,
  mobile: 6390,
  swift: 6270,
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

test('a skill the manifest makes user-invoked adds no description tokens', () => {
  const readSkill = (name) => frontMatter(name, 'disable-model-invocation: true\n');
  const options = { snapshot: allUpstream(300), readSkill };
  const counted = sessionCost('motion', { ...options, userInvoked: [] });
  const hidden = sessionCost('motion', { ...options, userInvoked: ['emil/gestures', 'vercel/vercel-optimize'] });
  assert.equal(counted.descriptions - hidden.descriptions, 200);
  assert.equal(counted.listed - hidden.listed, 2);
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
    /karpathy\/karpathy-guidelines[\s\S]*skills-setup descriptions/,
  );
});

test('the unmarked Non-negotiable section of AGENTS.md is counted', () => {
  const section = template.match(/^## Non-negotiable\n[\s\S]*?(?=^<!-- |^## )/m)[0];
  const without = template.replace(section, '');
  const full = sessionCost('core', { template }).agentsMd;
  const cut = sessionCost('core', { template: without }).agentsMd;
  assert.ok(full - cut >= Math.floor(section.length / 3), `${full} - ${cut} does not cover ${section.length} characters`);
});
