# Plan 026: Make the calibration log count the samples it holds, and keep it fed

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/scope/scripts/calibration.mjs bin/calibration.mjs test/calibration.test.mjs test/fixtures/calibration skills/scope/SKILL.md skills/scope/references/estimates.md skills/scope/references/prompts.md docs/scope.md template/overwrites`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 4 / 7 / 12 % of the Max 5x window on Opus 5.5 Medium (guess: the 13 measured samples under the logged names give a ratio of 0.98, so the guess is not scaled). In Codex on Plus: unknown, because the log has no rows for Plus. Run time 1 h to 2 h 10 min (a 2 h 30 min to 5 h guess, scaled by 0.42: the time factor of the 28 time samples that step 2 makes visible, measured on 2026-12-09).
- **Risk**: MED — `skills/scope/scripts/calibration.mjs` is copied into every consumer project, so a key that merges two rows that really differ would skew every project's estimates.
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

A staged run sizes each stage from calibration: the ratio between past estimates and what the
same work actually cost. Two faults keep every estimate a guess. First, `calibration advise`
compares tool and model names exactly, and the log spells the same model two ways and the same
tool three ways. The documented lookup finds 0 of the 13 usage samples that exist, and 7 of the
28 time samples, so plans 022 to 025 called their estimates guesses and scaled run times by 0.30
instead of 0.42. Second, nothing has written a row since 2026-12-08: plan 019 moved the published
text to "estimates and actuals live in the plan file's stage table", but the script still reads
only the log, and the one plan file with a stage table has no numeric actual.

This compounds on every multi-stage task. Each stage is admitted or deferred against the usable
budget by its high estimate, and every stage report's "time left" line is the sum of likely run
times times the time factor. With 0.30 in place of 0.42, every "time left" line is 29 % short, and
every estimate stays unscaled however many tasks run.

## Current state

Files and their roles:

- `skills/scope/scripts/calibration.mjs` — checks, appends to and reads back the usage log
  (`<data>/usage-calibration.jsonl`, where `<data>` is `$SKILLS_DATA_DIR` or `~/.ai`). Copied into
  consumer projects; Node built-ins only.
- `bin/calibration.mjs` — re-exports the script for `node bin/cli.mjs calibration`.
- `test/calibration.test.mjs` and `test/fixtures/calibration/*.jsonl` — its tests and fixtures.
- `skills/scope/references/estimates.md` — the estimate rules every estimating session reads.
- `skills/scope/references/prompts.md` — the prompts `/scope` prints for other sessions.
- `skills/scope/SKILL.md` — `/scope` itself; defines the plan file's stage table.
- `docs/scope.md` — the human description of `/scope`.

The exact name comparison, `skills/scope/scripts/calibration.mjs`:

```js
38  const planKey = (p) => String(p).trim().toLowerCase();
...
197     const groups = new Set(covers.map((e) => `${e.tool}\n${e.model}\n${planKey(e.plan)}`));
198     if (groups.size > 1) problems.push('covers estimates from different tools, models or plans');
199     if (covers.some((e) => e.tool !== row.tool || planKey(e.plan) !== planKey(row.plan))) {
...
253   const mine = result.samples.filter((s) => s.inRatio && s.tool === tool && s.model === model);
...
277   const mine = result.timeSamples.filter((s) => s.tool === tool && s.model === model);
...
298     const key = `${s.tool} / ${s.model} / ${s.plan}`;
```

Plan names are compared through `planKey`; tool and model names are not. The help text asks for
`"tool": "<tool>", "model": "<model>"` (lines 606 and 616) and never says how to spell them.

What the log holds, measured on 2026-12-09 with a read-only summary of `~/.ai/usage-calibration.jsonl`
(221 rows: 46 estimates, 32 results, 143 legacy rows):

| Estimate rows, tool / model / plan | Rows |
|---|---|
| Claude Code desktop / claude-opus-5-5 / Max 5x | 27 |
| Claude Code / Opus 5.5 / Max 5x | 13 |
| Claude Code CLI / claude-opus-5-5 / Team seat or unknown | 3 |
| Claude Code / Haiku 5.5, Cursor / two models | 3 |

The newest estimate and result rows are dated 2026-12-08. What `advise` prints on that log:

| Lookup | Usage line | Time line |
|---|---|---|
| Today, as documented: `--tool "Claude Code" --model "Opus 5.5" --plan "Max 5x"` | `too few samples (0 of 3)` | `scale time estimates by 0.30 (7 samples, measured)` |
| Today: `--tool "Claude Code desktop" --model "claude-opus-5-5" --plan "Max 5x"` | `scale estimates by 0.98 (13 samples, Max 5x, measured)` | `scale time estimates by 0.50 (18 samples, measured)` |
| With a model key only (step 1): `--tool "Claude Code desktop" --model "Opus 5.5"` | `scale estimates by 0.98 (13 samples, Max 5x, measured)` | `scale time estimates by 0.50 (18 samples, measured)` |
| With model and tool keys (steps 1 and 2): `--tool "Claude Code" --model "Opus 5.5"` | `scale estimates by 0.98 (13 samples, Max 5x, measured)` | `scale time estimates by 0.42 (28 samples, measured)` |

The example in `skills/scope/references/estimates.md:133-138` names a command that exists only in
this repository and a figure that was already stale:

```
- The time left is the sum of the remaining stages' likely run times,
  scaled by the time factor that `calibration advise` prints for the tool,
  model and plan that run the stages. Without a factor, give the sum and
  mark it "guess". For example, `node bin/cli.mjs calibration advise --tool
  "Claude Code" --model "Opus 5.5" --plan "Max 5x"` printed "scale time
  estimates by 0.30 (7 samples, measured)" on 2026-12-09.
```

The published text writes nowhere that the script reads. `estimates.md:181-189`:

```
CALIBRATION ROWS
The usage log is the stage table in this project's plan files. Each row
keeps a stage's estimate, written before the stage starts, and its actual %
and run time, filled in at its boundary. Estimates only improve if each
estimate is paired with what it actually cost.
- Before estimating, read the finished rows for this tool, model and plan
  in earlier plan files. With three or more, scale the new estimate by how
  their actuals compared with their likely estimates, and mark the basis
  "measured". With fewer, mark it "guess".
```

That hand arithmetic breaks `/scope`'s own rule, `skills/scope/SKILL.md:183-186`: "A step whose
answer is fixed, such as merging, ranking, deduplicating, counting or comparing before and after,
is a script from the first time, never a model call."

No skill text that an agent follows, in the `SKILL.md` files, their `references/` or `template/`,
tells an agent to run `calibration add`. The command appears only in the script's own help
(`skills/scope/scripts/calibration.mjs:577`, `:591`), which an agent reads only after it has
decided to run the script, and in `README.md`, `docs/scope.md` and `docs/updating.md`. `template/overwrites/` holds only
`improve/OVERWRITES.md`, whose `usage-log` overwrite points plans at the log. History of the
change: `plans/019-clear-snyk-findings-with-per-project-overwrites.md:256` (scope W013: "estimates
and actuals live in the plan file's stage table", via "ten `usage-log*` overwrites") and
`plans/020-overwrites-live-in-each-project.md:35-38` ("The projects get only the two overwrites the
author named ... The other 20 are dropped").

The stage table format, `skills/scope/SKILL.md:117-119`:

```
  Then one table with a row per stage, now and later alike:
  stage | status | done when | tier and effort | estimate, % of window
  (low / likely / high) | actual % | run time, estimated / actual | basis.
```

The only plan file with such a table is `plans/025-remaining-work-after-plan-024.md:34-39`. Its
"Tier and effort" cells hold only a model and effort (`Opus 5.5 High`), and its actual cells hold
`unknown`, `2 to 3, shared with stage 3` or `—`: no row a script could use.

`skills/scope/references/prompts.md:20-22` asks the receiving session for an actual but never for
the reading taken before it starts, without which no actual can be computed:

```
  the git commands to print, and the plan file whose stage row holds its
  estimate. End by asking the receiving session to fill in that row's
  actual % and run time, with its tool and plan, as CALIBRATION ROWS says.
```

`docs/scope.md:19-30` still describes the log as the only store ("Agents append both through
`calibration add`", "prompts printed for other sessions carry the estimate row's id").

Conventions: tests use `node:test` and `assert/strict`; follow the `advise` tests at
`test/calibration.test.mjs:182-204` and the fixture helper `load()` at line 17. Every new export of
the script must also be reachable through `bin/calibration.mjs`.

## Decisions for the author

Record each answer in this section, with the date, before the step that waits on it.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. Estimates and actuals live in the stage table in each plan file, read by the script.
2. "Claude Code desktop" and "Claude Code CLI" count as "Claude Code".

1. **Where do estimates and actuals live?** Steps 6 and 7 wait on this.
   - **The stage table in each plan file, read by the script (recommended)** — pro: matches the
     published text plan 019 chose, writes nothing outside the project, and turns the hand
     arithmetic into a script. Con: only the current project's plans count, so the 13 samples in
     the shared log help only where that log exists, and each stage row must name its tool and plan.
   - **The shared log, appended by the published `/scope` text** — pro: one history across every
     project and tool, with no table parsing. Con: brings back the Snyk W013 finding that plan 019
     cleared.
   - **The shared log, appended through `/scope` overwrites seeded into projects** — pro: the
     published text stays as it is. Con: `template/overwrites/` is seed-only, so a project that
     already has `.agents/overwrites/` never gets it, and it reverses the author's 2026-12-08
     decision in plan 020.
2. **Do "Claude Code desktop" and "Claude Code CLI" count as "Claude Code"?** Step 2 waits on this.
   - **Yes (recommended)** — pro: one subscription limit gets one set of samples: 28 time samples
     instead of 7 or 18. Con: hides a cost difference between the desktop app and the CLI, if one
     exists.
   - **No** — pro: nothing is merged. Con: rows logged from the desktop app stay invisible to the
     documented `--tool "Claude Code"` lookup.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Narrow test | `node --test test/calibration.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |
| Real-log lookup | `node bin/cli.mjs calibration advise --tool "Claude Code" --model "Opus 5.5" --plan "Max 5x"` | see steps 1 and 2 |
| Exports | `grep -n "export" bin/calibration.mjs` | shows how the script is re-exported |

## Scope

**In scope**:
- `skills/scope/scripts/calibration.mjs`
- `bin/calibration.mjs` (only if step 1's export check fails)
- `test/calibration.test.mjs`, `test/fixtures/calibration/` (new fixture files)
- `skills/scope/references/estimates.md`
- `skills/scope/references/prompts.md`
- `skills/scope/SKILL.md` (step 6, option A only: the stage table line)
- `docs/scope.md` (step 7)
- `template/overwrites/scope/OVERWRITES.md` (create; step 6, option C only)

**Out of scope**:
- `~/.ai/usage-calibration.jsonl` and anything else in the data folder. Read it; never write it.
  Never run `calibration add` against the real log; tests use `--file` with a temporary file.
- The savings study code (`savingsReport`, `SAVINGS_*`): the log has no savings rows.
- `template/overwrites/improve/OVERWRITES.md` and every project's `.agents/overwrites/`.
- Plans 019 and 020: they are history.
- Seed-only files: `template/overwrites/` reaches only projects with no `.agents/overwrites/`
  folder. Say so in the report if option C is chosen.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`. Take the message style from
  `git log`.

## Steps

### Step 1: Compare model names through one key

In `skills/scope/scripts/calibration.mjs`, after `planKey` (line 38), add and export:

```js
/** One spelling per model: "claude-opus-5-5" and "Opus 5.5" both become "opus 5.5". */
export const modelKey = (m) => String(m).trim().toLowerCase()
  .replace(/^claude-/, '')
  .replace(/-(\d+)-(\d+)$/, ' $1.$2')
  .replace(/[-_\s]+/g, ' ');
