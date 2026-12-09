# Plan 034: Make seven checks able to fail, and keep the gate from waiting out real deadlines

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- test/generic.test.mjs test/skills.test.mjs test/routing.test.mjs test/livebench.test.mjs test/models.test.mjs test/stale-audits.test.mjs test/skill-links.test.mjs test/skill-commands.test.mjs bin/stale-audits.mjs bin/cli.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. Plans 027 and 031 change some of
> these files on purpose.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 3 / 6 / 10 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 50 min to 1 h 40 min (a 2 to 4 h guess scaled by 0.42, the measured time factor from plan 026).
- **Risk**: LOW — tests only, plus one test-only deadline setting.
- **Depends on**: plans/027 and plans/031 (both change tests in scope; run after them)
- **Category**: tests
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

The gate, `npm test`, is the one check every change must pass, and it runs after every change of
every task. Seven of its checks cannot fail on the change they exist to catch, and one test file
sets its run time. The gate passed in 18.7 s on 2026-12-09; `test/stale-audits.test.mjs` alone
took 17.7 s, because two tests wait out the real 10 s and 5 s deadlines (10.3 s and 5.2 s). The
LiveBench tests compare the live data files with a fixed release, so the next one-command refresh
that plan 022 built turns the gate red for a reason no executor can fix inside its own plan.

This compounds on long tasks: a gate that waits 15 s runs dozens of times per task, and a check
that cannot fail lets a broken rule ship into every project's `AGENTS.md`.

## Current state

- `test/generic.test.mjs:13-14` and `:28` — the author-name allowlist removes four file groups from
  every check, not only the author-name one:

  ```js
  // The author is named where a licence or a package needs it, and a fork names its source.
  const ALLOWED = [/^LICENSE$/, /^package\.json$/, /^\.claude-plugin\//, /^skills\/[^/]+\/UPSTREAM\.md$/];
  ...
  const checked = () => files().filter((f) => !ALLOWED.some((re) => re.test(f)) && f !== 'test/generic.test.mjs');
  ```

  `checked()` is used by the home-path test (line 53), the author-name test (74) and the
  consumer-name test (86). So a home path or a consumer project's name written into
  `package.json`, `.claude-plugin/` or an `UPSTREAM.md` cannot fail the gate.
- `test/skills.test.mjs:24-26` — the stale `/command` test scans `template/AGENTS.md`, `AGENTS.md`,
  `README.md`, `docs/*.md` and `skills/*/SKILL.md`, not `skills/*/references/*.md`, which agents
  load at run time.
- `test/routing.test.mjs:26` — refs that are not declared are filtered out before any check, so a
  misspelled or renamed skill in a routing rule passes:
  `const skillRefs = (text) => (text.match(/\b[a-z][\w-]*\/[\w-]+/g) ?? []).filter((ref) => declared.has(ref));`
- `test/livebench.test.mjs:61-62` compares the live file with a fixed release:

  ```js
  test('the committed snapshot is the 20261106 fixture, scored', () => {
    assert.equal(readFileSync(join(ROOT, 'data', 'livebench.json'), 'utf8'), formatSnapshot(snapshot));
  ```

  `:219-220` and `:226` test `staleHandEntered` on the live `data/models.json` with fixed dates
  (`'2027-03-01'` gives 2 warnings, `'2026-12-20'` gives none), so a new hand-entered source or
  date changes the count. `:183-184` expect `Opus 5.5 planner 69.7 → 69.7, quota 1.3% → 1.3%`,
  because the fake site serves the same figures for both releases, so swapped or stale values pass.
- `test/models.test.mjs:170-174` — `const scopeRegions = () => ({ ... })` takes no argument, yet
  line 212-213 passes it `pair(loadSnapshot(ROOT), policy)`, which is ignored. No test checks that
  the committed `docs/improve.md` and `docs/models.md` regions match the committed snapshot: the
  rewrite test at line 186 copies only `docs/improve.md` and `docs/agents.md`, into a temporary
  folder, with a frozen board.
