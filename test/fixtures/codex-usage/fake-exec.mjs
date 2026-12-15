#!/usr/bin/env node
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { CODEX_HOME: home, SCENARIO: scenario } = process.env;
assert.equal(process.cwd(), realpathSync(join(process.env.HOME, 'repo')));
assert.equal(process.env.PATH, join(process.env.HOME, 'bin'));
const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  json: { type: 'boolean' }, m: { type: 'string' }, c: { type: 'string', multiple: true },
  C: { type: 'string' }, s: { type: 'string' }, o: { type: 'string' },
} });
assert.equal(values.json, true);
const resume = positionals[1] === 'resume';
const thread = resume ? positionals[2] : 'original';
assert.deepEqual(positionals, resume ? ['exec', 'resume', thread, '-'] : ['exec', '-']);
const config = Object.fromEntries(values.c.map(setting => setting.split('=')));
const folder = join(home, 'sessions/2026/01/01');
mkdirSync(folder, { recursive: true });
const session = join(folder, 'rollout-' + thread + '.jsonl');
assert.equal(existsSync(session), resume);
const line = data => JSON.stringify(data) + '\n';
const record = (type, payload) => appendFileSync(session, line({ type, payload }));
const emit = data => process.stdout.write(line(data));
if (!resume) record('session_meta', { id: thread });
const turn_id = resume ? 'turn-' + readFileSync(session, 'utf8').split('"task_started"').length : 'turn-1';
const event = (type, fields) => record('event_msg', { type, turn_id, ...fields });
appendFileSync(join(home, 'inputs'), line({ thread, turn_id, input: readFileSync(0, 'base64') }));
event('task_started');
const write = { access: 'write', path: { type: 'path', path: values.C } };
record('turn_context', {
  turn_id, cwd: values.C, approval_policy: config.approval_policy,
  model: scenario === 'model' ? 'other' : values.m,
  effort: scenario === 'effort' ? 'low' : config.model_reasoning_effort,
  sandbox_policy: { type: scenario === 'sandbox' ? 'read-only' : values.s },
  file_system_sandbox_policy: { kind: 'restricted', entries: values.s === 'read-only' ? [] : [write] },
});

if (scenario === 'live') {
  const guard = setTimeout(() => process.exit(1), 15000);
  process.once('SIGUSR2', () => { clearTimeout(guard); finish(); });
}
emit({ type: 'thread.started', thread_id: thread });
emit({ type: 'turn.started' });
if (scenario === 'timeout') setTimeout(() => process.exit(1), 15000);
else if (scenario === 'failure') emit({ type: 'turn.failed' });
else if (scenario !== 'live') finish();

function finish() {
  if (scenario === 'allowed') writeFileSync('result.md', 'done');
  if (scenario === 'outside') writeFileSync('outside.md', 'changed');
  if (scenario === 'head') writeFileSync('.git/HEAD', '2'.repeat(40) + '\n');
  if (scenario === 'event') event('unfamiliar');
  if (scenario === 'corrupt') appendFileSync(session, '{broken\n');
  // Identical reports leave the turn boundary as the only way to reject a stale completion.
  const reportTurn = scenario === 'unfinished' ? 'turn-1' : turn_id;
  const text = scenario === 'quote' ? line({ type: 'thread.started', thread_id: 'other' }) : thread + '/' + reportTurn;
  writeFileSync(values.o, text);
  emit({ type: 'item.completed', item: { type: 'agent_message', text } });
  if (scenario !== 'unfinished') event('task_complete', { last_agent_message: text });
  if (scenario !== 'missing') emit({ type: 'turn.completed' });
  if (scenario === 'newer') {
    const other = join(folder, 'rollout-other.jsonl');
    const records = readFileSync(session, 'utf8').replaceAll('original', 'other').replaceAll('turn-1', 'turn-2');
    writeFileSync(other, records);
    utimesSync(other, 2000000000, 2000000000);
  }
}
