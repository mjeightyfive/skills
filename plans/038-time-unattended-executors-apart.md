# Plan 038: Time unattended executor runs apart from interactive stages

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. Do not edit `plans/README.md`: the coordinating
> session updates this plan's row, as "Schedule for plans 036 to 040" there says.
> Run only the narrow tests this plan names; the coordinating session, the one that starts each wave's executors and reviews their work, runs the
> full gate (`npm test`, the command that runs every fast check) at the end of the wave.
>
> **Drift check (run first)**: `git diff --stat 8477a63..HEAD -- skills/scope/scripts/calibration.mjs test/calibration.test.mjs test/fixtures/calibration skills/scope/references/estimates.md skills/scope/SKILL.md skills/explore/SKILL.md`
> Plan 036 changes `estimates.md:70-75`, and plan 039 changes `skills/scope/SKILL.md` lines 3 and
> 93 and `skills/explore/SKILL.md` line 3, before this plan runs; those changes are expected. Any other
> change to an in-scope file since this plan was written: compare the "Current state" excerpts
> against the live code, and on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 Medium (Claude Code) · review: Opus 5.5 High (Claude Code)
- **Estimate**: 2 / 3 / 5 % of the Max 5x 5-hour window, review and coordination included. Basis: a 3 / 5 / 8 guess scaled by 0.6, after steps 6 to 8 were added for plan 040's findings B7, B12 and B19, the measured ratio of window points used to the likely guess over waves 1 to 4 of plans 026 to 035 (24 points against 40, `plans/README.md:121-124`). `calibration advise` was not run while writing this plan, because it needed an approval this session could not get. Run time 1 to 6 min: the measured range of executors in those waves (`plans/README.md:89-90`, `:95-96`, `:103-104`).
- **Risk**: LOW — a new optional key; rows without it behave exactly as today.
- **Depends on**: plans/036 (edits `skills/scope/references/estimates.md` first) and plans/039 (edits `skills/scope/SKILL.md` and `skills/explore/SKILL.md` first); run after both, never in parallel.
- **Category**: bug
- **Planned at**: commit `8477a63`, 2026-12-10

## Goal

`calibration advise` keeps the run times of unattended executor runs apart from those of
interactive stages. An executor run is a session that carries out a written plan with no person
in the loop; an interactive stage is one where the author talks with the session. Until three
executor samples exist, `advise` tells the estimator to give an executor's run time as the
measured range of 0.5 to 6 minutes, not as a scaled guess.

It also takes three findings from plan 040's baseline audit that touch limits and effort, the
same kind of value. The `/scope` session takes its effort from the effort table instead of a
fixed "high" (B7). `/explore`'s default budget comes from the measured cost of past variants when
the log has them (B12). `/scope` and Long runs in `AGENTS.md` give one size for the move to a
fresh session, not two (B19).

## Why this matters

Every executor in the four waves of plans 026 to 035 ran 8 to 70 times faster than its estimate,
even after the estimate was scaled by 0.42, the time factor `calibration advise` printed. Plan
031 ran 5 min 58 s against 50 min to 1 h 40 min (`plans/README.md:95-96`,
`plans/031-make-the-cli-fail-loudly.md:20`); plan 028 ran 40 s against 20 to 45 min
(`plans/README.md:103-104`, `plans/028-carry-state-across-sessions.md:20`). The ten executors ran
from 33 s to 5 min 58 s (`plans/README.md:89-90`, `:95-96`, `:103-104`, `:114`).

