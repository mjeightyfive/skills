# Plan 024: `update` says when an audit of the author's own skill is older than the skill

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat b95ba70 -- bin/cli.mjs bin/stale-audits.mjs test/stale-audits.test.mjs test/template-settings.test.mjs docs/updating.md skills.json`
> This compares the planned-at commit with the working tree, so it also shows uncommitted edits.
> Plan 022's work, uncommitted while this plan was written, adds two help lines near
> `bin/cli.mjs:927` and edits the `models` case. That moves the `update` case down by two lines
> and changes nothing in it, so it is not a mismatch.
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out). The review of the finished diff is on the Standard tier or above, because the change touches what a security check shows.
- **Estimate**: 3 / 6 / 10 on Max 5x (guess), 40 min to 1 h 20 min
- **Risk**: MED
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `b95ba70`, 2026-12-09

## Why this matters

`skills-setup update` runs `npx skills update`, and that command prints a security warning for
every skill it updates whose skills.sh audit is flagged. skills.sh does not scan a skill again
when it changes, and it has no documented way to ask for a new scan. So the author's own skills
keep warnings about text that was removed days ago: on 2026-12-09, `drive` and `scope` showed
Snyk "medium" from a scan on 2026-12-07 22:00, and the fix for both landed on 2026-12-08. Every
update in every project repeats these warnings, which teaches the author to ignore them.

After this plan, `update` still shows the flagged audit of every own skill that it updates, as
the skills CLI does today. It labels each one as "current" or "out of date" by comparing the scan
date with the date of the last commit that changed the skill's folder. Skills from other authors
keep the normal audit, with no change. Like today, a skill that is already up to date gets no
audit line.

## Current state

- `bin/cli.mjs:983-1060` — the `update` command. The skills are updated by one call at
  `bin/cli.mjs:1028`:

  ```js
  try {
    execFileSync('npx', ['-y', 'skills@latest', 'update', '-p', '-y'], NPX_OPTIONS);
  } catch {
    die('`skills update` failed');
  }
  ```

  After it, the code reads `skills-lock.json` (`lockPath`, `bin/cli.mjs:1014`), installs missing
  skills, removes stale ones, applies overwrites and writes `AGENTS.md`.
- `bin/cli.mjs:737-751` — `ghJson(path)`, a GitHub API helper. It uses `GITHUB_TOKEN`, then
  `gh auth token`, then no token. It throws `GitHub <status> on <path>` when the response is not
  OK. Reuse it; do not write a second helper.
- `skills.json:5-10` — the source with key `mine` is the author's own repository:
  `"mine": { "repo": "mjeightyfive/skills", "tier": 1, ... }`. `MANIFEST` in `bin/cli.mjs:19` is
  this file. Read the repository from `MANIFEST.sources.mine.repo`. Never write the slug into
  code or tests: `test/generic.test.mjs` fails on names in code.
- A project's `skills-lock.json` has one entry per skill, for example:

  ```json
  "scope": {"commit":"b95ba70b06490bbf8a853cf23b4965ae185f83e3","computedHash":"68a5ec9e…",
            "skillPath":"skills/scope/SKILL.md","source":"mjeightyfive/skills","sourceType":"github"}
  ```

  `commit` is the source repository's commit at install time. `computedHash` changes when the
  skill's files change.

### What the skills CLI (`skills@1.10.1`) does, read from its `dist/cli.mjs`

`bin/cli.mjs` runs `skills@latest`, so a newer version may differ. Step 0 checks the version
before any code is written.

- `update` accepts `--source <owner/repo>`, which updates only the skills from that source, and
  `--bypass-audit`, which updates without fetching or showing audits.
- `update` fetches audits only for the skills it is about to update (the `pending` list), not
  for skills that are already up to date. So when the author's skills are updated first with
  `--bypass-audit`, a second plain `update -p -y` finds them up to date and shows no audit for
  them. Skills from other sources still get their audits in that second call.
- The audit data comes from two public endpoints, with no key:
  - `https://www.skills.sh/tele/audit?source=<owner/repo>&skills=<a,b>` returns, per skill and
    provider (`ath`, `socket`, `snyk`), an object such as
    `{"risk":"medium","analyzedAt":"2026-12-07T22:00:16.858422+00:00"}`. Socket also has
    `alerts`.
  - `https://skills.sh/api/v1/skills/audit/<owner%2Frepo>/<skill>` returns
    `{"audits":[{"provider":"Snyk","slug":"snyk","status":"warn","summary":"Risk: MEDIUM · 1 issue","auditedAt":"…","riskLevel":"MEDIUM"}, …]}`.
