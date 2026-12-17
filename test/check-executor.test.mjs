import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const script = resolve('skills/scope/scripts/check-executor.mjs');
const gitDir = execFileSync('git', ['-c', 'core.fsmonitor=false', 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim();
const lines = rows => rows.map(row => JSON.stringify(row) + '\n').join('');
const numbered = rows => rows.map((row, ordinal) => ({ ordinal, ...row }));
const event = (type, fields) => ({ type: 'event_msg', payload: { type, ...fields } });
const meta = id => ({ type: 'session_meta', payload: { id } });
const root = path => ({ access: 'write', path: { type: 'path', path } });

function fixture(t, resume = false, sandbox = 'workspace-write', tracked = false) {
  const dir = mkdtempSync(join(tmpdir(), 'executor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cwd = join(dir, 'repo');
  const plans = join(cwd, 'plans');
  const home = join(dir, 'sessions');
  const session = join(home, '2025/12/31/rollout-one.jsonl');
  const other = join(home, '2026/01/01/rollout-two.jsonl');
  const baseline = join(dir, 'before');
  const log = join(dir, 'run.log');
  const dirty = join(cwd, 'dirty path');
  for (const folder of [plans, join(home, '2025/12/31'), join(home, '2026/01/01')]) mkdirSync(folder, { recursive: true });
  writeFileSync(dirty, 'old');
  // A private work tree and index use the repository's objects read-only.
  const env = { ...process.env, CODEX_HOME: dir, GIT_DIR: gitDir, GIT_WORK_TREE: cwd, GIT_INDEX_FILE: join(dir, 'index') };
  if (tracked) {
    copyFileSync(join(gitDir, 'index'), env.GIT_INDEX_FILE);
    writeFileSync(join(cwd, 'LICENSE'), 'modified');
  }
  const run = (...args) => {
    const p = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
    assert.equal(p.stderr, '');
    return [p.status, p.stdout.trim()];
  };
  const start = turn_id => event('task_started', { turn_id });
  const end = turn_id => event('task_complete', { turn_id, last_agent_message: 'report' });
  const context = { turn_id: 'current', cwd: plans, model: 'chosen', effort: 'medium', approval_policy: 'never',
    sandbox_policy: { type: sandbox },
    permission_profile: { type: 'managed', file_system: { type: 'restricted', entries: sandbox === 'read-only' ? [] : [root(plans)] } } };
  const before = [meta('one')];
  if (resume) before.push(start('draft'),
    { type: 'turn_context', payload: { ...structuredClone(context), turn_id: 'draft', effort: 'low' } }, end('draft'));
  writeFileSync(session, lines(numbered(before)));
  const saved = run('baseline', '--baseline', baseline, '--model', 'chosen', '--effort', 'medium',
    '--sandbox', sandbox, '--cwd', plans, '--allow', 'plans/', ...(resume ? ['--thread', 'one'] : []));
  assert.equal(saved[0], 0, saved[1]);
  const rows = [start('current'), { type: 'turn_context', payload: context }, end('current')];
  const cli = [{ type: 'thread.started', thread_id: 'one' }, { type: 'turn.started' },
    { type: 'item.completed', item: { type: 'agent_message', text: 'report' } }, { type: 'turn.completed' }];
  const status = { log, pid: process.pid, exitCode: 0, startedAt: new Date().toISOString(), command: 'codex exec --json' };
  const savedAt = JSON.parse(readFileSync(baseline)).savedAt;
  function subagent({ id = 'two', fileId = id, parent = 'one', sessionId = 'one', timestamp = savedAt,
    logged = true, activity = true, missing = false, legacy = false, contexts = [{}], metadata = {} } = {}) {
    const agent_path = '/root/' + id;
    const thread_spawn = { parent_thread_id: parent, depth: parent === 'one' ? 1 : 2, agent_path };
    const history = legacy ? [] : [...before, ...rows.slice(0, -1), event('turn_aborted')];
    if (logged) {
      const item = { type: 'collab_tool_call', tool: 'spawn_agent', sender_thread_id: parent, receiver_thread_ids: [id] };
      cli.splice(-2, 0, { type: 'item.started', item: { ...item, status: 'in_progress' } },
        { type: 'item.completed', item: { ...item, status: 'completed' } });
    }
    if (activity) {
      const spawn = { type: 'SubAgentActivity', agent_thread_id: id };
      rows.splice(-1, 0,
        { type: 'response_item', payload: { type: 'function_call', name: 'spawn_agent', call_id: id } },
        { type: 'response_item', payload: { type: 'function_call_output', call_id: id,
          output: JSON.stringify({ task_name: agent_path }) } },
        event('item_completed', { item: { ...spawn, kind: 'started', model: 'chosen', reasoning_effort: 'medium' } }),
        { type: 'inter_agent_communication_metadata', payload: { trigger_turn: false } },
        { type: 'response_item', payload: { type: 'agent_message', author: agent_path, recipient: '/root',
          content: [{ type: 'input_text', text: 'Review complete.' }] } },
        event('item_completed', { item: { ...spawn, kind: 'completed', model: null } }));
    }
    if (missing) return;
    const payload = { id, session_id: sessionId, parent_thread_id: parent, timestamp: new Date(timestamp).toISOString(),
      source: { subagent: { thread_spawn } }, ...metadata };
    if (!legacy) {
      payload.multi_agent_version = 'v2';
      payload.subagent_history_start_ordinal = history.length + 1;
    }
    const file = join(home, '2026/01/01/rollout-2026-01-01T00-00-00-' + fileId + '.jsonl');
    writeFileSync(file, lines(numbered([
      { type: 'session_meta', payload }, ...history,
      ...contexts.map(settings => ({ type: 'turn_context', payload: { ...context, turn_id: id, ...settings } })),
      event('turn_aborted'), { type: 'future' },
    ])));
    return file;
  }
  function check(code, pattern, { tail = '', diagnostic = '' } = {}) {
    writeFileSync(session, lines(numbered([...before, ...rows])) + tail);
    writeFileSync(log, 'command: ' + status.command + '\nfolder: ' + dir + '\nstart: ' + status.startedAt + '\n' +
      diagnostic + lines(cli) + (status.exitCode == null ? '' : 'exit: ' + status.exitCode + ' duration: 10ms end: 2026-01-01T00:00:01Z\n'));
    writeFileSync(log + '.status.json', JSON.stringify(status));
    const [actual, output] = run('check', '--baseline', baseline, '--log', log);
    assert.equal(actual, code, 'expected ' + code + ', got ' + output);
    assert.match(output, pattern);
  }
  return { check, subagent, savedAt, before, rows, context, cli, status, other, session, cwd, plans, dirty, baseline, env };
}

test('two sub-agents can finish without separate completions or IDs in spawn outputs', t => {
  const f = fixture(t);
  f.subagent();
  f.subagent({ id: 'three' });
  f.check(0, /^complete one current$/);
});

test('a resumed run ignores the earlier effort in copied parent history', t => {
  const f = fixture(t, true);
  f.subagent();
  f.check(0, /^complete one current$/);
});

for (const [name, settings, reason] of [
  ['model', () => ({ model: 'other' }), /^failed model other expected chosen$/],
  ['effort', () => ({ effort: 'low' }), /^failed effort low expected medium$/],
  ['sandbox', () => ({ sandbox_policy: { type: 'read-only' } }), /^failed sandbox read-only expected workspace-write$/],
  ['writable root', f => ({ sandbox_policy: { type: 'workspace-write', writable_roots: [f.cwd] } }), /^failed writable root .* expected/],
]) test('a sub-agent changes its own ' + name, t => {
  const f = fixture(t);
  f.subagent({ contexts: [settings(f)] });
  f.check(2, reason);
});

test('an unnamed sub-agent with large metadata changes model at the baseline time', t => {
  const f = fixture(t);
  f.subagent({ logged: false, activity: false, parent: 'other', metadata: { instructions: 'x'.repeat(100000) },
    contexts: [{ model: 'other' }] });
  f.check(2, /^failed model other expected chosen$/);
});

for (const source of ['log', 'activity']) {
  test('a missing sub-agent named only by the ' + source + ' is pending only while live', t => {
    const f = fixture(t);
    f.subagent({ missing: true, logged: source === 'log', activity: source === 'activity' });
    f.check(4, /^unknown missing sub-agent session two$/);
    delete f.status.exitCode;
    f.check(1, /^running two$/);
  });

  test('an invalid sub-agent ID in the ' + source + ' cannot be hidden by completion', t => {
    const f = fixture(t);
    f.subagent();
    if (source === 'log') f.cli[2].item.receiver_thread_ids = ['../two'];
    else f.rows.find(row => row.payload.item?.kind === 'started').payload.item.agent_thread_id = 2;
    f.check(4, /^unknown invalid thread$/);
  });
}

test('a sub-agent sender in the log must also have a session file', t => {
  const f = fixture(t);
  f.subagent({ parent: 'three' });
  f.check(4, /^unknown missing sub-agent session three$/);
});

test('a sub-agent receiver string cannot stand in for a list', t => {
  const f = fixture(t);
  f.subagent();
  f.cli[2].item.receiver_thread_ids = 'two';
  f.check(4, /^unknown invalid receivers$/);
});

test('two session files for the same sub-agent are ambiguous', t => {
  const f = fixture(t);
  copyFileSync(f.subagent(), f.other);
  f.check(4, /^unknown duplicate sub-agent session two$/);
});

test('a resume ignores sub-agents created before the baseline', t => {
  const f = fixture(t, true);
  f.subagent({ logged: false, activity: false, timestamp: f.savedAt - 1, contexts: [{ effort: 'low' }] });
  f.check(0, /^complete one current$/);
});

test('a nested sub-agent linked only by its parent changes effort', t => {
  const f = fixture(t);
  f.subagent({ id: 'two' });
  f.subagent({ id: 'three', parent: 'two', sessionId: 'two', logged: false, activity: false, contexts: [{ effort: 'low' }] });
  f.check(2, /^failed effort low expected medium$/);
});

test('a copied parent context cannot replace a missing sub-agent context', t => {
  const f = fixture(t);
  f.subagent({ contexts: [] });
  f.check(4, /^unknown missing sub-agent context$/);
});

test('a sub-agent still starting up is running only while live', t => {
  const f = fixture(t);
  f.subagent({ contexts: [] });
  delete f.status.exitCode;
  f.check(1, /^running waiting for sub-agent context$/);
});

test('a half-written first session line is running while live and unknown after', t => {
  const f = fixture(t);
  writeFileSync(f.other, '{"type":"session_meta","payload":{"id":"thr');
  f.check(4, /^unknown invalid record$/);
  delete f.status.exitCode;
  f.check(1, /^running waiting for session metadata$/);
});

test('a finished run cannot skip a sub-agent cut off inside its first line', t => {
  const f = fixture(t);
  f.subagent({ id: 'two' });
  const file = f.subagent({ id: 'three', parent: 'two', logged: false, activity: false });
  writeFileSync(file, readFileSync(file, 'utf8').split('\n')[0]);
  f.check(4, /^unknown missing sub-agent context$/);
});

test('a linked sub-agent without a readable time is not skipped', t => {
  const f = fixture(t);
  f.subagent({ id: 'two' });
  f.subagent({ id: 'three', parent: 'two', sessionId: 'two', logged: false, activity: false,
    metadata: { timestamp: undefined }, contexts: [{ effort: 'low' }] });
  f.check(4, /^unknown invalid sub-agent timestamp$/);
});

test('a sub-agent ID must match its file even when unnamed', t => {
  const f = fixture(t);
  f.subagent({ fileId: 'other-two', logged: false, activity: false });
  f.check(4, /^unknown .*thread/);
});

test('a named file from another session cannot establish a sub-agent identity', t => {
  const f = fixture(t);
  f.subagent({ sessionId: 'unrelated' });
  f.check(4, /^unknown missing sub-agent session two$/);
});

test('a regular session with the same session ID is not a sub-agent', t => {
  const f = fixture(t);
  f.subagent({ logged: false, activity: false, metadata: { source: 'cli' }, contexts: [{ model: 'other' }] });
  f.check(0, /^complete one current$/);
});

test('an older sub-agent file checks every context without a history boundary', t => {
  const f = fixture(t);
  f.subagent({ legacy: true, contexts: [{}, { effort: 'low' }, {}] });
  f.check(2, /^failed effort low expected medium$/);
});

test('absolute Codex executable', t => {
  const f = fixture(t);
  f.status.command = '/opt/node/bin/codex exec --json -m chosen';
  f.check(0, /^complete one current$/);
});

test('runner-quoted executable with spaces', t => {
  const f = fixture(t);
  f.status.command = "'/opt/node tools/bin/codex' exec --json";
  f.check(0, /^complete one current$/);
});

test('fresh metadata thread', t => {
  const f = fixture(t);
  f.before[0].payload.id = 'two';
  f.check(4, /^unknown thread two expected one$/);
});

test('metadata record type', t => {
  const f = fixture(t);
  f.before[0].type = 'other';
  f.check(4, /^unknown metadata other expected session_meta$/);
});

test('metadata session ID', t => {
  const f = fixture(t);
  f.before[0].payload.session_id = 'two';
  f.check(4, /^unknown session two expected one$/);
});

test('a newer completed thread cannot finish the live run', t => {
  const f = fixture(t);
  f.rows.pop();
  f.cli.pop();
  delete f.status.exitCode;
  writeFileSync(f.other, lines([meta('two'), event('task_complete', { turn_id: 'other' })]));
  f.check(1, /^running/, { tail: '{"type":' });
});

test('the resume selects only its new report and ignores quoted thread events', t => {
  const f = fixture(t, true);
  writeFileSync(join(f.plans, 'new file'), 'allowed');
  f.cli.splice(2, 0, { type: 'item.completed', item: { type: 'command_execution', aggregated_output: JSON.stringify({ type: 'thread.started', thread_id: 'two' }) } });
  f.check(0, /^complete one current$/, { diagnostic: 'Reading input\n' });
});

for (const [name, change, code = 4, pattern = /^unknown/] of [
  ['stale runner log', f => f.status.startedAt = '2020-01-01T00:00:00Z'],
  ['different command', f => f.status.command = 'other'],
  ['relative executable', f => f.status.command = 'bin/codex exec --json'],
  ['dot-relative executable', f => f.status.command = './codex exec --json'],
  ['different executable', f => f.status.command = '/opt/notcodex exec --json'],
  ['executable name with a suffix', f => f.status.command = '/usr/bin/codexx exec --json'],
  ['missing JSON flag', f => f.status.command = '/opt/codex exec -m chosen'],
  ['wrong subcommand', f => f.status.command = '/opt/codex review --json'],
  ['missing task completion', f => f.rows.pop(), 4, /^unknown missing task completion$/],
  ['edited session prefix', f => f.before.at(-1).payload.last_agent_message = 'edited', 4, /^unknown session prefix/],
  ['reused turn ID', f => {
    for (const row of f.rows) row.payload.turn_id = 'draft';
  }, 4, /^unknown ambiguous turn$/],
  ['another existing thread', f => {
    f.cli[0].thread_id = 'two';
    writeFileSync(f.other, lines([meta('two'), ...f.before.slice(1), ...f.rows]));
  }, 4, /^unknown thread two expected one$/],
  ['event after CLI completion', f => f.cli.push(f.cli[2]), 4, /^unknown event after CLI completion$/],
  ['dead runner', f => {
    delete f.status.exitCode;
    f.status.pid = 2147483647;
  }, 4, /^unknown .*ESRCH/],
  ['approval policy', f => f.context.approval_policy = 'on-request', 2, /approval on-request expected never/],
  ['profile type', f => f.context.permission_profile.type = 'external', 2, /permission profile external expected managed/],
  ['sandbox writable roots', f => f.context.sandbox_policy.writable_roots = [f.cwd], 2, /writable root .* expected/],
  ['previous completion', f => f.rows.pop()],
  ['no new turn', f => f.rows.splice(0)],
  ['wrong completion', f => f.rows.at(-1).payload.turn_id = 'draft'],
  ['wrong context', f => f.context.turn_id = 'draft'],
  ['ambiguous turn', f => f.rows.push(event('task_started', { turn_id: 'extra' }))],
  ['missing CLI completion', f => f.cli.pop()],
  ['wrong CLI turn', f => f.cli[1].turn_id = 'draft'],
  ['wrong resume thread', f => f.cli[0].thread_id = 'two'],
  ['two CLI threads', f => f.cli.unshift(f.cli[0])],
  ['wrong metadata', f => f.before[0].payload.id = 'two'],
  ['duplicate session', f => copyFileSync(f.session, f.other.replace('two', 'one'))],
  ['unknown event', f => f.rows.splice(1, 0, event('future'))],
  ['unknown CLI event', f => f.cli.splice(2, 0, { type: 'future' })],
  ['different report', f => f.cli[2].item.text = 'old'],
  ['wrong status', f => f.status.log += '.other'],
  ['still live', f => delete f.status.exitCode, 1, /^running/],
  ['timeout', f => f.status.timedOut = true, 2, /timeout/],
  ['command failure', f => f.status.exitCode = 7, 2, /7/],
  ['CLI failure', f => f.cli.at(-1).type = 'turn.failed', 2, /failed/],
  ['aborted', f => f.rows.at(-1).payload.type = 'turn_aborted', 2, /failed/],
  ['model', f => f.context.model = 'other', 2, /model.*other.*chosen/],
  ['effort', f => f.context.effort = 'low', 2, /effort.*low.*medium/],
  ['cwd', f => f.context.cwd = f.cwd, 2, /cwd.*expected/],
  ['sandbox', f => f.context.sandbox_policy.type = 'read-only', 2, /read-only.*workspace-write/],
  ['extra root', f => f.context.permission_profile.file_system.entries.push(root(f.cwd)), 2, /root.*expected/],
  ['other policy', f => f.context.file_system_sandbox_policy = { kind: 'restricted', entries: [root(f.cwd)] }, 2, /root.*expected/],
  ['missing roots', f => delete f.context.permission_profile],
]) test(name, t => {
  const f = fixture(t, true);
  change(f);
  f.check(code, pattern);
});

test('invalid final record after exit', t => fixture(t).check(4, /^unknown/, { tail: '{' }));

for (const [name, change, reason] of [
  ['dirty file edited again', f => writeFileSync(f.dirty, 'new'), /dirty path/],
  ['dirty file deleted', f => rmSync(f.dirty), /dirty path/],
  ['rename into allowed directory', f => renameSync(f.dirty, join(f.plans, 'file')), /dirty path/],
  ['directory prefix', f => writeFileSync(join(f.cwd, 'plans-old'), 'new'), /plans-old/],
  ['index changed', f => copyFileSync(join(gitDir, 'index'), f.env.GIT_INDEX_FILE), /index/],
  ['revision changed', f => {
    const state = JSON.parse(readFileSync(f.baseline));
    writeFileSync(f.baseline, JSON.stringify({ ...state, head: '0'.repeat(40) }));
  }, /HEAD/],
]) test(name, t => {
  const f = fixture(t);
  change(f);
  f.check(3, reason);
});

test('read-only draft with no project writes', t => {
  const f = fixture(t, false, 'read-only');
  f.check(0, /^complete one current$/);
  f.context.permission_profile.file_system.entries.push(root(f.plans));
  f.check(2, /root.*expected/);
});

test('a second metadata record cannot change thread identity', t => {
  const f = fixture(t);
  f.rows.unshift(meta('two'));
  f.check(4, /^unknown/);
});

test('checked paths include edits to already modified tracked files', t => {
  const f = fixture(t, false, 'workspace-write', true);
  writeFileSync(join(f.cwd, 'LICENSE'), 'changed again');
  f.check(3, /LICENSE/);
});

test('a session abort explains a missing CLI completion', t => {
  const f = fixture(t);
  f.rows.at(-1).payload.type = 'turn_aborted';
  f.cli.pop();
  f.check(2, /turn_aborted/);
});

test('a numeric turn ID cannot establish success', t => {
  const f = fixture(t);
  for (const row of f.rows) row.payload.turn_id = 1;
  f.check(4, /^unknown/);
});