The 0.42 factor comes from interactive stages, where a person reads, answers and waits. An
unattended run has none of that. Mixing the two kinds makes every "time left" line in a stage
report wrong for executors, and it would stay wrong as more interactive samples arrive. An
article on agent harnesses, published on 2026-12-08, advises giving a run its real limits; a time
estimate that is 8 to 70 times too long, as the plans 026 to 035 measured, is not a real limit.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [ ] `node --test test/calibration.test.mjs` → `# fail 0`, with the three new tests from the Test plan
- [ ] `node skills/scope/scripts/calibration.mjs advise --tool "Claude Code" --model "Opus 5.5" --plan "Max 5x" --run executor --file test/fixtures/calibration/valid.jsonl` → second line `too few executor time samples (0 of 3): give run time as 0.5 to 6 min, the measured range, not a scaled guess`
- [ ] `node skills/scope/scripts/calibration.mjs advise --tool "Claude Code" --model opus --plan "Max 5x" --file test/fixtures/calibration/advise.jsonl` → the same two lines as recorded in step 1
- [ ] `grep -c "0.5 to 6 min" skills/scope/references/estimates.md` → `1`
- [ ] `node --test test/models.test.mjs test/livebench.test.mjs` → `# fail 0` (the generated regions of `estimates.md` are untouched)
- [ ] `node scripts/session-cost.mjs` → the same six lines as recorded in step 1 (the always-loaded budget does not move), or about 7 tokens lower on every line under Decision 2's second option
- [ ] `grep -c "strongest tier and high effort" skills/scope/SKILL.md` → `0`
- [ ] `grep -c "median cost per row" skills/explore/SKILL.md` → `1`
- [ ] `grep -c "past half the context window" skills/scope/SKILL.md` → `0` under Decision 2's recommended option; under its other option, `grep -c "150k" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:0` and `AGENTS.md:0`
- [ ] `head -1 "$TMPDIR/plan-038/review.txt"` → `BLOCKING: 0`

## Decision for the author

Record the answers here, with the date, before step 2.

**Decided by the author on 2026-12-10**
- Decision 1: an optional `run` key on estimate rows, and an optional "Runs as" column in stage tables.
- Decision 2: `/scope` follows the Long runs rule in `AGENTS.md`, so one size, about 150k tokens or half the context window, is set in one place.

1. **How does a row say it was an executor run?**
   - **An optional `run` key on estimate rows, and an optional "Runs as" column in stage tables
     (recommended)** — pro: old rows stay valid and count as interactive; the kind travels with
     the estimate, which is written before the run. Con: one more key for the estimator to fill in.
   - **Read it from the `stage` text, such as a stage name that starts "executor:"** — pro: no new
     key. Con: a typo in free text silently moves a sample into the wrong group.
2. **Which size moves a session to a fresh one: the one in Long runs, or half the context
   window?** Step 8 waits on this. Long runs (`template/AGENTS.md:69`, `AGENTS.md:93`) says "about
   150k tokens, or half the context window", and plan 036 keeps both. `/scope` says half the
   context window when it has no usage reading (`skills/scope/SKILL.md:226-228`), but its
   delegation test follows Long runs (`:148-150`). On a 1M window that is 150k against 500k.
   - **`/scope` follows Long runs (recommended)** — pro: one size, set in one place, which `/scope`
     already uses at `:148-150`; with no usage reading, a 1M-window session hands off at 150k, not
     500k. Con: such a run hands off earlier, so a long stage may need one more session.
   - **Long runs drops "about 150k tokens"** — pro: about 7 fewer tokens on every request, and
     `/scope` needs no change. Con: on a 1M window, a session runs to 500k before it hands off, and
     every call re-reads up to three times more context.

## Current state

- `skills/scope/scripts/calibration.mjs` checks, appends to and reads the usage log. It is copied
  into every consumer project and uses Node built-ins only.
- Estimate keys, `:19-22`: `'kind', 'id', 'date', 'repo', 'task', 'stage', 'tool', 'model',
  'effort', 'limit', 'plan', 'est_pct', 'est_min', 'basis', 'note'`. Every key in that list is
  required (`:106`, `missing = keys.filter((k) => !(k in row))`), so a new optional key must not
  join it. Unknown keys are refused at `:104`, which already lets `savings` through on result rows:
  `!(row.kind === 'result' && k === 'savings')`.
- Results join estimates at `:196-220`. `:206-207` refuses a result whose covered estimates come
  from different tools, models or plans.
- Time samples, `:242-245`:

  ```js
  if (isNumber(row.duration_min)) {
    const likely = covers.reduce((s, e) => s + e.est_min[1], 0);
    result.timeSamples.push({ line, tool, model, actual: row.duration_min, likely });
  }
  ```

- Stage tables in plan files, `stageSamples` at `:277-330`: a column is found by its header, as
  `const runTime = col((c) => c.startsWith('run time'));` (`:302`). A time sample is pushed at
  `:321`. A new column must not start with "run time", or `:302` would match it.