```

Use it wherever a model is compared or grouped: line 197 (`${modelKey(e.model)}` in the group
key), line 253 (`modelKey(s.model) === modelKey(model)`), line 277 (the same) and line 298 (keep
the printed key readable: group by `modelKey`, print the first spelling seen). Then run the export
check; if `bin/calibration.mjs` lists names instead of `export *`, add `modelKey` there.

Add a test after line 204 in `test/calibration.test.mjs`, with a new fixture
`test/fixtures/calibration/spellings.jsonl` copied from `advise.jsonl` in which every `"model":
"opus"` estimate is changed to alternate between `"claude-opus-5-5"` and `"Opus 5.5"`. The test
asserts that `adviseUsage(load('spellings.jsonl'), { tool: 'Claude Code', model: 'Opus 5.5', plan:
'Max 5x' })` prints the same line as the `advise.jsonl` lookup for `opus` prints today, with the
sample count unchanged.

**Verify**: `node --test test/calibration.test.mjs` → `# fail 0`. Then undo only the line 253
change, rerun, and see the new test fail; restore it. Then `node bin/cli.mjs calibration advise
--tool "Claude Code desktop" --model "Opus 5.5" --plan "Max 5x"` → `scale estimates by 0.98 (13
samples, Max 5x, measured)` and `scale time estimates by 0.50 (18 samples, measured)`. If the log
gained rows after 2026-12-09, the counts may be higher, never lower.