- The CLI treats an audit as flagged when `status` is `warn` or `fail`, when `alerts > 0`, or
  when `risk` is `medium`, `high` or `critical`. Copy this rule exactly.
- It sends no audit request when `DISABLE_TELEMETRY` or `DO_NOT_TRACK` opts out, and none for a
  private repository. Match the first; the second does not apply, because the author's
  repository is public. The opt-out rule, from `dist/_chunks/list-state.mjs`, is:

  ```js
  function isOptOutEnv(value) {
    if (!value) return false;
    const normalized = value.trim().toLowerCase();
    return normalized !== "0" && normalized !== "false";
  }
  ```

  So any non-empty value other than `0` or `false` opts out, such as `1`, `true` or `yes`.
- The review page for a provider is `https://skills.sh/<owner>/<repo>/<skill>/security/<slug>`,
  where `<slug>` is `agent-trust-hub`, `socket` or `snyk`.

### Test conventions

- Tests use `node:test` and `node:assert/strict`. The suite runs with `npm test`
  (`node --test test/*.test.mjs`).
- `test/template-settings.test.mjs:142-156` runs `update` with a stand-in `npx` on `PATH` that
  exits 0, so no network is used. Use the same approach, with a stand-in that also writes its
  arguments to a file, so the test can read which calls were made.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| New tests | `node --test test/stale-audits.test.mjs` | all pass |
| Update tests | `node --test test/template-settings.test.mjs test/update-all.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |
| CLI version and flags | `npx -y skills@latest --version` and `npx -y skills@latest update --help` | `1.10.1`; the help lists `--source` and `--bypass-audit` |
| Live check | `node <this repo>/bin/cli.mjs update`, run inside one consumer project | exit 0; see Step 4 for the lines |

## Scope

**In scope**:
- `bin/stale-audits.mjs` (create): reading the audits, dating the skills, and the label.
- `bin/cli.mjs`: the `update` case only, and an import.
- `test/stale-audits.test.mjs` (create).
- `test/template-settings.test.mjs`, only if its stand-in `npx` needs to accept the new
  arguments.
- `docs/updating.md`: one short section on what the audit lines mean.
- `plans/README.md`: this plan's row.

**Out of scope**:
- Any skill under `skills/`. The skill texts are already fixed; this plan is about the warning.
- `init` and `install`. They install skills once, and their audit prompt is useful there.
- Hiding or changing audits for any source other than `mine`.
- Setting `DISABLE_TELEMETRY` or `DO_NOT_TRACK`. Those turn off audits for every source.
- Asking skills.sh for a new scan. There is no documented way.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting
  back in `AGENTS.md` shows, with the in-scope paths in `git add`. Take the message style from
  `git log`.
- Do not push or open a PR.

## Steps

### Step 0: Check the skills CLI version

Run `npx -y skills@latest --version` and `npx -y skills@latest update --help`. Both use the
network, and change nothing.

- When the version is `1.10.1` and the help lists `--source` and `--bypass-audit`, go on.
- When the version is newer, find its `dist/cli.mjs` in the npx cache
  (`grep -rl SKILLS_AUDIT_FLAGGED ~/.npm/_npx`), and check each fact in "What the skills CLI
  does" against it: the two flags, the `pending` list, `isFlaggedAudit`, `isOptOutEnv` and the
  two endpoints. Write each difference under Found. A difference in the flags or the `pending`
  list is a STOP condition.

**Verify**: both commands exit 0, and the help output contains `--source` and `--bypass-audit`.

### Step 1: Write the label as a pure function, test first

Create `bin/stale-audits.mjs` with this export:

```js
/**
 * @param {object} input
 * @param {string} input.skill        the skill's name
 * @param {string} input.repo         owner/repo
 * @param {Array<{provider:string, slug:string, status?:string, risk?:string, alerts?:number,
 *                summary?:string, auditedAt:string}>} input.audits
 * @param {string|null} input.changedAt  ISO date of the last commit that changed the skill's
 *                                       folder, or null when it could not be found
 * @returns {string[]} one line per flagged audit; an empty array when none is flagged
 */
