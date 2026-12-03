import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sessionCost } from '../scripts/session-cost.mjs';

const { profiles } = JSON.parse(readFileSync(new URL('../skills.json', import.meta.url), 'utf8'));
const budgets = {
  core: 4550,
  web: 4700,
  motion: 4700,
  cli: 4550,
  mobile: 4550,
  swift: 4550,
};

for (const profile of Object.keys(profiles)) {
  test(`${profile} stays within its session cost budget`, () => {
    const { total } = sessionCost(profile);
    const budget = budgets[profile];
    assert.ok(total <= budget, `${profile}: ${total} tokens exceeds the budget of ${budget}`);
  });
}