### Step 2: Compare tool names through one key (Decision 2)

If Decision 2 is "No", skip to step 3 and say so in the report. If it is "Yes", add and export:

```js
/** One name per tool: "Claude Code desktop" and "Claude Code CLI" are "Claude Code". */
export const toolKey = (t) => String(t).trim().toLowerCase().replace(/^claude code\b.*$/, 'claude code');
```

Use it at lines 197, 199, 253, 277 and 298, as in step 1. Add a test with a fixture row pair whose
estimate says `"tool": "Claude Code desktop"`, asserting that a lookup with `tool: 'Claude Code'`
counts it.

**Verify**: `node --test test/calibration.test.mjs` → `# fail 0`, and the new test fails with the
line 253 `toolKey` call undone. Then `node bin/cli.mjs calibration advise --tool "Claude Code"
--model "Opus 5.5" --plan "Max 5x"` → `scale estimates by 0.98 (13 samples, Max 5x, measured)` and
`scale time estimates by 0.42 (28 samples, measured)` (higher counts allowed, as in step 1).

### Step 3: Say how to spell tool and model, and fix the example command

1. In the help text of `calibration.mjs` (the paragraph after the estimate example, near line
   609), add one sentence: "Write tool and model as the effort table in `estimates.md` names them,
   such as `Claude Code` and `Opus 5.5`; advise compares them through `toolKey` and `modelKey`."
   (Drop the `toolKey` half if step 2 was skipped.)
