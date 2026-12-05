import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sessionCost } from '../scripts/session-cost.mjs';

const { profiles } = JSON.parse(readFileSync(new URL('../skills.json', import.meta.url), 'utf8'));
const budgets = {
  core: 4750,
  web: 4900,
  motion: 4900,
  cli: 4750,
  mobile: 4750,
  swift: 4750,
};

for (const profile of Object.keys(profiles)) {
  test(`${profile} stays within its session cost budget`, () => {
    const { total } = sessionCost(profile);
    const budget = budgets[profile];
    assert.ok(total <= budget, `${profile}: ${total} tokens exceeds the budget of ${budget}`);
  });
}
