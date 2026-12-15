import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { accessSync, constants, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const read = file => readFileSync(file, 'utf8');
const examples = read('skills/scope/references/executors.md').split('\n').filter(line => line.startsWith('node '));
const checker = resolve('skills/scope/scripts/check-executor.mjs');
const fake = read('test/fixtures/codex-usage/fake-exec.mjs');
const model = 'chosen';
const effort = 'medium';
const brief = 'First line\nSecond line π\r\n';
const commands = {
  step: ['codex-step-3', 'prompt.md', 'codex-step-3.md'],
  draft: ['codex-plan-draft', 'prompt.md', 'draft.md'],
  answers: ['codex-plan-write', 'answers.md', 'plan-report.md'],
  review: ['codex-plan-review', 'findings.md', 'review-report.md'],
};

function executablePaths(path, name) {
  return path.split(delimiter).map(dir => join(dir, name)).filter(file => {
    try { accessSync(file, constants.X_OK); return true; } catch { return false; }
  });
}

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'handoff-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const repo = join(home, 'repo');
  const bin = join(home, 'bin');
  const logs = join(home, 'logs');
  const codex = join(bin, 'codex');
  const env = { HOME: home, CODEX_HOME: join(home, '.codex'), RUN_LOG_DIR: logs, PATH: bin };
  for (const dir of [bin, logs, join(repo, 'plans'), join(repo, '.git/objects'), join(repo, '.git/refs')]) {
    mkdirSync(dir, { recursive: true });
  }
  // A detached HEAD and an empty index suffice for the checker's read-only Git commands.
  writeFileSync(join(repo, '.git/HEAD'), '1'.repeat(40) + '\n');
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync(executablePaths(process.env.PATH, 'git')[0], join(bin, 'git'));
  writeFileSync(codex, fake, { mode: 0o755 });
  assert.deepEqual(executablePaths(env.PATH, 'codex'), [codex]);

  function check(code, pattern, ...args) {
    const result = spawnSync(process.execPath, [checker, ...args], { cwd: repo, env, encoding: 'utf8' });
    assert.equal(result.stderr, '');
    assert.equal(result.status, code, result.stdout);
    assert.match(result.stdout.trim(), pattern);
  }

  const inputs = [];
  async function run(kind, scenario = '', code = 0, pattern, input = brief) {
    const [name, file, report] = commands[kind];
    const resume = kind === 'answers' || kind === 'review';
    const temp = join(home, name);
    mkdirSync(temp);
    writeFileSync(join(temp, file), input);
    const baseline = ['--baseline', join(temp, 'before.json')];
    check(0, /^saved$/, 'baseline', ...baseline, '--model', model, '--effort', effort,
      '--sandbox', kind === 'draft' ? 'read-only' : 'workspace-write',
      '--cwd', resume ? join(repo, 'plans') : repo,
      ...(resume ? ['--thread', 'original', '--allow', 'plans/plan.md', '--allow', 'plans/README.md']
        : kind === 'draft' ? [] : ['--allow', 'result.md']));

    const lines = examples.filter(line => line.includes(' --name ' + name + ' '));
    assert.equal(lines.length, 1, name);
    const [node, runner, ...args] = lines[0].split(/\s+/);
    assert.equal(node, 'node');
    assert.equal(runner, '<drive>/scripts/run-log.mjs');
    const split = args.indexOf('--');
    assert.deepEqual(args.slice(split, split + 3), ['--', 'codex', 'exec']);
    assert.ok(args.slice(split + 1).includes('--json'));
    assert.deepEqual(args.slice(split - 2, split), ['--stdin', '<temp>/' + file]);
    assert.equal(args.at(-1), '-');
    const values = { repo, temp, model, effort, 'thread-id': 'original' };
    const argv = args.map(arg => arg.replace(/<([^>]+)>/g, (_, key) => {
      assert.ok(Object.hasOwn(values, key), key);
      return values[key];
    }));
    if (scenario === 'absolute') argv[split + 1] = codex;
    if (scenario === 'timeout') argv[argv.indexOf('--timeout') + 1] = '1';
    const command = [resolve(runner.replace('<drive>', 'skills/drive')), ...argv];
    const options = { cwd: repo, env: { ...env, SCENARIO: scenario }, encoding: 'utf8', timeout: 20000 };
    let output;
    if (scenario === 'live') {
      // Release the fake only after the runner has logged its turn and the checker has read it.
      command.splice(1, 0, '--tee');
      const done = promisify(execFile)(process.execPath, command, options);
      const lines = createInterface({ input: done.child.stdout });
      try {
        for await (const line of lines) {
          if (JSON.parse(line).type !== 'turn.started') continue;
          const files = readdirSync(logs).filter(file => file.endsWith('.log.status.json'));
          assert.equal(files.length, 1);
          const { childPid, log } = JSON.parse(read(join(logs, files[0])));
          try { check(1, /^running original$/, 'check', ...baseline, '--log', log); }
          finally { process.kill(childPid, 'SIGUSR2'); }
          break;
        }
      } finally {
        output = (await done).stdout;
      }
    } else {
      const result = spawnSync(process.execPath, command, options);
      assert.equal(result.status, scenario === 'timeout' ? 124 : 0, result.stderr + result.stdout);
      output = result.stdout;
    }
    const log = output.match(/^[^\n]*?\d+ms (.+\.log)$/m)?.[1];
    assert.ok(log?.startsWith(logs + '/'), output);
    const turn = 'turn-' + (inputs.length + 1);
    inputs.push({ thread: 'original', turn_id: turn, input: Buffer.from(input).toString('base64') });
    assert.deepEqual(read(join(env.CODEX_HOME, 'inputs')).trim().split('\n').map(JSON.parse), inputs);
    if (!['failure', 'timeout'].includes(scenario)) {
      const reportTurn = scenario === 'unfinished' ? 'turn-1' : turn;
      assert.equal(read(join(temp, report)), scenario === 'quote'
        ? '{"type":"thread.started","thread_id":"other"}\n' : 'original/' + reportTurn);
    }
    check(code, pattern ?? new RegExp('^complete original ' + turn + '$'), 'check', ...baseline, '--log', log);
  }
  return { run, repo };
}