2. In `skills/scope/references/estimates.md`, replace the sentence at lines 136-138 that starts
   "For example, `node bin/cli.mjs calibration advise" and ends "on 2026-12-09." with:
   "Run it as `node <scope skill folder>/scripts/calibration.mjs advise --tool <tool> --model
   <model> --plan <plan>`; in a project that `skills-setup` set up, the folder is
   `.agents/skills/scope`."

**Verify**: `grep -n "bin/cli.mjs\|2026-12-09" skills/scope/references/estimates.md` → no output.
`node --test test/calibration.test.mjs` → `# fail 0` (the `--help` test at line 524 must still
pass).

### Step 4: Ask the receiving session for its starting reading

In `skills/scope/references/prompts.md`, replace "End by asking the receiving session to fill in
that row's actual % and run time, with its tool and plan, as CALIBRATION ROWS says." with: "Begin
the task by asking the receiving session to read its usage and the time before any work and write
both into that row. End by asking it to fill in the row's actual % and run time, with its tool
and plan, as CALIBRATION ROWS says."

**Verify**: `grep -c "before any work" skills/scope/references/prompts.md` → `1`.

### Step 5: Check that Decision 1 is recorded

Read "Decisions for the author" above. If Decision 1 has no recorded answer, stop here, report
steps 1 to 4 as done, and list Decision 1 under Needs you.

**Verify**: the section names the chosen option and a date.

### Step 6: Carry out the chosen store

Do only the part for the recorded option.

**Option A, the stage table.**
1. In `skills/scope/SKILL.md:118`, change the column `tier and effort` to `model, effort, tool
   and plan, as Opus 5.5 High (Claude Code, Max 5x)`, and after "actuals are filled in at the stage
   boundary" add "as one number".
2. In `calibration.mjs`, add and export `stageSamples(markdown)`. It finds every table whose header
   cells, trimmed and lower-cased, include one starting `estimate, % of window` and one equal to
   `actual %`. For each body row it reads: the model, effort, tool and plan cell with
   `/^(.+?)\s+(low|medium|high|xhigh|max)\s*\((.+?),\s*(.+?)\)$/i`; the estimate cell with
   `/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/` (likely is the middle
   number); the actual cell only when it is one number; the run time cell `<estimated> /
   <actual>`, each `N min`, `N h` or `N h N min`. A row that does not parse is skipped and counted.
   It returns `{ samples, timeSamples, skipped }` in the shapes `checkLog` uses, with `inRatio`
   true when the actual is above 0.
3. Add `--plans <dir>` to `advise`: read every `*.md` file directly inside `<dir>`, add their
   samples to the log's (when the log file exists; a missing log is not an error with `--plans`),
   and print one more line: `stage tables: N rows used, M skipped`.