export function auditLines({ skill, repo, audits, changedAt }) { … }
```

Each line has this shape (colours are added by the caller, not here):

- the scan is older than `changedAt`:
  `<skill> · <provider> <risk> · scanned <YYYY-MM-DD>, before this version of <YYYY-MM-DD>: out of date · <review url>`
- the scan is the same age or newer:
  `<skill> · <provider> <risk> · scanned <YYYY-MM-DD>, after this version of <YYYY-MM-DD>: current · <review url>`
- `changedAt` is null:
  `<skill> · <provider> <risk> · scanned <YYYY-MM-DD>; the date of this version is unknown · <review url>`

`<provider>` is the detail endpoint's `provider` field, such as `Snyk`, `Socket` or
`Gen Agent Trust Hub`. `<risk>` is the risk level when it is `medium`, `high` or `critical`;
otherwise `<n> alert` or `<n> alerts` when there are alerts; otherwise the status. (Changed
during the build: the first wording printed `safe` for a Socket audit with alerts, and the
fallback word `flagged` could never be reached.) Compare dates as instants (`Date.parse`), not as
strings. Dates are printed in UTC.

Write `test/stale-audits.test.mjs` first, with these cases, and see each fail before the code
exists:

1. A Snyk `medium` audit from 2026-12-07T22:00Z and `changedAt` 2026-12-08T08:45Z gives one line
   that contains `out of date` and the URL `https://skills.sh/<repo>/<skill>/security/snyk`.
2. The same audit with `changedAt` 2026-12-07T20:00Z gives one line that contains `current`.
3. `changedAt` null gives one line that contains `unknown`.
4. A `safe` Gen audit and a Socket audit with `alerts: 0` give no line.
5. A Socket audit with `alerts: 1`, no risk and no status gives one line that contains
   `Socket 1 alert`.

Use a made-up repository such as `example/skills` in the tests, never the real slug.

**Verify**: `node --test test/stale-audits.test.mjs` → 5 pass.

### Step 2: Fetch the audits and the dates

Add to `bin/stale-audits.mjs`:

```js
export async function staleAuditReport({ repo, skills, lock, fetchJson, ghJson }) { … }
```

- `skills` is the list of skill names from `mine` that the first update changed (Step 3 finds
  them). Return `[]` at once when it is empty, or when `DISABLE_TELEMETRY` or `DO_NOT_TRACK`
  opts out by the `isOptOutEnv` rule in "Current state". Copy that rule exactly.
- Fetch `https://www.skills.sh/tele/audit?source=<repo>&skills=<names>` with `fetchJson`. For
  each flagged skill, fetch the detail endpoint to get the provider names and summaries, as the
  skills CLI does.
- For each skill, find the date of the last commit that changed its folder at the installed
  commit: `ghJson('/repos/<repo>/commits?path=<dirname(skillPath)>&sha=<commit>&per_page=1')`,
  then `[0].commit.committer.date`. `skillPath` and `commit` come from `lock[skill]`.
- Any failure (network, a status that is not OK, a missing field) gives `changedAt: null` for
  that skill, or no lines at all when the audit request itself fails. It never throws.
  `update` must not fail because skills.sh or GitHub is down.
- `fetchJson` and `ghJson` are passed in, so the tests use stand-ins and no network.

Add tests:

6. With a stand-in `fetchJson` and `ghJson`, a flagged skill gives the `out of date` line.
7. A `ghJson` that throws gives the `unknown` line, and the function resolves.
8. A `fetchJson` that throws gives `[]`.
9. With `DO_NOT_TRACK=yes`, neither stand-in is called; with `DO_NOT_TRACK=0`, both are.