test('absolute launch delivers the multiline brief', t => fixture(t).run('step', 'absolute'));

for (const review of [false, true]) test(review ? 'second resume delivers review findings' : 'draft resumes with answers', async t => {
  const { run } = fixture(t);
  await run('draft');
  await run('answers', '', 0, undefined, 'Answers\n1. Yes\n');
  if (review) await run('review', '', 0, undefined, 'Review\nFix the title.');
});

test('a completed draft cannot finish the resume', async t => {
  const { run } = fixture(t);
  await run('draft');
  await run('answers', 'unfinished', 4, /^unknown missing task completion$/);
});

for (const [scenario, code, reason] of [
  ['model', 2, /^failed model other expected chosen$/],
  ['effort', 2, /^failed effort low expected medium$/],
  ['sandbox', 2, /^failed sandbox read-only expected workspace-write$/],
  ['newer', 0, /^complete original turn-1$/],
  ['live', 0, /^complete original turn-1$/],
  ['missing', 4, /^unknown missing CLI completion$/],
  ['event', 4, /^unknown unknown session event unfamiliar$/],
  ['corrupt', 4, /^unknown invalid record$/],
  ['failure', 2, /^failed turn.failed$/],
  ['timeout', 2, /^failed timeout$/],
  ['allowed', 0, /^complete original turn-1$/],
  ['outside', 3, /^unexpected change "outside.md"/],
  ['head', 3, /^unexpected change HEAD /],
  ['quote', 0, /^complete original turn-1$/],
]) test('executor: ' + scenario, async t => {
  const { run, repo } = fixture(t);
  await run('step', scenario, code, reason);
  if (scenario === 'allowed') assert.equal(read(join(repo, 'result.md')), 'done');
});

for (const changed of [false, true]) test('dirty file ' + (changed ? 'edited again' : 'untouched'), async t => {
  const { run, repo } = fixture(t);
  writeFileSync(join(repo, 'outside.md'), 'existing');
  if (changed) await run('step', 'outside', 3, /^unexpected change "outside.md"/);
  else await run('step');
});
