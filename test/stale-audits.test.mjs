// `update` updates the author's own skills without the skills CLI's audit, then prints each
// flagged audit of a skill it changed with the scan date and the date of the skill's last
// change, so a warning about text that was already removed reads as out of date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditLines, isOwnSource, staleAuditReport } from '../bin/stale-audits.mjs';
import { resolveProfile } from '../bin/cli.mjs';

const REPO = 'example/skills';
const snyk = (auditedAt, extra = {}) => ({ provider: 'Snyk', slug: 'snyk', status: 'warn', risk: 'medium', auditedAt, ...extra });

test('a scan older than the skill\'s last change is labelled out of date, with its review page', () => {
  const lines = auditLines({ skill: 'scope', repo: REPO, audits: [snyk('2026-12-07T22:00:16Z')], changedAt: '2026-12-08T08:45:21Z' });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^scope · Snyk medium · scanned 2026-12-07, before this version of 2026-12-08: out of date · /);
  assert.ok(lines[0].endsWith(`https://skills.sh/${REPO}/scope/security/snyk`), lines[0]);
});

test('a scan newer than the skill\'s last change is labelled current', () => {
  const lines = auditLines({ skill: 'scope', repo: REPO, audits: [snyk('2026-12-07T22:00:16Z')], changedAt: '2026-12-07T20:00:00Z' });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /scanned 2026-12-07, after this version of 2026-12-07: current · /);
});

test('without the date of the last change, the line says the date is unknown', () => {
  const lines = auditLines({ skill: 'drive', repo: REPO, audits: [snyk('2026-12-07T22:00:16Z')], changedAt: null });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^drive · Snyk medium · scanned 2026-12-07; the date of this version is unknown · /);
});

test('audits that are not flagged give no line', () => {
  const lines = auditLines({
    skill: 'scope',
    repo: REPO,
    audits: [
      { provider: 'Gen Agent Trust Hub', slug: 'agent-trust-hub', status: 'pass', risk: 'safe', auditedAt: '2026-12-07T22:00:31Z' },
      { provider: 'Socket', slug: 'socket', status: 'pass', risk: 'safe', alerts: 0, auditedAt: '2026-12-07T22:00:42Z' },
    ],
    changedAt: '2026-12-08T08:45:21Z',
  });
  assert.deepEqual(lines, []);
});

test('an audit flagged only by its alert count names the provider and the count', () => {
  const lines = auditLines({
    skill: 'scope',
    repo: REPO,
    audits: [{ provider: 'Socket', slug: 'socket', alerts: 1, auditedAt: '2026-12-07T22:00:42Z' }],
    changedAt: '2026-12-08T08:45:21Z',
  });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^scope · Socket 1 alert · /);
  assert.ok(lines[0].endsWith(`https://skills.sh/${REPO}/scope/security/socket`), lines[0]);
});

// Stand-ins for the network: skills.sh's two audit endpoints and GitHub's commit list.
const LOCK = { scope: { commit: 'abc123', skillPath: 'skills/scope/SKILL.md', source: REPO } };
const summary = { scope: { snyk: { risk: 'medium', analyzedAt: '2026-12-07T22:00:16Z' }, socket: { risk: 'safe', alerts: 0, analyzedAt: '2026-12-07T22:00:42Z' } } };
const detail = { audits: [{ provider: 'Snyk', slug: 'snyk', status: 'warn', summary: 'Risk: MEDIUM · 1 issue', auditedAt: '2026-12-07T22:00:16Z', riskLevel: 'MEDIUM' }] };

function standIns({ failFetch = false, failGh = false } = {}) {
  const calls = { fetch: [], gh: [] };
  const fetchJson = async (url) => {
    calls.fetch.push(url);
    if (failFetch) throw new Error('offline');
    return url.startsWith('https://www.skills.sh/tele/audit') ? summary : detail;
  };
  const ghJson = async (path) => {
    calls.gh.push(path);
    if (failGh) throw new Error('GitHub 403');
    return [{ commit: { committer: { date: '2026-12-08T08:45:21Z' } } }];
  };
  return { calls, fetchJson, ghJson };
}