4. In `estimates.md`, replace lines 186-189 ("- Before estimating, read the finished rows ... mark
   it "guess".") with: "- Before estimating, run `node <scope skill folder>/scripts/calibration.mjs
   advise --tool <tool> --model <model> --plan <plan> --plans plans` and scale by the factor it
   prints, with the basis it names."
5. Tests: a fixture plan file with a four-row stage table: two usable rows, one `unknown` actual,
   one bad estimate cell. Assert 2 used and 2 skipped, and the ratio.

**Option B, the shared log from the published text.**
1. In `skills/scope/SKILL.md`, EXECUTE (lines 214-218), after "Write each stage's estimate in the
   plan file before the stage starts." add "Append it with `node <scope skill folder>/scripts/
   calibration.mjs add estimate --json '<row>'` and keep the id it prints." After "fill in that
   stage's actual % and run time there" add "and append the result with `add result`, covering
   that id."
2. In `estimates.md:182`, replace "The usage log is the stage table in this project's plan files."
   with "The usage log is `<data>/usage-calibration.jsonl`, kept by `scripts/calibration.mjs`; the
   stage table in the plan file repeats each row for the reader."
3. In `prompts.md`, add the estimate id to what each prompt carries.

**Option C, overwrites for the author's projects.**
1. The ten dropped `usage-log*` overwrites were never committed: plan 019 kept them in an
   `overwrites/` folder that plan 020 removed before commit `a7ba7d8`, and
   `git log --all -- overwrites` prints nothing. Rebuild them from the published wording before
   that commit: `git show a7ba7d8^:skills/scope/SKILL.md` and
   `git show a7ba7d8^:skills/scope/references/estimates.md` hold the usage-log text (for example
   `estimates.md` lines 71 and 94 in that commit). Each overwrite's `Find:` is today's text and its
   `Replace:` is the text at `a7ba7d8^`. If a passage cannot be matched one to one, STOP and list
   it under Found.
2. Create `template/overwrites/scope/OVERWRITES.md` in the format of
   `template/overwrites/improve/OVERWRITES.md`, with the `usage-log*` sections whose `Find:` text
   still appears exactly once in `skills/scope/`. List any that no longer match under Found.
3. Print, for the author, the copy command for each existing consumer project; do not run it.

**Verify**: `node --test test/calibration.test.mjs test/overwrites.test.mjs` → `# fail 0`, and for
option A, `node bin/cli.mjs calibration advise --tool "Claude Code" --model "Opus 5.5" --plan
"Max 5x" --plans plans` prints three lines, the last starting `stage tables:`.

### Step 7: Make `docs/scope.md` describe the chosen store

Rewrite `docs/scope.md:19-30` so it names the store Decision 1 chose, the command that reads it,
and, for options B and C, the command that appends. Keep the paragraph's length within 20 %.

**Verify**: for option A, `grep -c "carry the estimate row's id" docs/scope.md` → `0`; for B and
C, `grep -c "calibration add" docs/scope.md` → at least `1`.

### Step 8: Gate and fresh review

Run the gate. Then give a fresh agent on the Standard tier the diff (`git diff`) and these
criteria, never your conclusions: tool and model keys never merge two different models; the
real log is never written; every changed command example runs; the `--help` test still covers
every key.

**Verify**: the gate prints `PASS npm-test`; the review reports nothing that blocks.

## Test plan

- New tests in `test/calibration.test.mjs`: model spellings (step 1), tool names (step 2, if
  chosen), and for option A the stage-table parser (used, skipped, ratio).
- Pattern: the `advise` tests at `test/calibration.test.mjs:182-204`.
- Each new test is run once with its change undone and must fail.

## Done criteria

- [ ] `node --test test/calibration.test.mjs` exits 0 with the new tests
- [ ] The real-log lookup in step 2 (or step 1, if step 2 was skipped) prints the expected lines
- [ ] `grep -n "bin/cli.mjs" skills/scope/references/estimates.md` returns nothing
- [ ] Decision 1's store is carried out, or the plan stopped at step 5 and says so
- [ ] The gate prints `PASS npm-test`
- [ ] A fresh agent reviewed the diff and found nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The excerpts above do not match the files (drift).
- Step 1's real-log lookup prints fewer than 13 usage samples: the key may be wrong.
- A model key merges two names that are different models, such as two version numbers.
- Any step would write to `~/.ai` or `$SKILLS_DATA_DIR`.
- Decision 1 or 2 has no recorded answer when its step comes.
- A check still fails after three rounds of fixes.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Under Found,
give the two real-log `advise` outputs before and after.

## Maintenance notes

- A new tool or model name in the routing tables needs no change here while it follows the
  `modelKey` pattern; a vendor that names models differently needs a test case first.
- Deferred: a marker for handoff rows, so RESERVE in `skills/scope/SKILL.md:82-84` can find "a
  measured handoff result". It waits on Decision 1, because the marker lives in the chosen store.
- Reviewers should check that the help text and `estimates.md` still name the same command.