- `test/stale-audits.test.mjs` — the two slowest tests: "update finishes within its deadline when
  skills.sh details and GitHub never answer" (10,292 ms) and "a gh that never prints a token
  cannot hold update past its deadline" (5,236 ms). The deadline is fixed in `bin/stale-audits.mjs`
  (10 s, near line 193); the CLI tests cannot shorten it.
- `test/skill-links.test.mjs:50-52` — the self-test text wraps its missing path in a markdown link,
  which another pattern already finds, so breaking the bare-path pattern `SKILL_PATH` leaves the
  self-test green:
  `const text = 'See [references/gone.md](references/gone.md), then \`.agents/skills/scope/references/gone.md\`.';`
- `test/skill-commands.test.mjs:47-48` — the one-command-per-line lint checks `depth === 0` before
  it subtracts the closing brackets on the same line, so `)" && git push -u origin HEAD` after a
  multi-line block passes:

  ```js
  if (depth === 0 && /&&\s*\S/.test(flat)) found.push(file + ':' + (i + 1) + ': ' + line.trim());
  depth = Math.max(0, depth + (flat.match(/\(/g) || []).length - (flat.match(/\)/g) || []).length);
  ```

## Decision for the author

Record the answer here, with the date, before step 4.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. A round trip guards `data/livebench.json`: the file equals `formatSnapshot` of itself as loaded.

1. **What should guard the committed `data/livebench.json`?** Step 4 waits on this.
   - **A round trip: the file equals `formatSnapshot` of itself as loaded (recommended)** — pro:
     still catches a hand edit, and a refresh keeps the gate green. Con: no longer proves the
     file came from the 20261106 fixture.
   - **Keep the fixture comparison, and update the fixture with every refresh** — pro: an exact
     check of the scoring. Con: every refresh turns the gate red until someone replaces the
     fixture by hand.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| One test file | `node --test test/<file>.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: the test files in the drift check, `bin/stale-audits.mjs` and `bin/cli.mjs` (only to
read a test deadline from the environment).

**Out of scope**: `data/` files, any network call, and every expected value not named below.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

Every step adds or changes a check. Before each fix, show the gap: make the change the check
should catch (in a scratch copy of the file, or undone at once) and record that the old check
passed it and the new one fails it.

### Step 1: Apply the allowlist only to the author-name test

In `test/generic.test.mjs`, rename `checked` to `checkedForAuthor` and use it only in the
author-name test (line 74). Give the home-path test (53) and the consumer-name test (86) a new
`const checkedAll = () => files().filter((f) => f !== 'test/generic.test.mjs');`. In
`consumerNames` (lines 40-50), keep the line when it has no colon
(`const sep = l.lastIndexOf(':'); return basename(sep === -1 ? l : l.slice(0, sep));`), and in the
consumer test skip when `!names || names.length === 0`.

**Verify**: `node --test test/generic.test.mjs` → `# fail 0`. Gap shown: in a scratch copy of the
repository (`cp -r` into the task temp folder), add an absolute home path to
`skills/improve/UPSTREAM.md`; the old test passes it, the new one fails.

### Step 2: Scan the reference files for stale commands

In `test/skills.test.mjs:24-26`, replace the `skills/*/SKILL.md` part with every `.md` file under
`skills/`, found recursively (reuse the `markdownFiles` helper pattern from
`test/skill-links.test.mjs:14-20`).

**Verify**: `node --test test/skills.test.mjs` → `# fail 0`; a stale `/command` added to a
reference file in a scratch copy fails it.

### Step 3: Fail on a routing ref that is not declared

In `test/routing.test.mjs`, add a test: for every rule in `manifest.routing`, every match of
`/\b[a-z][\w-]*\/[\w-]+/g` whose part before the slash is a key of `manifest.sources` must be in
`declared`.

