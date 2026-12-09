// Loaded with `node --import` in test/stale-audits.test.mjs: answers fetch from a scenario file
// instead of the network. The scenario maps a URL prefix to the JSON to return; the longest
// matching prefix wins, and a URL with no match gets a 404. The answer `{"$hang": true}` never
// comes. A URL with a `skills=` parameter gets only the skills it names, as skills.sh's audit
// summary does.
import { readFileSync } from 'node:fs';

const scenario = JSON.parse(readFileSync(process.env.STALE_AUDITS_SCENARIO, 'utf8'));
const prefixes = Object.keys(scenario).sort((a, b) => b.length - a.length);

globalThis.fetch = async (url, options = {}) => {
  const prefix = prefixes.find((p) => String(url).startsWith(p));
  if (prefix === undefined) return new Response('not found', { status: 404 });
  let answer = scenario[prefix];
  if (answer?.$hang) {
    // Never answers. A held timer keeps the process alive, as an open socket does, until the
    // request's abort signal fires. Like the real fetch, an aborted signal rejects at once.
    if (options.signal?.aborted) throw options.signal.reason;
    return new Promise((_, reject) => {
      const socket = setInterval(() => {}, 1000);
      options.signal?.addEventListener('abort', () => {
        clearInterval(socket);
        reject(options.signal.reason);
      });
    });
  }
  const named = new URL(String(url)).searchParams.get('skills');
  if (named !== null) answer = Object.fromEntries(named.split(',').filter((skill) => skill in answer).map((skill) => [skill, answer[skill]]));
  return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } });
};