test('a flagged skill gets the out-of-date line, dated from the commit that changed its folder', async () => {
  const { calls, fetchJson, ghJson } = standIns();
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {} });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^scope · Snyk medium · scanned 2026-12-07, before this version of 2026-12-08: out of date · /);
  assert.deepEqual(calls.gh, [`/repos/${REPO}/commits?path=skills%2Fscope&sha=abc123&per_page=1`]);
});

test('when GitHub fails, the line says the date is unknown and the report still resolves', async () => {
  const { fetchJson, ghJson } = standIns({ failGh: true });
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {} });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /the date of this version is unknown/);
});

test('when skills.sh fails, the report resolves to null, not to an empty list', async () => {
  const { fetchJson, ghJson } = standIns({ failFetch: true });
  assert.equal(await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {} }), null);
});

test('DO_NOT_TRACK opts out as the skills CLI reads it: yes sends nothing, 0 does not opt out', async () => {
  const off = standIns();
  assert.deepEqual(await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson: off.fetchJson, ghJson: off.ghJson, env: { DO_NOT_TRACK: 'yes' } }), []);
  assert.equal(off.calls.fetch.length + off.calls.gh.length, 0);

  const on = standIns();
  await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson: on.fetchJson, ghJson: on.ghJson, env: { DO_NOT_TRACK: '0' } });
  assert.ok(on.calls.fetch.length > 0 && on.calls.gh.length > 0);
});

// `update` with a stand-in `npx` that writes its arguments to a file, so no network is used.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin/cli.mjs');
const OWN_REPO = JSON.parse(readFileSync(join(ROOT, 'skills.json'), 'utf8')).sources.mine.repo;

const ANSI_YELLOW = '\x1b[33m';
const ANSI_RED = '\x1b[31m';

/**
 * Runs `update` in a scratch project. The stand-in `npx` writes its arguments to a file. On the
 * `--bypass-audit` call it gives the skills named in `changes` a new hash, as a real update of
 * those skills would. With a `scenario`, fetch answers from it (test/fixtures/stale-audits-fetch.mjs);
 * without one, DO_NOT_TRACK=1 keeps the report off the network.
 */
function updateWithLock(t, lockSkills, { changes = [], scenario, slowGh = false, shortDeadlines = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'stale-audits-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'fake-bin');
  const calls = join(dir, 'npx-calls.log');
  const lockFile = join(dir, 'skills-lock.json');
  mkdirSync(bin);
  writeFileSync(join(dir, 'change-hashes.mjs'), [
    "import { readFileSync, writeFileSync } from 'node:fs';",
    `const lock = JSON.parse(readFileSync(${JSON.stringify(lockFile)}, 'utf8'));`,
    `for (const name of ${JSON.stringify(changes)}) lock.skills[name].computedHash = 'changed';`,
    `writeFileSync(${JSON.stringify(lockFile)}, JSON.stringify(lock));`,
  ].join('\n'));
  writeFileSync(join(bin, 'npx'), [
    '#!/bin/sh',
    `echo "$*" >> "${calls}"`,
    `case "$*" in *--bypass-audit*) "${process.execPath}" "${join(dir, 'change-hashes.mjs')}" ;; esac`,
    'exit 0',
  ].join('\n'));
  chmodSync(join(bin, 'npx'), 0o755);
  writeFileSync(lockFile, `${JSON.stringify({ version: 1, skills: lockSkills }, null, 2)}\n`);
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_TOKEN: 'test-token' };
  if (slowGh) {
    // A `gh` that never prints a token: one process, so a kill ends it.
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexec sleep 30\n');
    chmodSync(join(bin, 'gh'), 0o755);
    delete env.GITHUB_TOKEN;
  }
  delete env.DISABLE_TELEMETRY;
  delete env.DO_NOT_TRACK;
  delete env.SKILLS_SETUP_AUDIT_DEADLINE_MS;
  delete env.SKILLS_SETUP_GH_DEADLINE_MS;
  if (shortDeadlines) {
    // The deadline tests wait out 300 ms instead of the real 10 s report and 5 s `gh` limits.
    env.SKILLS_SETUP_AUDIT_DEADLINE_MS = '300';
    env.SKILLS_SETUP_GH_DEADLINE_MS = '300';
  }
  const args = [CLI, 'update', '--profile', 'core'];
  if (scenario) {
    writeFileSync(join(dir, 'scenario.json'), JSON.stringify(scenario));
    env.STALE_AUDITS_SCENARIO = join(dir, 'scenario.json');
    args.unshift('--import', join(ROOT, 'test/fixtures/stale-audits-fetch.mjs'));
  } else {
    env.DO_NOT_TRACK = '1';
  }
  const run = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', env, timeout: 30000 });
  assert.equal(run.status, 0, run.stderr);
  return { updates: readFileSync(calls, 'utf8').split('\n').filter((line) => / update /.test(line)), stdout: run.stdout };
}