- `adviseTime`, `:363-369`:

  ```js
  export function adviseTime(result, { tool, model }) {
    const mine = result.timeSamples.filter((s) => toolKey(s.tool) === toolKey(tool) && modelKey(s.model) === modelKey(model));
    if (mine.length >= MIN_SAMPLES && ratioOf(mine) !== null) {
      return `scale time estimates by ${ratioOf(mine).toFixed(2)} (${mine.length} samples, measured)`;
    }
    return `too few time samples (${mine.length} of ${MIN_SAMPLES}): estimate run time as a guess and say so in basis`;
  }
  ```

  `MIN_SAMPLES` is 3 (`:30`).
- The command reads its flags at `:878-879`:
  `calibrationAdvise(file, { tool: arg('--tool'), model: arg('--model'), plan: arg('--plan'), plans });`
  and `calibrationAdvise` prints `adviseTime(result, { tool, model })` at `:676`.
- The help text: the `advise` usage line at `:685`, its description at `:702-713`, and ESTIMATE ROW
  at `:717-727`. `test/calibration.test.mjs:592-615` fails when a key in `ESTIMATE_KEYS` is not
  explained in ESTIMATE ROW or missing from its example.
- `skills/scope/references/estimates.md:117-129` is WINDOW. `:136-142` (STAGE REPORTS) says the
  time left is "the sum of the remaining stages' likely run times, scaled by the time factor that
  `calibration advise` prints". This plan edits only WINDOW.
- Tests: `test/calibration.test.mjs:193-199` checks `adviseTime`; `:201-205` checks the command's
  two lines against `test/fixtures/calibration/advise.jsonl`. Model the new tests on those.
- B7, `skills/scope/SKILL.md:247-250`, THIS SESSION'S MODEL: "Run this session at the strongest
  tier and high effort: it / decides, routes and integrates. The prompts it prints carry their own
  tiers. / If you are running below that, say so in your first reply." The effort table already
  names the Deep planner and its effort (`skills/scope/references/estimates.md:44`, "Fable 5.2
  High"), so "high effort" is a second, fixed copy that no measurement can move.
- B12, `skills/explore/SKILL.md:43-46`: "The budget is the cap I name, as % of the usage window.
  Without one, / use a third of the usable budget and say so in the / first reply. Inside the cap,
  trying every option comes before spending / less. The reserve still holds." The log's cost
  column is named at `:84-85` ("cost, % of window"), and `:92-94` says it holds the measured usage
  per variant, or "unknown". This repository has no `plans/experiments.md`, so no costs exist here
  to measure; the rule must read them in each project at run time.
- B19, `skills/scope/SKILL.md:226-228`: "With no usage reading, the context window is the only
  meter. Update the / plan file after every chunk instead of every stage, and go to HANDOFF at /
  the first stage boundary past half the context window." `:148-150` says instead "past the size
  at which Long runs in AGENTS.md moves to a / fresh session". After plan 036, Long runs in
  `template/AGENTS.md` says "past about 150k tokens or half the context window".

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Narrow tests | `node --test test/calibration.test.mjs` | `# fail 0` |
| Advise, as today | `node skills/scope/scripts/calibration.mjs advise --tool "Claude Code" --model opus --plan "Max 5x" --file test/fixtures/calibration/advise.jsonl` | two lines; record them in step 1 |
| Session cost | `node scripts/session-cost.mjs` | six profile lines; record them in step 1 |

## Scope

**In scope**: `skills/scope/scripts/calibration.mjs`, `test/calibration.test.mjs`,
`test/fixtures/calibration/executor.jsonl` (create), `skills/scope/references/estimates.md`
(WINDOW only), `skills/scope/SKILL.md` (lines 226-228 and 247-250 only), `skills/explore/SKILL.md`
(lines 43-46 only). Only under Decision 2's second option: `template/AGENTS.md` (the Long runs
sentence named in step 8 only) and `AGENTS.md` (only through `node scripts/sync-agents-md.mjs`),
instead of `skills/scope/SKILL.md` lines 226-228.

**Out of scope**:
- `adviseUsage` and every usage sample: window points do not depend on whether a person waits.
- STAGE REPORTS and every other section of `estimates.md`: plan 036 edited the role bullets, and
  STAGE REPORTS already defers to what `advise` prints.