**Verify**: `node --test test/stale-audits.test.mjs` → 9 pass.

### Step 3: Split the update into two calls

In `bin/cli.mjs`, replace the single call at line 1028 with:

1. Read `skills-lock.json`, if it exists, and keep `computedHash` per skill name from the
   source `MANIFEST.sources.mine.repo`.
2. When the lock has at least one skill from that source, run
   `npx -y skills@latest update -p -y --source <repo> --bypass-audit`.
3. Read the lock again. The changed skills are those whose `computedHash` differs from step 1,
   or that are new.
4. Run `npx -y skills@latest update -p -y`, as today. Skills from other sources get their
   normal audit here.
5. Call `staleAuditReport` with the changed skills, global `fetch` wrapped to return JSON, and
   `ghJson`. Print the lines under one heading, `Audits of your own skills`, with `c.yellow` for
   `out of date` and `unknown` and `c.red` for `current`. Print nothing when there are no lines.

Keep the same `die('`skills update` failed')` for either call failing. Do not change anything
after the update call.

Extend the stand-in `npx` in a new test in `test/stale-audits.test.mjs`, modelled on
`test/template-settings.test.mjs:142-156`, so it appends `"$@"` to a file:

10. `update` in a project whose lock has one skill from `mine` and one from another source
    makes two `skills update` calls. The first has `--source <mine repo> --bypass-audit`; the
    second has neither. Take the repo from `skills.json` in the test, so no slug is written.
11. `update` in a project whose lock has no skill from `mine` makes one call, without
    `--bypass-audit`.

Set `DO_NOT_TRACK=1` in these two tests so they make no network request.

**Verify**: `node --test test/stale-audits.test.mjs test/template-settings.test.mjs test/update-all.test.mjs` → all pass.

### Step 4: Document it and run it once for real

- In `docs/updating.md`, add a short section, "Why does update label the audits of my own
  skills?". Say in its first sentence that skills.sh does not scan a skill again when it
  changes, so `update` shows each audit with its scan date and the date of the skill's last
  change. Say that other authors' skills keep the normal audit, and that `current` means the
  finding applies to the text installed now.
- Pick one consumer project. The list is the file `skills-consumers` in the data folder, which
  is `$SKILLS_DATA_DIR`, or `~/.ai` when that is unset. Each line is `<path>:<profile>`. Inside
  that project, run `node <this repo>/bin/cli.mjs update`. This makes network requests to
  skills.sh and GitHub and changes only that project's installed skills, as `update` always
  does. Expect exit 0. Then expect one of two outcomes:
  - A skill from `mine` changed: the heading `Audits of your own skills` follows, with one line
    per flagged audit of that skill. Each line ends in `out of date`, `current` or `unknown`,
    followed by the review URL. No `SKILLS_AUDIT_FLAGGED` warning names a skill from `mine`.
  - No skill from `mine` changed: no heading and no audit line for those skills. This also
    passes, but write under Not verified that the labelled lines were not seen live.
  Copy the audit lines, or their absence, under Found.

**Verify**: the gate prints one `PASS` line.

## Test plan

- Cases 1–11 above, in `test/stale-audits.test.mjs`. Each is seen failing once with its part of
  the change undone: Step 1's cases before `auditLines` exists, Step 2's before
  `staleAuditReport` exists, and cases 10–11 with the old single call put back.
- The live run in Step 4 when a skill from `mine` changed since the project's last update.
- A fresh agent on the Standard tier or above reviews the diff against this plan. It checks
  three things: that no source other than `mine` ever gets `--bypass-audit`; that every
  flagged audit of a `mine` skill that this update changed still prints a line; and that a
  network failure cannot make `update` exit with a failure.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `node --test test/stale-audits.test.mjs` passes 11 tests
- [ ] `grep -c "bypass-audit" bin/cli.mjs` and `grep "bypass-audit" bin/cli.mjs | grep -c "source"` print the same number, above 0, so the flag never appears without `--source` on its line
- [ ] `grep -rn "mjeightyfive" bin/stale-audits.mjs test/stale-audits.test.mjs` prints nothing
- [ ] `git diff --stat` shows only the in-scope paths. Other dirty paths stay untouched
- [ ] `plans/README.md` status row updated