const lockEntry = (source, name) => ({ source, sourceType: 'github', skillPath: `skills/${name}/SKILL.md`, computedHash: 'h', commit: 'c' });

test('update runs the author\'s own source alone without the audit, then a plain update for the rest', (t) => {
  const { updates } = updateWithLock(t, { scope: lockEntry(OWN_REPO, 'scope'), other: lockEntry('example/elsewhere', 'other') });
  assert.equal(updates.length, 2, updates.join('\n'));
  assert.match(updates[0], new RegExp(` update -p -y --source ${OWN_REPO.replace('/', '\\/')} --bypass-audit$`));
  assert.doesNotMatch(updates[1], /--source|--bypass-audit/);
});

test('update with none of the author\'s skills makes one plain call that keeps the audit', (t) => {
  const { updates } = updateWithLock(t, { other: lockEntry('example/elsewhere', 'other') });
  assert.equal(updates.length, 1, updates.join('\n'));
  assert.doesNotMatch(updates[0], /--bypass-audit/);
});

test('a lock source written in other case is still the author\'s own source', (t) => {
  const { updates } = updateWithLock(t, { scope: lockEntry(OWN_REPO.toUpperCase(), 'scope') });
  assert.equal(updates.length, 2, updates.join('\n'));
  assert.match(updates[0], /--bypass-audit$/);
});

test('every own skill the update changed gets its labelled audit line, and an unchanged one gets none', (t) => {
  const scan = '2026-12-07T22:00:16.858422+00:00';
  const flagged = { snyk: { risk: 'medium', analyzedAt: scan }, socket: { risk: 'safe', alerts: 0, analyzedAt: scan } };
  const detail = { audits: [{ provider: 'Snyk', slug: 'snyk', status: 'warn', summary: 'Risk: MEDIUM · 1 issue', auditedAt: scan, riskLevel: 'MEDIUM' }] };
  const commitsAt = (date) => [{ commit: { committer: { date } } }];
  const repoPath = encodeURIComponent(OWN_REPO);
  const { stdout } = updateWithLock(t, {
    scope: lockEntry(OWN_REPO, 'scope'),
    drive: lockEntry(OWN_REPO, 'drive'),
    improve: lockEntry(OWN_REPO, 'improve'),
  }, {
    changes: ['scope', 'drive'],
    scenario: {
      'https://www.skills.sh/tele/audit': { scope: flagged, drive: flagged, improve: flagged },
      [`https://skills.sh/api/v1/skills/audit/${repoPath}/`]: detail,
      [`https://api.github.com/repos/${OWN_REPO}/commits?path=skills%2Fscope`]: commitsAt('2026-12-08T08:45:21Z'),
      [`https://api.github.com/repos/${OWN_REPO}/commits?path=skills%2Fdrive`]: commitsAt('2026-12-06T10:00:00Z'),
    },
  });
  assert.match(stdout, /Audits of your own skills/);
  const lines = stdout.split('\n').filter((line) => line.includes(' · '));
  const scopeLine = lines.find((line) => line.includes('scope · Snyk medium'));
  const driveLine = lines.find((line) => line.includes('drive · Snyk medium'));
  assert.ok(scopeLine?.includes('before this version of 2026-12-08: out of date'), stdout);
  assert.ok(scopeLine.includes(ANSI_YELLOW), 'an out-of-date line is yellow');
  assert.ok(driveLine?.includes('after this version of 2026-12-06: current'), stdout);
  assert.ok(driveLine.includes(ANSI_RED), 'a current line is red');
  assert.ok(!lines.some((line) => line.includes('improve ·')), 'an unchanged skill got a line');
});