- `bin/calibration.mjs`: it re-exports the script and needs no change.
- Existing rows in any usage log: they stay valid and count as interactive.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with the
  in-scope paths you changed in `git add`. The author commits after the review.

## Steps

### Step 1: Record today's output

Run the two "as today" commands from the table above and copy their output into your report.

**Verify**: the advise command prints `scale estimates by 1.14 (3 samples, Max 5x, scaled)` and
`scale time estimates by 1.30 (3 samples, measured)`.

### Step 2: Accept an optional `run` key on estimate rows

In `calibration.mjs:104`, let `run` through on estimate rows, as `savings` is let through on result
rows. In `rowProblems`, refuse any value other than `"executor"` or `"interactive"`. In the join
(`:196-220`), refuse a result whose covered estimates have different `run` values, with the
message `covers estimates from executor and interactive runs`. At `:244`, add
`run: covers[0].run ?? 'interactive'` to the time sample.

**Verify**: `node --test test/calibration.test.mjs` → `# fail 0` (old rows still pass).

### Step 3: Read a "Runs as" column in stage tables

In `stageSamples`, find a column whose header is `runs as`. When a row's cell there is `executor`,
the time sample at `:321` gets `run: 'executor'`; otherwise `run: 'interactive'`.

**Verify**: `grep -c "runs as" skills/scope/scripts/calibration.mjs` → at least `1`.

### Step 4: Advise executor run time apart

Change `adviseTime` to take `{ tool, model, run = 'interactive' }` and filter on `run` as well.
When `run` is `executor` and there are fewer than `MIN_SAMPLES` samples, return:
`too few executor time samples (<n> of 3): give run time as 0.5 to 6 min, the measured range, not a scaled guess`.
With enough samples, return `scale executor time estimates by <ratio> (<n> samples, measured)`.
The interactive lines stay word for word as today.

At `:878-879`, read `--run` and pass it on; refuse a value other than `executor` or
`interactive`, through `die`. Add `[--run executor|interactive]` to the usage line at `:685`, and
two sentences to the `advise` description at `:702-713`: what `--run` selects, and that the
default is `interactive`. In ESTIMATE ROW (`:717-727`), explain `run` as optional, with its two
values and its default.

**Verify**: the two advise commands in Done criteria print the expected lines.

### Step 5: Say it in WINDOW

In `skills/scope/references/estimates.md`, WINDOW (`:117-129`), add one bullet at the end:

```
- An unattended executor's run time is timed apart from interactive stages:
  give its estimate row "run": "executor", or "executor" in a stage table's
  "Runs as" column, and read it with `calibration advise --run executor`.
  Until that prints a measured factor, give its run time as 0.5 to 6 min,
  the range ten executors took on 2026-12-09, not a scaled guess.
```

**Verify**: `grep -c "0.5 to 6 min" skills/scope/references/estimates.md` → `1`.

### Step 6: Take the `/scope` session's effort from the effort table

This step comes from plan 040's baseline audit, finding B7. In `skills/scope/SKILL.md:248-249`,
replace "Run this session at the strongest tier and high effort: it / decides, routes and
integrates." with the two lines below, and keep `:250` as it is:

```
Run this session as the Deep planner in the effort table in
references/estimates.md: it decides, routes and integrates.
```

The effort then lives in one place, the table, so a measured change to it reaches `/scope` too.
The measurement itself is not part of this plan; see Maintenance notes.

**Verify**: `grep -c "strongest tier and high effort" skills/scope/SKILL.md` → `0`;
`grep -c "Deep planner in the effort table" skills/scope/SKILL.md` → `1`.

### Step 7: Size `/explore`'s default budget from its log

This step comes from plan 040's baseline audit, finding B12. In `skills/explore/SKILL.md:43-46`,
replace the bullet that starts "The budget is the cap I name" with:

```
- The budget is the cap I name, as % of the usage window. Without one,
  take the median cost per row of the log's rows with a measured cost,
  times the number of hypotheses, at most a third of the usable budget.
  With fewer than three such rows, use a third of the usable budget.
  Say which in the first reply. Inside the cap, trying every option
  comes before spending less. The reserve still holds.
```

Keep "median cost per row" on one line, so the Done check finds it.

**Verify**: `grep -c "median cost per row" skills/explore/SKILL.md` → `1`.

