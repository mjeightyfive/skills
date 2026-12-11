import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const CODEX = {
  limitId: 'codex',
  primary: { usedPercent: 12.5, windowDurationMins: 300, resetsAt: 1796929200 },
  secondary: { usedPercent: 3, windowDurationMins: 10080, resetsAt: 1797415200 },
  planType: 'plus',
  rateLimitReachedType: null,
};
const PREMIUM = {
  limitId: 'premium', primary: null, secondary: null, planType: 'plus', rateLimitReachedType: null,
};

const replies = {
  plus: {
    result: {
      accountId: 'fixture-account-id',
      rateLimits: { ...CODEX, limitId: 'top-level', primary: { ...CODEX.primary, usedPercent: 99 } },
      rateLimitsByLimitId: { codex: CODEX, premium: PREMIUM },
    },
  },
  'top-level-only': { result: { accountId: 'fixture-account-id', rateLimits: CODEX } },
  reached: {
    result: {
      rateLimits: { ...CODEX, primary: { ...CODEX.primary, usedPercent: 100 }, rateLimitReachedType: 'primary' },
    },
  },
  'premium-only': { result: { rateLimits: PREMIUM } },
  empty: {},
  error: { error: { code: -32000, message: 'not signed in' } },
};

const caseName = process.argv[2];
if (caseName === 'exits') process.exit(0);
if (caseName === 'silent') {
  // The tests read this to check that the server was stopped.
  writeFileSync(join(process.env.HOME, 'server.pid'), String(process.pid));
  setInterval(() => {}, 1000);
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }

  if (message?.id === 1) {
    console.log(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }));
  } else if (message?.id === 2 && Object.hasOwn(replies, caseName)) {
    console.log(JSON.stringify({ jsonrpc: '2.0', id: 2, ...replies[caseName] }));
  }
});