// What the review of plan 024 found: odd answers, the alert-only label, the summary status,
// the exact flag rule, both opt-out variables, and a skill at the root of its repository.
test('a scan at the same instant as the last change is current', () => {
  const lines = auditLines({ skill: 'scope', repo: REPO, audits: [snyk('2026-12-08T08:45:21Z')], changedAt: '2026-12-08T08:45:21Z' });
  assert.match(lines[0], /: current · /);
});

test('an audit flagged by its alerts names the alert count, even when its risk says safe', () => {
  const lines = auditLines({ skill: 'scope', repo: REPO, audits: [{ provider: 'Socket', slug: 'socket', risk: 'safe', alerts: 2, auditedAt: '2026-12-07T22:00:42Z' }], changedAt: null });
  assert.match(lines[0], /^scope · Socket 2 alerts · /);
});

test('the flag rule compares as the skills CLI does, without changing case', () => {
  assert.deepEqual(auditLines({ skill: 'scope', repo: REPO, audits: [{ provider: 'Snyk', slug: 'snyk', status: 'pass', risk: 'MEDIUM', auditedAt: '2026-12-07T22:00:16Z' }], changedAt: null }), []);
});

test('a scan date that is not a date gives a line, not an error', () => {
  const lines = auditLines({ skill: 'scope', repo: REPO, audits: [snyk('soon')], changedAt: '2026-12-08T08:45:21Z' });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /scan date unknown/);
});

test('odd answers from skills.sh never make the report throw, and a flagged skill keeps its line', async () => {
  const answers = [
    ['no scan date, detail fails', { scope: { snyk: { risk: 'medium' } } }, null, 1],
    ['detail scan date not a date', { scope: { snyk: { risk: 'medium', analyzedAt: '2026-12-07T22:00:16Z' } } }, { audits: [{ provider: 'Snyk', slug: 'snyk', status: 'warn', auditedAt: 'soon' }] }, 1],
    ['risk not a string', { scope: { snyk: { risk: 3 } } }, null, 0],
    ['null in the detail list', { scope: { snyk: { risk: 'medium', analyzedAt: '2026-12-07T22:00:16Z' } } }, { audits: [null] }, 1],
    ['skill entry null', { scope: null }, null, 0],
  ];
  for (const [name, summaryAnswer, detailAnswer, expected] of answers) {
    const fetchJson = async (url) => {
      if (url.startsWith('https://www.skills.sh/tele/audit')) return summaryAnswer;
      if (detailAnswer === null) throw new Error('404');
      return detailAnswer;
    };
    const ghJson = async () => [{ commit: { committer: { date: '2026-12-08T08:45:21Z' } } }];
    const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {} });
    assert.equal(lines.length, expected, name);
  }
  // A summary that is not an object is a failed lookup, not a summary with nothing flagged.
  const fetchList = async () => [];
  const ghJson = async () => [];
  assert.equal(await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson: fetchList, ghJson, env: {} }), null, 'summary is a list');
});

test('when the detail call fails, the summary\'s own status still flags the skill', async () => {
  const fetchJson = async (url) => {
    if (url.startsWith('https://www.skills.sh/tele/audit')) return { scope: { snyk: { status: 'warn', analyzedAt: '2026-12-07T22:00:16Z' } } };
    throw new Error('500');
  };
  const ghJson = async () => [{ commit: { committer: { date: '2026-12-08T08:45:21Z' } } }];
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {} });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^scope · Snyk warn · /);
});

test('DISABLE_TELEMETRY opts out too', async () => {
  const off = standIns();
  assert.deepEqual(await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson: off.fetchJson, ghJson: off.ghJson, env: { DISABLE_TELEMETRY: 'true' } }), []);
  assert.equal(off.calls.fetch.length + off.calls.gh.length, 0);
});

test('a skill at the root of its repository has no folder to date, so its date is unknown', async () => {
  const { calls, fetchJson, ghJson } = standIns();
  const lock = { scope: { commit: 'abc123', skillPath: 'SKILL.md', source: REPO } };
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock, fetchJson, ghJson, env: {} });
  assert.match(lines[0], /the date of this version is unknown/);
  assert.deepEqual(calls.gh, []);
});


