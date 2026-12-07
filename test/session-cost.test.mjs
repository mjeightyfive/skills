import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sessionCost } from '../scripts/session-cost.mjs';

const { profiles } = JSON.parse(readFileSync(new URL('../skills.json', import.meta.url), 'utf8'));
const budgets = {
  core: 4940,
  web: 5090,
  motion: 5090,
  cli: 4940,
  mobile: 4940,
  swift: 4940,
};

for (const profile of Object.keys(profiles)) {
  test(`${profile} stays within its session cost budget`, () => {
    const { total } = sessionCost(profile);
    const budget = budgets[profile];
    assert.ok(total <= budget, `${profile}: ${total} tokens exceeds the budget of ${budget}`);
  });
}