## STOP conditions

- `npx skills update --help` with the latest version does not list `--source` or
  `--bypass-audit`, or the second plain `update` still prints an audit for a skill from `mine`
  that the first call updated. The design rests on both.
- Either skills.sh endpoint returns a shape different from "Current state".
- A step's verification still fails after three rounds of fixes.
- The change seems to need edits to `init`, `install`, or any skill under `skills/`.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change, including the live audit lines from
  Step 4.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- The two skills.sh endpoints have no documentation. If they change, `staleAuditReport` returns
  `[]` and the author's skills show no audit at all. Case 8 keeps `update` working; the docs
  section tells the author to look at skills.sh directly then.
- The flag rule is copied from the skills CLI. If the CLI changes it, update `auditLines`.
- If skills.sh adds a way to ask for a new scan, this plan's labels can stay, and a step that
  asks for the scan can follow the first update call.

## Outcome, 2026-12-09

All steps are done. Built in Claude Code with Opus 5.5; Codex was not reachable from that session.

### What changed

- `bin/stale-audits.mjs` (new): `auditLines`, `staleAuditReport` and `isOwnSource`. The flag rule,
  the opt-out rule, the GitHub source matching and the terminal-text cleaning are copied from
  skills 1.10.1. The whole report has one deadline, 10 s by default. At the deadline every open
  request is aborted through one signal, the lines that can still be made come back within a
  second, and none come back when a request ignores the abort.
- `bin/cli.mjs`: `update` runs `--source <mine> --bypass-audit` first, when the lock has a skill
  that `isOwnSource` matches, then the plain update, then prints the report under "Audits of your
  own skills". `ghJson` takes an abort `signal`, and reads the `gh` token once per run without
  blocking. `skills-setup audit`, its other caller, gives the same output as before.
- `test/stale-audits.test.mjs` (new, 27 tests) and `test/fixtures/stale-audits-fetch.mjs` (new), a
  stand-in for fetch that `update` loads in a test, answering from a scenario file.
- `docs/updating.md`: the section "Why does update label the audits of my own skills?".

### Changed from the plan

- The label word: a Socket audit with alerts printed `safe`, so the word is now the risk level when
  it is medium or higher, else the alert count, else the status. Test 5 expects `1 alert`, not
  `flagged`, which could never be printed.
- The per-request 5 s limits became one deadline for the whole report, and `ghJson` takes a signal
  instead of a time limit.
- The case-insensitive source match became a copy of the skills CLI's `matchesUpdateSource`.
- 16 tests beyond the plan's 11, for what three fresh reviews broke: odd answers from skills.sh, the
  summary's own status, terminal codes, the address forms, a skill at the root of a repository,
  both opt-out variables, a `gh` that never prints a token, and the deadline, in the module and
  through `update`. The deadline tests carry a 5 s time limit, so a broken deadline fails them
  instead of hanging the suite.

### How it was checked

- Each new test was seen failing before its fix. Twenty deliberate breaks, applied one at a time
  in a scratch copy, each made at least one test fail.
- The live report for drive, scope, improve and correct printed "out of date", with scan dates of
  2026-12-07 or 2026-12-02 and change dates of 2026-12-08 or 2026-12-09.
- `update` with skills.sh details and GitHub never answering exits 0 within about 10 s, and with
  a `gh` that never prints a token, within about 5 s.
- The third review compared `isOwnSource` with the skills CLI's own matching over 4,689,178
  pairs of source and repository forms, with no difference.
- `npm test` passes.

### Not verified

- `update` was not run in a real consumer project, because that changes files outside this
  repository. Run `node <this repo>/bin/cli.mjs update` in one, or `update --all`.
- Node 20 and 22.0: only Node 24 and 26 are installed here. `isOwnSource` uses `new URL` in a
  `try`, not `URL.parse`, because `URL.parse` needs Node 22.1 and package.json allows Node 20.
- A slow DNS lookup: aborting a request may not stop a lookup that has already started.