test('the own source matches the forms the skills CLI 1.10.1 matches for --source, and nothing else', () => {
  const github = (source, extra = {}) => ({ source, sourceType: 'github', ...extra });
  const git = (source) => ({ source, sourceType: 'git' });
  const matching = [
    github(REPO), github('Example/Skills'), github(`${REPO}.git`), github(`https://github.com/${REPO}`),
    github(`https://github.com/${REPO}.git`), github(`https://www.github.com/${REPO}`), github(`github.com/${REPO}`),
    github(`www.github.com/${REPO}`), github(`https://github.com:443/${REPO}`), github(`git@github.com:${REPO}.git`),
    git(`ssh://git@github.com/${REPO}.git`), git(`ssh://git@ssh.github.com:443/${REPO}.git`), git(`https://github.com/${REPO}.git`),
    github('example/renamed', { sourceUrl: `https://github.com/${REPO}.git` }),
  ];
  for (const entry of matching) assert.equal(isOwnSource(entry, REPO), true, JSON.stringify(entry));
  const others = [
    github(`${REPO}-extra`), github('example/other'), github(undefined), git(REPO),
    github(`https://gitlab.com/${REPO}`), github(`https://github.com/${REPO}?ref=x`), { source: `https://gitlab.com/${REPO}`, sourceType: 'gitlab' },
  ];
  for (const entry of others) assert.equal(isOwnSource(entry, REPO), false, JSON.stringify(entry));
});

test('terminal control codes from skills.sh are removed before printing', () => {
  const lines = auditLines({
    skill: 'scope',
    repo: REPO,
    audits: [{ provider: 'Sn\x1b[2Jyk\x1b]8;;https://example.invalid\x07', slug: 'snyk', status: 'warn', risk: 'medium', auditedAt: '2026-12-07T22:00:16Z' }],
    changedAt: null,
  });
  assert.match(lines[0], /^scope · Snyk medium · /);
  assert.doesNotMatch(lines[0], /[\x00-\x1f\x7f-\x9f]/);
});

// A stand-in that never answers unless its request is aborted, as a stuck server behaves. Like
// the real fetch, it rejects at once when the signal is already aborted.
const hang = (signal) => new Promise((_, reject) => {
  if (signal?.aborted) reject(signal.reason);
  signal?.addEventListener('abort', () => reject(signal.reason));
});

test('the report stops at its deadline, keeps the lines it can, and aborts what is still open', { timeout: 5000 }, async () => {
  const seen = [];
  const fetchJson = async (url, signal) => {
    if (url.startsWith('https://www.skills.sh/tele/audit')) return summary;
    seen.push(signal);
    return hang(signal);
  };
  const ghJson = async (path, signal) => {
    seen.push(signal);
    return hang(signal);
  };
  const started = Date.now();
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {}, deadlineMs: 100 });
  assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^scope · Snyk medium · scanned 2026-12-07; the date of this version is unknown/);
  assert.ok(seen.length > 0 && seen.every((signal) => signal?.aborted), 'a request was not aborted');
});

test('a stand-in that ignores the abort still cannot hold the report past its deadline', { timeout: 5000 }, async () => {
  const fetchJson = async (url) => (url.startsWith('https://www.skills.sh/tele/audit') ? summary : new Promise(() => {}));
  const ghJson = async () => new Promise(() => {});
  const started = Date.now();
  const lines = await staleAuditReport({ repo: REPO, skills: ['scope'], lock: LOCK, fetchJson, ghJson, env: {}, deadlineMs: 100 });
  assert.ok(Date.now() - started < 2000, `took ${Date.now() - started} ms`);
  assert.equal(lines, null);
});