**Verify**: `node --test test/routing.test.mjs` → `# fail 0`; renaming one ref in a scratch copy
of `skills.json` fails it.

### Step 4: Stop pinning the live data to a fixed release (Decision 1)

1. For the round-trip option, replace the test at `test/livebench.test.mjs:61-62` with one that
   asserts `readFileSync(join(ROOT, 'data', 'livebench.json'), 'utf8')` equals
   `formatSnapshot(loadLiveBench(ROOT))`. For the fixture option, leave it and add a maintenance
   note to plan 022's refresh section in `docs/models.md` instead: skip item 1.
2. In the `staleHandEntered` tests (`:219-226`), build a synthetic routing object with two
   hand-entered sources and fixed dates instead of `policy.routing`.
3. In the fake site for the `20261120` release, change one routed model's score so the expected
   line shows two different numbers, and update `:183-184` to that line. Name the change under
   Changed.

**Verify**: `node --test test/livebench.test.mjs` → `# fail 0`; swapping the before and after
values in the printing code fails it.

### Step 5: Check the committed docs against the committed snapshot

In `test/models.test.mjs`, remove the ignored argument at line 212-213 (call `scopeRegions()`).
Add a test: copy `docs/improve.md`, `docs/agents.md`, `docs/models.md` and the `estimates.md`
reference into a temporary root, run `rewriteFiles(root, pair(loadSnapshot(ROOT), policy), policy,
livebench)`, and assert it returns an empty list.

**Verify**: `node --test test/models.test.mjs` → `# fail 0`; a changed cell in a scratch copy of
`docs/improve.md`'s region fails it.

### Step 6: Let the deadline tests use a short deadline

In `bin/stale-audits.mjs`, read the deadline from `process.env.SKILLS_SETUP_AUDIT_DEADLINE_MS`
when it is a positive integer, else keep 10 s; do the same for the 5 s `gh` limit with
`SKILLS_SETUP_GH_DEADLINE_MS` wherever it is set (`grep -rn "5_000\|5000" bin/stale-audits.mjs
bin/cli.mjs`). In the two slow tests, set both to `300` and scale their time limits (`seconds <
15`, `seconds < 12`) down to `seconds < 3`.

**Verify**: `node --test test/stale-audits.test.mjs` → `# fail 0` in under 5 s; removing the env
setting makes the two tests slow again, as before.

### Step 7: Make the two lint self-tests able to fail

1. In `test/skill-links.test.mjs:50`, change the text so the missing path appears once as a bare
   backticked path, `` `references/gone.md` ``, not inside a markdown link.
2. In `test/skill-commands.test.mjs:47-48`, compute the new depth first and check
   `/&&\s*\S/` against the depth before the line only when the line itself does not open a
   bracket; add cases `')" && git push -u origin HEAD'` after a multi-line block and
   `') && node y'`, which must be reported.

**Verify**: both files `# fail 0`; breaking `SKILL_PATH` now fails the first; the new cases fail
on the old order of the two lines.

### Step 8: Gate and fresh review

Run the gate. Give a fresh agent on the Standard tier the diff and these criteria: no assertion was
loosened except the ones named under Changed; each changed check was seen failing on the gap it
covers; no test reaches the network.

**Verify**: `PASS npm-test`, and the gate is faster than 18.7 s; the review lists nothing blocking.

## Test plan

Every step is a test change; each records the gap it closes, as the note before step 1 says.

## Done criteria

- [ ] Steps 1 to 7 done, each with its gap shown failing
- [ ] `node --test test/stale-audits.test.mjs` takes under 5 s
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift beyond plans 027 and 031).
- A step would change `data/` or call the network.
- A real finding appears: a check made able to fail now fails on the committed files. Report the
  hits; do not fix them in this plan.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Give the
gate's run time before and after.

## Maintenance notes

- The two deadline variables are for tests; production code keeps its defaults.