### Step 8: Give one size for the move to a fresh session

This step comes from plan 040's baseline audit, finding B19, and follows Decision 2. It is in this
plan, in wave 2, and not in a wave 1 plan, because its two options edit two files that two
different wave 1 plans own: `skills/scope/SKILL.md` (plan 039) and `template/AGENTS.md` (plan 036).
Any wave 1 home would make two plans in that wave touch one file under one of the options.

- **Recommended option.** In `skills/scope/SKILL.md:227-228`, replace "go to HANDOFF at / the
  first stage boundary past half the context window." with "go to HANDOFF at / the first stage
  boundary past the size at which Long runs in AGENTS.md / moves to a fresh session.", the same
  words as `:148-150`.
- **Other option.** In `template/AGENTS.md`, in the Long runs paragraph plan 036 wrote, replace
  "past about 150k tokens or half the context window" with "past half the context window". This
  replaces text and adds none. Then run `node scripts/sync-agents-md.mjs`. If plan 036's step 6
  already dropped "or half the context window", STOP: the two sizes then already differ in another
  way, and the decision needs asking again.

**Verify**: recommended option: `grep -c "past half the context window" skills/scope/SKILL.md` →
`0`. Other option: `grep -c "150k" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:0` and
`AGENTS.md:0`, and `node scripts/sync-agents-md.mjs --check` → exit 0.

### Step 9: Fresh review

The coordinating session gives a fresh agent on Opus 5.5 High the diff of the in-scope paths,
including the new fixture, and these criteria, never the executor's report:

- A log with no `run` key gives exactly the output it gave before.
- An executor sample never enters the interactive ratio, and the other way round.
- A stage-table column named "Run time" is still read as run time, not as "Runs as".
- A bad `run` value is refused with a message that names the key.
- `/scope`'s session effort and its handoff size now point at one source each, the effort table
  and Long runs, and no other line in `skills/scope/SKILL.md` changed.
- `/explore`'s new budget rule falls back to a third of the usable budget when the log has fewer
  than three measured costs, and never exceeds that third.

The reviewer runs `advise` on a log it writes itself with three executor samples, and writes its
verdict to `$TMPDIR/plan-038/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-038/review.txt"` → `BLOCKING: 0`.

## Test plan

In `test/calibration.test.mjs`, next to `:193-205`, with a new fixture
`test/fixtures/calibration/executor.jsonl` that holds three interactive and three executor
estimates for `Claude Code` / `opus`, each with a result:

1. `adviseTime` with `run: 'executor'` gives the executor ratio, and without `run` gives the
   interactive ratio; the two differ.
2. With one executor sample, `adviseTime` with `run: 'executor'` returns the "0.5 to 6 min" line.
3. `checkLog` refuses an estimate with `"run": "batch"`, and a result that covers one executor and
   one interactive estimate.

Run each new test once with steps 2 to 4 undone and record that it failed. A test that passes
either way is deleted. The existing tests at `:193-205` must pass unchanged.

## STOP conditions

- The quoted lines do not match the files (drift), apart from plan 036's edit to
  `estimates.md:70-75`.
- An existing test in `test/calibration.test.mjs` needs a changed expected value to pass.
- Plan 036 or plan 039 is not DONE in `plans/README.md`.
- Decision 2 has no recorded answer when step 8 starts.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- The 0.5 to 6 min range is a measurement from ten runs on one day. Once three executor samples
  exist for a tool and model, the measured factor replaces it; then delete the range from the
  message and from WINDOW.
- `/scope`'s printed prompts (`skills/scope/references/prompts.md`) ask the receiving session to
  log its estimate. A later change can ask it to add `"run": "executor"` when it runs unattended.
- The always-loaded budget does not move: `estimates.md` loads only when a session reads it, and
  `/scope` and `/explore` set `disable-model-invocation: true`, so their bodies load only when
  called. Under Decision 2's second option, the always-loaded cost falls by about 7 tokens.
- B7 asks for a measurement this plan does not run: compare the coordinating session's usage at
  high and at medium effort, from the `effort` key that calibration rows already record
  (`skills/scope/scripts/calibration.mjs:19-22`). If medium costs less with no loss, change the
  Deep planner's effort through `skills-setup models`; step 6 makes `/scope` follow it.