test('update finishes within its deadline when skills.sh details and GitHub never answer', (t) => {
  // scope's detail call hangs, so the deadline cuts it off. drive's detail call fails at once, so
  // its GitHub request is already open when the deadline cuts that off too.
  const scan = '2026-12-07T22:00:16Z';
  const flagged = { snyk: { risk: 'medium', analyzedAt: scan } };
  const started = Date.now();
  const { stdout } = updateWithLock(t, { scope: lockEntry(OWN_REPO, 'scope'), drive: lockEntry(OWN_REPO, 'drive') }, {
    changes: ['scope', 'drive'],
    shortDeadlines: true,
    scenario: {
      'https://www.skills.sh/tele/audit': { scope: flagged, drive: flagged },
      [`https://skills.sh/api/v1/skills/audit/${encodeURIComponent(OWN_REPO)}/scope`]: { $hang: true },
      'https://api.github.com/': { $hang: true },
    },
  });
  const seconds = (Date.now() - started) / 1000;
  assert.ok(seconds < 3, `update took ${seconds} s`);
  assert.match(stdout, /scope · Snyk medium · scanned 2026-12-07; the date of this version is unknown/);
  assert.match(stdout, /drive · Snyk medium · scanned 2026-12-07; the date of this version is unknown/);
});

test('update says so when the audits of the author\'s skills could not be read', (t) => {
  // skills.sh answers 404, so the lookup fails; an empty report would print nothing.
  const { stdout } = updateWithLock(t, { scope: lockEntry(OWN_REPO, 'scope') }, { changes: ['scope'], scenario: {} });
  assert.match(stdout, /the audits of your own skills could not be read; check skills\.sh/);
  assert.ok(stdout.includes(ANSI_YELLOW), 'the line is not yellow');
});

test('a gh that never prints a token cannot hold update past its deadline', (t) => {
  const scan = '2026-12-07T22:00:16Z';
  const started = Date.now();
  const { stdout } = updateWithLock(t, { scope: lockEntry(OWN_REPO, 'scope') }, {
    changes: ['scope'],
    slowGh: true,
    shortDeadlines: true,
    scenario: {
      'https://www.skills.sh/tele/audit': { scope: { snyk: { risk: 'medium', analyzedAt: scan } } },
      'https://api.github.com/': [{ commit: { committer: { date: '2026-12-08T08:45:21Z' } } }],
    },
  });
  const seconds = (Date.now() - started) / 1000;
  assert.ok(seconds < 3, `update took ${seconds} s`);
  assert.match(stdout, /scope · Snyk medium · scanned 2026-12-07/);
});

// `skills-setup audit` compares each upstream repository with skills.json. Its fetch answers
// from the same stand-in, so no network is used.
test('audit exits 1 and says the audit is incomplete when a source cannot be read', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'audit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifest = JSON.parse(readFileSync(join(ROOT, 'skills.json'), 'utf8'));
  const known = new Set([...Object.keys(manifest.exclude), ...(manifest.global?.skills ?? [])]);
  for (const name of Object.keys(manifest.profiles)) resolveProfile(name).forEach((ref) => known.add(ref));
  const sources = Object.entries(manifest.sources).filter(([source]) => source !== 'mine');
  assert.ok(sources.length > 1, 'the test needs a source that answers and one that does not');
  const [unreadable] = sources.at(-1);
  // Every other source answers with exactly the skills skills.json already rules on, so the only
  // problem left is the source that gets a 404.
  const scenario = {};
  for (const [source, { repo }] of sources.slice(0, -1)) {
    const tree = [...known].filter((ref) => ref.startsWith(`${source}/`))
      .map((ref) => ({ path: `skills/${ref.split('/')[1]}/SKILL.md` }));
    scenario[`https://api.github.com/repos/${repo}`] = { default_branch: 'main' };
    scenario[`https://api.github.com/repos/${repo}/git/trees/`] = { tree };
  }
  writeFileSync(join(dir, 'scenario.json'), JSON.stringify(scenario));
  const env = { ...process.env, GITHUB_TOKEN: 'test-token', STALE_AUDITS_SCENARIO: join(dir, 'scenario.json') };

  const run = spawnSync(process.execPath, ['--import', join(ROOT, 'test/fixtures/stale-audits-fetch.mjs'), CLI, 'audit'], {
    cwd: dir, encoding: 'utf8', env, timeout: 30000,
  });

  assert.equal(run.status, 1, `${unreadable} could not be read, so audit must fail:\n${run.stdout}${run.stderr}`);
  assert.match(run.stdout, /audit incomplete: 1 source could not be read/);
  assert.doesNotMatch(run.stdout, /every upstream skill is either installed or excluded/);
});
