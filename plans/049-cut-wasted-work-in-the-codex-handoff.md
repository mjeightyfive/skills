# Plan 049 — Cut wasted work in the Codex handoff

Codex rereads instructions it already has, and the coordinating session spends several turns checking whether the right executor finished. Shorter prompts, accurate timing and a script that checks the correct thread will remove that work.

> **Executor instructions** — Read this plan in full before starting. Work from the repository root. Run each step's focused checks first and `npm test` last. Stop at any STOP condition. Update row 049 in `plans/README.md` after each verified step unless the coordinating session owns that row.
>
> Do not stage, commit, change branches or push.

**Drift check** — Run this first. Compare any changes with Current state and stop on a mismatch.

```bash
git -c core.fsmonitor=false diff --stat b01917c..HEAD -- skills/scope/references/prompts.md skills/scope/references/estimates.md skills/scope/references/executors.md skills/scope/scripts/calibration.mjs skills/scope/scripts/check-executor.mjs skills/drive/scripts/run-log.mjs skills/drive/references/long-commands.md skills/drive/UPSTREAM.md test/skill-commands.test.mjs test/calibration.test.mjs test/check-executor.test.mjs test/run-log.test.mjs test/codex-handoff.test.mjs test/fixtures/codex-usage plans/049-cut-wasted-work-in-the-codex-handoff.md plans/README.md
```

## Status

- **Priority** P1 · **Effort** L · **Risk** MED · **Category** perf
- **Tier and model** Standard — plan with gpt-6.3-astra High (Codex) · execute with gpt-6.3-astra Medium (Codex) · check and review with Opus 5.5 Medium (Claude Code).
- **Fallback** Opus 5.5 High for planning and Opus 5.5 Medium for execution in Claude Code when Codex is missing or full. Obtain a fresh review from another model family before marking a step verified.
- **Depends on** plans 032, 038, 043, 047 and 048 for runner status, separate executor timing, Codex handoffs, planner resumes and model selection. All are complete.
- **Planned at** commit `b01917c`, 2026-12-15.
- **Estimate** including planning and five reviews, 1 / 2.25 / 5% of the ChatGPT Pro 5x week and 5 / 9 / 16% of the Claude Max 5x five-hour window. About 28 to 81 minutes of agent time.

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Planning | Done | Draft and questions returned | interactive | gpt-6.3-astra High (Codex, Pro 5x) | 0.4 / 0.73 / 1.2 | 1 | 5 to 10 min / 4 min 39 s | Picker 0.7293% per plan. Weekly reading 4% to 5%, rounded. The review stayed at 4%. |
| Planner resume | Done, checked in Claude Code | Plan and index agree with both answers | interactive | gpt-6.3-astra High (Codex, Pro 5x) | 0.1 / 0.27 / 0.8 | 0 (5% before and after; the reading rounds to whole numbers) | 2 to 5 min / 3 min 19 s | Guess for a shorter turn on the same thread. Runner time 198,694 ms. |
| Step 1 | Done 2026-12-15; three new tests failed on the old prompts; gate 500 of 500 outside the sandbox | Prompts reuse loaded rules | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 0.1 / 0.25 / 0.6 | 0 (5% before and after; the reading rounds to whole numbers) | 0.5 to 6 min / 2 min 18 s | Picker 0.2443% per step, rounded up. Measured time range. Two preflight tests failed only in the sandbox (process lookup). |
| Review 1 | Done 2026-12-15: nothing blocking. Claude Code closed both test gaps it found: a read of `CLAUDE.md` or "the rules file", and the rule moved out of the indented brief now fail. It also fixed the resume prompt's paths, which were relative to the repository root while the resume runs in `plans/` | Prompt and session-cost checks pass | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 1 / 2 | unknown (no Claude reading) | 2 to 4 min / 1 min 57 s | Scaled guess. The time is the reviewer's own run. |
| Step 2 | Done 2026-12-15; three new tests failed on the old parser; gate 503 of 503 outside the sandbox; live executor factor 0.83 from 6 samples once this row's own actual counts | Exact and rough durations count | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 0.1 / 0.25 / 0.6 | 0 (5% before and after; the reading rounds to whole numbers) | 0.5 to 6 min / 2 min 38 s | Picker 0.2443% per step, rounded up. Measured time range. Two preflight tests failed only in the sandbox (process lookup). |
| Review 2 | Done 2026-12-15: nothing blocking. The new tests fail on the old parser; the historical factor is 0.84 by hand. The Claude time factor moved from 0.42 (32 samples) to 0.44 (35) because three interactive rows with `about` or seconds now count. Left as they are: `1 h 70 min` reads as 130, `0 s` reads as 0, and only lowercase `about` counts | Historical samples and exclusions agree | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 3 | unknown (no Claude reading) | 3 to 6 min / 4 min 17 s | Scaled guess. The time is the reviewer's own run. |
| Step 3 | Done 2026-12-15; the new checks failed before their protections existed; gate 549 of 549 outside the sandbox | The checker identifies the correct turn and changes | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 0.1 / 0.25 / 0.6 | 0 (5% before and after; the reading rounds to whole numbers) | 0.5 to 6 min / 10 min 20 s | Picker 0.2443% per step, rounded up. Measured time range. Two runs: 7 min 56 s, then 2 min 24 s for the review fixes (a full path to `codex` accepted; twelve protections each got a test that fails without it; 61 checker tests). Two preflight tests failed only in the sandbox (process lookup). |
| Review 3 | Done 2026-12-15: nothing unsafe. Overlap, turn boundary, path boundary and wrong sandbox all held on real and synthetic records. Sent back once to the Step 3 thread: a full path to `codex` was rejected, and twelve protections had no test of their own. Left as a note: files that git ignores are not watched | Concurrent and incomplete runs cannot pass incorrectly | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 4 | unknown (no Claude reading) | 5 to 10 min / 6 min 34 s | Scaled guess. The time is the reviewer's own run. |
| Step 4 | Done 2026-12-15; the new runner and example checks failed first; gate 573 of 573 outside the sandbox. Both resumes that followed passed their brief with `--stdin` and Codex received it | The runner delivers file input to launches and resumes | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 0.1 / 0.25 / 0.6 | 0 (5% before and after; the reading rounds to whole numbers) | 0.5 to 6 min / 5 min 52 s | Picker 0.2443% per step, rounded up. Measured time range. Two turns on one thread: the runner (3 min 16 s) while Review 3 ran, then the examples (2 min 36 s). |
| Review 4 | Done 2026-12-15: nothing blocking. Exact bytes arrived through `--stdin`; a directory, a named pipe, `/dev/null` and an unreadable file were refused before the child started; timeouts and the git refusal still work; the input never shows in the status file or the log header. Three removed checker protections each broke their test. Claude Code added the two missing executable-name cases, `./codex` and `codexx`. Left as a note: `--stdin --odd` reads as a missing value; `./--odd` works | Input, timeout and process handling pass | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 4 | unknown (no Claude reading) | 4 to 8 min / 2 min 54 s | Scaled guess. The time is the reviewer's own run. |
| Step 5 | Done 2026-12-15; each of the 20 offline tests failed with its protection removed; gate 595 of 595 outside the sandbox | The complete handoff runs offline | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 0.1 / 0.25 / 0.6 | 0 (5% before and after; the reading rounds to whole numbers) | 0.5 to 6 min / 5 min 29 s | Picker 0.2443% per step, rounded up. Measured time range. Brief passed with `--stdin`. Two preflight tests failed only in the sandbox (process lookup). |
| Review 5 | Done 2026-12-15: nothing blocking. Dropping `--stdin` or `--json` from an example, ignoring the input in the runner, accepting an earlier turn and picking the newest session file each broke at least one test. No wrong `complete` was found. Two gaps are listed under "Left after the build" | Offline journeys and all repository checks pass | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 3 | unknown (no Claude reading) | 4 to 8 min / 6 min 31 s | Scaled guess. The time is the reviewer's own run. |

At drafting time, Codex reported 5% of its weekly window used, resetting on 2026-12-21 at 22:10 UTC. All five steps fit with a 15% shared-account reserve. Claude usage and reset are unknown. One fresh window per tool covers the high estimate.

The picker estimates 0.7293% per High plan and 0.2443% per Medium coding step. Five steps and the plan cost an estimated 1.9508% before the resume and rounding. The likely estimate allows 0.27% for the resume and rounds each step to 0.25%. The bounds are guesses. Whole-point readings can hide a small cost or overstate it.

Calibration has one Codex usage sample, this plan's own Planning row, and one executor time sample. It needs three of each. Claude has 13 usage samples and 32 time samples, giving factors of 0.98 and 0.42 respectively.

Preflight before the build, 2026-12-15 at `91f98bd`: ready, 8 pass, 0 fail, in the author's account in the Claude app, attended mode. The gate passed on the untouched tree, 497 of 497. The Codex weekly window read 5% used.

Read usage and session age before each stage. Record actuals separately. After Step 2, run calibration again and use the measured executor factor for remaining time forecasts. Keep the original estimates for comparison.

## Decisions on 2026-12-15

The author settled both choices.

1. **Include rough times.** Count completed durations with seconds and those prefixed by `about`. Record exact times whenever measured. Exclude partial times, ranges and `unknown` from actuals.
2. **Use the CLI for every Codex handoff.** The command-line interface (CLI) runs through the runner with JSON events for every draft, resume, review correction and executor step. Remove the plugin route from the handoff instructions.

## Why does this matter?

One measured Codex review reread about 4,400 tokens of repository instructions. Those instructions stayed in the conversation for another 34 calls. That accounts for roughly 150,000 of 2.19 million input tokens, about 7%, mostly cached.

The draft for this plan asked Codex to use the instructions already loaded. It made no full read of `AGENTS.md`. The filename appeared only in a search pattern. The first call used 16,079 input tokens, compared with 16,075 in the review. The saving starts on calls after the avoided read. The 7% figure describes repeated input in that review. Its effect on weekly usage is unknown.

The handoff also discards useful timing measurements, can mistake another session's completion for its own and documents a resume command that supplies empty input.

The first two changes recover known waste. The remaining three make handoffs reliable enough to automate their routine checks.

## Words used in this plan

- **Thread**: one Codex conversation. It keeps its ID when it is resumed.
- **Turn**: one request and its answer inside a thread. Each resume adds a turn.
- **Session log**: the file Codex writes for each thread under `~/.codex/sessions/`. Its name ends with the thread ID.
- **Runner**: `skills/drive/scripts/run-log.mjs`. It runs a command, keeps the full output in a log and prints one line.
- **Picker**: `skills/scope/scripts/pick-model.mjs`. It chooses the model and effort for a step.
- **Calibration**: `skills/scope/scripts/calibration.mjs`. It compares estimated and actual usage and time in the plans' stage tables.
- **Sandbox**: the limits Codex runs under, such as read-only, or write access to named folders only. A folder Codex may write to is a **writable root**.
- **HEAD**: the commit the checkout is on.
- **Fixture**: a prepared file or fake program that a test uses in place of the real one.
- **Fresh review**: a check of a change by a new agent that did not write it, as `skills/drive/references/fresh-review.md` says.
- **Weekly window**: the share of the ChatGPT Pro weekly allowance used so far. The **reserve** is the part of a window kept free for a handoff.

## Current state

| Location | What to check before editing |
|---|---|
| `skills/scope/references/prompts.md:18–25,40,63` | Prompts ask for the rules file first. Both the planner and reviewer explicitly say `Read AGENTS.md`. |
| `skills/scope/scripts/calibration.mjs:273–288` | `minutesOf()` accepts hours and minutes. `estimatedMinutesOf()` takes the midpoint of an estimate range. |
| `skills/scope/scripts/calibration.mjs:338–345,389–397` | `stageSamples()` reads the actual duration separately. `adviseTime()` requires three matching samples. |
| `skills/scope/references/estimates.md` | WINDOW gives the provisional executor range. CALIBRATION ROWS gives no standard spelling for completed durations. |
| `skills/scope/references/executors.md:17,89,115–184` | WHEN uses `--write`. PLANNER RUNS and THE RUN offer a plugin route. AFTER THE RUN selects the newest session log. |
| `skills/drive/scripts/run-log.mjs:68–108,485–508,630` | `parseArgs()` has no input option. `runCommand()` starts a detached child with `stdio: ['ignore', 'pipe', 'pipe']`. |
| `skills/drive/references/long-commands.md` | The runner records the command, process IDs, exit code and timestamps beside its log. |
| `skills/drive/UPSTREAM.md` | Every local change to this fork needs an entry. |
| `test/codex-usage.test.mjs` and `test/fixtures/codex-usage/` | A temporary executable and isolated home folder stand in for Codex. |
| `test/session-cost.test.mjs` | The budgets cover repository policy and skill descriptions loaded at session start. |

The only live plugin handoff instructions found are in `executors.md`. Completed plans 043 and 047 describe the earlier route. Leave those historical records unchanged.

### What does the code say today?

Confirm these excerpts before editing. A mismatch is drift.

```js
// skills/scope/scripts/calibration.mjs:273-277
function minutesOf(text) {
  const m = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*min)?$/.exec(text.trim());
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
}
```

```js
// skills/drive/scripts/run-log.mjs:630
  child = spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
```

```text
skills/scope/references/executors.md:162-164
- First make sure Codex has ended: the run's log, the newest file under
  ~/.codex/sessions/YYYY/MM/DD/, has an event_msg line of type
  task_complete. Until it has, Codex may still be editing files.

skills/scope/references/prompts.md:40
  Read AGENTS.md, <files> and .agents/skills/improve/references/plan-template.md.
```

On 2026-12-15, `node skills/drive/scripts/run-log.mjs --name stdin-probe -- cat - < <file>` logged none of the file's text. That shows the `'ignore'` above in practice.

### What did earlier planner runs actually do?

The saved records settle two questions about the existing workflow.

- **Plan 047** was written in Claude Code. Its recorded Codex execution used a prompt file. The plan introduced the resume procedure.
- **Plan 048** had one read-only draft and two successful resumes on the same thread. Both resumes passed a short prompt telling Codex to read an answers or correction file. Neither used shell input redirection.
- **The working directory changed to `plans/`.** The resumed transcript contains the original repository instructions in full. The first resume received a new instructions block for that directory.
- **One thread can contain several completed turns.** All three turns in the plan 048 transcript have distinct turn IDs. Each has its own `task_started`, `turn_context` and `task_complete` records.
- **This plan's own resume confirms the flag order.** It ran `codex exec -C <repo>/plans -s workspace-write -c approval_policy=never resume --json -m gpt-6.3-astra -c model_reasoning_effort=high -o <report> <thread-id> "<prompt>"` through the runner. The session log's last `turn_context` showed the working folder `plans/`, the sandbox `workspace-write`, and `plans/` as the only writable root in the repository. `codex exec resume --help` lists neither `-C` nor `-s`, so this run is the evidence that they apply to a resumed turn.

`CLAUDE.md` links to `AGENTS.md` in this checkout. Claude Code's actual loading behaviour has not been measured here.

### Which durations are missing?

Four completed rows belong to the same Codex model and executor run type.

| Source | Estimated range | Midpoint | Actual | Accepted today |
|---|---:|---:|---:|---|
| Plan 047, Steps 1 to 7 | 5 to 30 min | 17.5 min | 5 min 40 s | No |
| Plan 048, Steps 1–2 | 0.5 to 6 min | 3.25 min | 5 min | Yes |
| Plan 048, Steps 3–5 | 0.5 to 6 min | 3.25 min | 4 min 21 s | No |
| Plan 048, Fable on request | 0.5 to 6 min | 3.25 min | about 8 min | No |
| **Total** | | **27.25 min** | **about 23 min 1 s** | **1 of 4** |

Taking the rough time as eight minutes gives `340 + 300 + 261 + 480 = 1,381` seconds.
The estimated total is `17.5 + 3 × 3.25 = 27.25` minutes.
The time factor is `(1381 / 60) / 27.25 = 0.844648…`, which displays as **0.84**.

Plan 048's `4 min 15 s to focused checks` covers only part of a run.
The mixed executor and review row ends in `about 40 min, mostly the review`.
Neither contributes a completed executor time.

## Commands you will need

Run from the repository root. Each check must exit zero unless the plan asks for an expected failure.

| Purpose | Command | Expected on success |
|---|---|---|
| Prompt rules | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/skill-commands.test.mjs` | A `PASS` line, with `fail 0` in its log, the new prompt checks included |
| Handoff instructions | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/skill-commands.test.mjs test/models.test.mjs test/agents-md.test.mjs test/preflight.test.mjs` | A `PASS` line, with `fail 0` in its log |
| Session budgets | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/session-cost.test.mjs` | A `PASS` line, with no budget changed |
| Calibration | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/calibration.test.mjs` | A `PASS` line, with the new duration cases included |
| Executor timing | `node skills/scope/scripts/calibration.mjs advise --tool Codex --model gpt-6.3-astra --plan "Pro 5x" --run executor --plans plans` | The lines Step 2, Verify 3 gives |
| Executor checker | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/check-executor.test.mjs` | A `PASS` line from Step 3 on; before Step 3 the file does not exist |
| Runner | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/run-log.test.mjs` | A `PASS` line, with the new `--stdin` cases included |
| Offline handoff | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/codex-handoff.test.mjs` | A `PASS` line from Step 5 on; before Step 5 the file does not exist |
| Existing usage probe | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/codex-usage.test.mjs` | A `PASS` line |
| Generic wording | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/generic.test.mjs` | A `PASS` line |
| All repository checks | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | A `PASS npm-test` line, with `fail 0` in its log |
| Diff | `git -c core.fsmonitor=false diff --check` | No output, exit 0 |
| Changed and new paths | `git -c core.fsmonitor=false status --short` | Only paths from Scope, plus any path that was dirty before the step started |

## Scope

Only the following files may change.

- `skills/scope/references/prompts.md`
- `skills/scope/references/estimates.md`
- `skills/scope/references/executors.md`
- `skills/scope/scripts/calibration.mjs`
- `skills/scope/scripts/check-executor.mjs` (new)
- `skills/drive/scripts/run-log.mjs`
- `skills/drive/references/long-commands.md`
- `skills/drive/UPSTREAM.md`
- `test/skill-commands.test.mjs`
- `test/calibration.test.mjs`
- `test/check-executor.test.mjs` (new)
- `test/run-log.test.mjs`
- `test/codex-handoff.test.mjs` (new)
- New fixtures under `test/fixtures/codex-usage/`
- This plan and row 049 of `plans/README.md`.

**Session cost.** None of the five steps should change text loaded in every session. The three scope references load when needed. Keep policy, skill descriptions and session budgets unchanged. Confirm this with the existing session-cost tests.

**Outside scope.** Keep completed plans, generated model regions, routing, permissions, account settings, installation behaviour and upstream skills other than `drive` unchanged. Do not install Git hooks or agent hooks. Do not change any consumer project.

`skills/scope` has no `UPSTREAM.md`. `skills/drive` and `skills/improve` do. Only `drive` needs a local-changes entry for this plan.

## Git workflow

Work on the current branch. Record the starting revision and dirty paths before editing. Leave unrelated work untouched, including the existing untracked `.claude/settings.json`.

Never stage, commit, switch branches, push or open a pull request. Print the command blocks required by Reporting back when implementation finishes.

## Steps

### Step 1 — Reuse repository instructions already in context

**Tier — Standard.**

Change all three places in `skills/scope/references/prompts.md` that tell another session which rules to read.

Use one rule throughout the handoff prompts.

> Follow the repository instructions already in your context. If the applicable instructions are missing, read `AGENTS.md` before starting.

Apply it to PROMPTS FOR OTHER SESSIONS, PLAN IN CODEX and PLAN REVIEW. PLAN IN CLAUDE CODE inherits the same read-only brief.

Keep the working directory, task files, plan template, allowed paths and finish conditions explicit. A tool that has received no repository instructions must still know where to find them. A change of working directory must respect any additional rules that apply there.

Add a regression check in `test/skill-commands.test.mjs`. Check each affected prompt for the conditional rule and reject unconditional requests to reread the repository instructions.

Do not assume every tool loads the same files. Do not add instructions to the always-loaded policy.

**Verify**

1. Run **Prompt rules** against the old prompts. The new regression check must fail.
2. Apply the change. Run **Prompt rules** and **Session budgets**. Both must pass.
3. Run **All repository checks**.
4. Obtain a fresh Opus 5.5 Medium review. Give it the three prompt sections and ask it to check the loaded, missing and changed-directory cases.

### Step 2 — Count completed exact and approximate durations

**Tier — Standard.**

Extend `minutesOf()` in `skills/scope/scripts/calibration.mjs` to read seconds.
Keep hours, minutes, decimals and the existing midpoint rule for estimated ranges.
Allow one leading `about` followed by whitespace on the actual side of `stageSamples()` only.
Keep `estimatedMinutesOf()` strict. Convert seconds to fractional minutes before summing.

| Input | Expected minutes |
|---|---:|
| `53 s` | 53 / 60 |
| `4 min 21 s` | 4.35 |
| `1 h 2 min 3 s` | 62.05 |
| `5 min` | 5 |
| `0.5 min` | 0.5 |
| `about 8 min` | 8 |
| `about 1 h 20 min` | 80 |
| `about 4 min 30 s` | 4.5 |
| `4 min 15 s to focused checks` | Excluded |
| `about 40 min, mostly the review` | Excluded |
| `1 to 2 min` or `about 1 to 2 min` as an actual | Excluded |
| `unknown` | Excluded |

Match the entire trimmed cell. Reject empty times, repeated or reversed units, negative numbers and extra prose.
Keep usage calculations, separate executor and interactive timing, and the three-sample threshold unchanged.
Do not edit old plans.

Update the command's help and CALIBRATION ROWS in `estimates.md`. Record timed actuals as
`N min N s`, including `0 min 53 s` and `5 min 0 s`. For a completed run with only a rough
time, write `about N min`. For a partial or missing measurement, write `unknown`.
Put explanations in Basis.

Extend `test/calibration.test.mjs` using its `stageSamples()` and `adviseTime()` tests.
Reproduce all four historical rows and both excluded rows in an isolated fixture.
Check the individual values, total, sample count and printed factor. Include an approximate
interactive actual and confirm it stays out of executor timing.

**Verify**

1. Run **Calibration** before changing the parser. Record failures for seconds, rough times and the four-sample result.
2. Apply the change. Run **Calibration** again. The fixture must print `scale executor time estimates by 0.84 (4 samples, measured)`.
3. Run **Executor timing** on the live `plans/` folder. Before the parser change it prints `too few executor time samples (1 of 3): ...`. After the change, with only the four historical rows, it prints `scale executor time estimates by 0.84 (4 samples, measured)`. If Step 1's executor row already holds an actual, that row is a fifth sample: add its actual and its 3.25-minute midpoint to the totals, recompute the ratio, and expect `5 samples`.
4. Run **All repository checks**.
5. Obtain a fresh Opus 5.5 Medium review. Ask it to calculate the historical factor independently and try malformed and partial durations.

### Step 3 — Check the exact Codex thread and turn

**Tier — Standard.**

Create `skills/scope/scripts/check-executor.mjs`. It reads a single run's evidence and prints one short result. It does not start another executor, edit the checkout or decide whether the implementation is good.

#### What does the checker receive?

The coordinating session supplies the following information.

| Input | Purpose |
|---|---|
| Thread ID | Select the correct session log |
| Turn ID or recorded pre-launch position in that thread | Distinguish a resume from an earlier completed turn |
| Expected model and effort | Check the actual `turn_context` |
| Expected sandbox and working directory | Check the effective permissions and project writable roots |
| Starting HEAD | Detect an unexpected revision change |
| Starting working-tree state | Separate existing changes from new work |
| Allowed paths | Limit changes to the assigned files or directories |
| This launch’s runner log and status file | Distinguish a live process from a failed or finished command |

Use explicit command-line arguments. Document the arguments, defaults, output and exit codes in `executors.md`.

Save the baseline in the task's temporary folder before launching Codex. Use the runner's unique log path and its adjacent `.status.json` file. Never use a shared latest pointer.

#### How does it find the correct turn?

1. Use `--json` for every launch and resume. Capture the top-level `thread.started` event from that run's output. On resume, compare it with the requested thread ID. Never extract an ID from quoted tool output or a report.
2. Find the session file whose name ends with the exact thread ID under the configured Codex home. Search across date directories because a resumed thread can have started on an earlier day.
3. Confirm the session metadata identifies that thread. Reject missing, ambiguous or inconsistent matches.
4. For a resume, record the previous turn boundary before launch. Select the new `task_started` record and its turn ID. Match `turn_context` and `task_complete` to that turn.
5. Read only the selected turn's final report. Keep the existing `-o` report file as a separate source for the caller.

The saved CLI draft shows `thread.started` with a thread ID, followed by `turn.started` without a turn ID. Obtain the turn ID from the session records when the CLI event lacks one.

The runner combines command headers, standard output, diagnostics and an exit line.
Parse complete JSON event lines, keeping the runner's own framing separate. Do not search arbitrary text for event names.
Require the selected CLI turn to finish successfully as well as its matching session record and runner status.

Recognise the normal record types present in the saved transcripts. Treat an unfamiliar event in the selected turn as `unknown`. A partially written final line while the command is live can be read again. An invalid record after the command ends cannot establish success.

#### What does the checker return?

| Outcome | Meaning | Parent action |
|---|---|---|
| `running` | The selected run is still active and has no confirmed failure | Wait within the existing deadline |
| `complete` | The current turn finished, the command succeeded and all expectations match | Read the report, run the checks and obtain review |
| `failed` | The command or turn failed, timed out or used an unexpected model, effort or sandbox | Report the reason and apply the existing retry rules when safe |
| `unexpected change` | HEAD moved or the run changed a path outside its allowance | Stop and inspect the changes |
| `unknown` | Evidence is missing, inconsistent, ambiguous or unfamiliar | Stop automatic acceptance and investigate |

Return the actual and expected values when they disagree. Only `complete` exits successfully. Document distinct exit codes for the remaining outcomes so callers can branch without parsing prose.

A completion event from an earlier turn cannot establish success. A successful process exit alone cannot establish success. A missing completion after the process ends is `unknown` unless an explicit failure explains it.

Keep the existing deadline. Report an unfinished run when it expires. Never start a replacement while the original command may still be editing files.

#### How does it check the working tree?

Capture the full starting revision and a machine-readable baseline of staged, unstaged and untracked paths. Include enough information to detect further edits to an already dirty file.

Use Git’s zero-terminated output for path handling. Handle spaces, renames and deletions. Compare repository-relative paths on directory boundaries. An allowance for `plans/` must not accept `plans-old/`.

Preserve unrelated changes that existed before launch. Report changes outside the allowance even if the affected path was already dirty. Report staging or a changed HEAD as unexpected.

Run Git read-only with `-c core.fsmonitor=false`. Keep the existing prohibition on the runner wrapping Git commands.

#### How does the parent use it?

Replace the newest-file instructions in AFTER THE RUN in `executors.md`. Document the baseline, thread capture, resume boundary, checker invocation and each outcome.

Update the following sections of `skills/scope/references/executors.md` together.

- **WHEN** describes network access using the CLI sandbox setting. Remove the plugin's `--write` flag.
- **BEFORE THE RUN** records the baseline, allowed paths and expected permissions before launch.
- **PLANNER RUNS** uses the runner and `codex exec --json` for read-only drafts. Resume by ID through the runner with `--json` for answers and review findings. Check that `plans/` is the only writable project directory. Allow edits only to the plan and index.
- **THE RUN** uses the runner and `codex exec --json` for every executor, including retries. Keep the selected model, effort, working directory, sandbox, deadline and a unique report path. Remove the plugin launch, fallback and wait instructions.
- **AFTER THE RUN** uses the checker for every turn. Preserve the report separately from its one-line result.

Until Step 4 supplies file input, pass the path to the brief as in the successful plan 048 runs.
Do not rely on redirected input. Keep the existing `resume -m <model> -c model_reasoning_effort=<effort>` sequence checked in `test/models.test.mjs`. Add `--json` after the effort on resumes.

Extend `test/skill-commands.test.mjs` to reject the old plugin route, newest-log selection and any Codex launch or resume example missing the runner or JSON events.

Keep the existing usage checks, preflight, sandbox limits, independent repository checks, review and retry order.

**Verify**

1. Create `test/check-executor.test.mjs` with synthetic session records and controlled Git state. Establish the old selection failure using a newer unrelated log. A missing script or import does not count as the expected failure.
2. Run **Executor checker**. Confirm that each new behavioural check fails when its corresponding protection is removed, then passes with the protection restored.
3. Run **Handoff instructions** and **All repository checks**. Both must pass.
4. Obtain a fresh Opus 5.5 Medium review. Have it try overlapping sessions, an earlier completion on a resumed thread, an unexpected writable root and changes to an already dirty path.

### Step 4 — Pass a file to the runner's standard input

**Tier — Standard.**

Add `--stdin <file>` to `parseArgs()` and `runCommand()` in `skills/drive/scripts/run-log.mjs`.

Open the file for reading and pass its descriptor as the detached child's standard input. Close the parent's descriptor after spawning, including failure paths. Keep `ignore` as the default.

Reject a missing argument, an unreadable file and a directory before starting the child. Avoid waiting on a named pipe or another non-regular input. Preserve the existing Git and GitHub CLI refusals, timeout handling, process groups, output capture, pruning and status records.

The runner must not copy input contents into its metadata or command header. A child that deliberately prints its input still has its output logged normally.

Update the runner's usage comment, `skills/drive/references/long-commands.md` and the local-changes list in `skills/drive/UPSTREAM.md`.

Replace the CLI examples in `skills/scope/references/executors.md` with complete runner commands. The examples below use the existing placeholders and a separate report file for each turn.

**Executor launch**

```bash
node <drive>/scripts/run-log.mjs --timeout 1800 --name codex-step-3 --stdin <temp>/prompt.md -- codex exec --json -m <model> -c model_reasoning_effort=<effort> -c approval_policy=never -s workspace-write -C <repo> -o <temp>/codex-step-3.md -
```

**Read-only planner draft**

```bash
node <drive>/scripts/run-log.mjs --timeout 1800 --name codex-plan-draft --stdin <temp>/prompt.md -- codex exec --json -m <model> -c model_reasoning_effort=<effort> -c approval_policy=never -s read-only -C <repo> -o <temp>/draft.md -
```

**Planner resume**

```bash
node <drive>/scripts/run-log.mjs --timeout 1800 --name codex-plan-write --stdin <temp>/answers.md -- codex exec -C <repo>/plans -s workspace-write -c approval_policy=never resume -m <model> -c model_reasoning_effort=<effort> --json -o <temp>/plan-report.md <thread-id> -
```

For review findings, use the same resume command with a fresh input file, run name and report path.
Keep the same thread ID. Extend the example checks to require `--stdin` before the runner's `--` separator and the final `-` after the Codex arguments.

Extend `test/run-log.test.mjs`. Cover an empty file, multiline input, Unicode, spaces in the path, exact byte preservation, absent input, invalid files, child failure and a timeout while using input.

**Verify**

1. Run **Runner** with the new cases against the old runner. Record the missing input support and demonstrate the existing ignored-input behaviour.
2. Apply the change. Run **Runner** again. A child reading standard input must receive exactly the supplied bytes.
3. Run **Handoff instructions**, **Generic wording** and **All repository checks**.
4. Obtain a fresh Opus 5.5 Medium review. Ask it to exercise a real local child process with and without `--stdin`, including a failing spawn and a timeout.

### Step 5 — Test the complete handoff without a Codex account

**Tier — Standard.**

Create `test/codex-handoff.test.mjs` and a fake `codex exec` under `test/fixtures/codex-usage/`.

Follow the temporary executable pattern in `test/codex-usage.test.mjs`. Give each test its own home, Codex session folder, runner log folder and temporary repository state. Ensure the fixture cannot fall through to a real Codex executable.

The fake command must accept the documented launch and resume arguments, read standard input, emit JSONL events, write matching session records and produce the requested `-o` report.

Exercise the only handoff route, the real runner and checker with the fake CLI.
Read the executor, draft and resume examples from `executors.md`. Substitute fixture paths and arguments without invoking a shell.
Reject missing `--json`, a missing runner or a misplaced `--stdin`. Keep the existing usage-probe fixtures working.

| Journey | Expected result |
|---|---|
| Correct launch with a multiline brief | Exact input arrives and the checker returns `complete` |
| Read-only draft followed by a writable resume | Same thread, different turn, answers arrive exactly once |
| A second resume sends review findings | Its own input and report match the new turn in the same thread |
| Wrong model, effort or sandbox | `failed`, with the mismatch identified |
| A newer unrelated session completes | The original thread still determines the outcome |
| A completed draft followed by an unfinished resume | The draft cannot satisfy the resume |
| A live turn has no completion yet | `running` |
| The command exits without a terminal record | `unknown` |
| A new event type or corrupt record appears | `unknown` |
| An explicit failure or timeout occurs | `failed` |
| An allowed file changes | `complete` when the other checks pass |
| An unrelated file changes or HEAD moves | `unexpected change` |
| A pre-existing unrelated change remains untouched | It does not block completion |
| A pre-existing unrelated file changes again | `unexpected change` |
| The report contains a different thread ID as text | The checker ignores the quoted ID |

Use deterministic signals between the fixture and the test for unfinished runs. Avoid fixed sleeps and retries.

**Verify**

1. Run **Offline handoff**. For every new case, temporarily remove the relevant protection and record the expected failure.
2. Run **Executor checker**, **Runner** and **Existing usage probe**.
3. Run **Session budgets**, **Generic wording**, **Diff** and **Changed and new paths**.
4. Run **All repository checks**.
5. Obtain a fresh Opus 5.5 Medium review of the complete handoff. Ask the reviewer to run the documented examples against the fake executable and try to obtain an incorrect `complete` result.

## Test plan

Every new test must fail for the intended reason with its change undone. Record the failure and the passing result in the stage table or its accompanying notes. Remove tests that pass either way and report why.

| Test file | Main behaviour |
|---|---|
| `test/skill-commands.test.mjs` | Conditional rules loading and valid handoff examples |
| `test/calibration.test.mjs` | Seconds, rough times, strict parsing, historical timing and separate run types |
| `test/check-executor.test.mjs` | Thread identity, turn selection, process state, permissions and changed paths |
| `test/run-log.test.mjs` | File input, default input behaviour and existing process controls |
| `test/codex-handoff.test.mjs` | Complete offline launch, resume, interruption and failure journeys |

Keep existing timing, usage, session-cost and process-handling assertions unchanged. Use generated combinations for duration parsing and path-boundary cases where appropriate.

The coordinating Claude session runs **All repository checks** outside the Codex sandbox after each step. Record sandbox-blocked checks separately until that run passes.

Follow `skills/drive/references/fresh-review.md`. Every fresh reviewer receives only the step's diff, including new files, its acceptance criteria and the applicable review rules. The reviewer states expected results before running checks. Resolve disagreements by running the disputed case.

## Done criteria

- [x] **Prompt rules** passes. No affected prompt requires an unconditional reread of the repository instructions.
- [x] **Calibration** passes. The four historical executor rows give about 23 min 1 s against 27.25 min and a factor of 0.84.
- [x] Completed actuals prefixed by `about` count. Partial durations, ranges and `unknown` stay excluded.
- [x] **Executor checker** passes all five outcomes. An unrelated thread or previous turn cannot produce `complete`.
- [x] **Runner** passes. The default still ignores input and `--stdin` delivers the exact file contents.
- [x] **Handoff instructions** passes. Every Codex draft, resume and executor handoff uses the CLI through the runner with `--json`, `--stdin` and a final `-`. There is no plugin route.
- [x] **Offline handoff** and **Existing usage probe** pass without a live Codex account.
- [x] The `drive` local-changes list records the runner change.
- [x] **Session budgets** and **Generic wording** pass without changing their limits.
- [x] **All repository checks** passed after each step. Each new test has a recorded failure with its change undone.
- [x] Five fresh reviews have no unresolved blocking findings.
- [x] **Diff** exits zero. The status check accounts for new files and leaves unrelated work unchanged.
- [x] The stage table records actuals and `grep -E '^\| 049 .*\| DONE' plans/README.md` prints one row.

## STOP conditions

Stop and report if any of the following occurs.

- Current state has drifted in a way that changes the proposed implementation.
- The checker cannot distinguish a resumed turn from a previous completed turn.
- The available session evidence cannot establish the effective sandbox or permitted project roots.
- A required change needs wider permissions, new hooks, a higher session budget or an out-of-scope file.
- A real Codex account or network connection is needed for the offline tests.
- The runner change breaks existing timeout, signal, refusal or process-group behaviour.
- A check still fails after three rounds of fixes.
- The required fresh reviewer from another model family is unavailable.

## Report back

Follow the repository reporting format. Record the timing factor, the outcome of each fresh review, any sandbox-only failures and the checks that established the old behaviour.

Print the full command blocks from Reporting back for the implementation diff.

## Maintenance notes

The checker depends on the Codex session format. When that format changes, add a failing fixture for the new event before recognising it. Keep `unknown` as the result for evidence the checker cannot interpret.

Retain the historical calibration fixture even as later runs change the live factor. It shows exactly which measurements the parser recovered.

### Left after the build

The five reviews found nothing blocking. These smaller points were left as they are, on 2026-12-15.

| Point | Why it was left | What would change that |
|---|---|---|
| No test runs the `check-executor.mjs baseline` and `check` examples in `executors.md`. A wrong `--cwd` in the resume baseline would give a false `failed`, never a false `complete`. | The step named only the four run commands. | A false `failed` in real use, or a change to those examples. Then parse them in `test/codex-handoff.test.mjs` as the run commands are. |
| The checker does not tie the `-o` report file to its turn. A stale report from an earlier run with the same name and folder would be read as this turn's. | `executors.md` keeps the report apart from the checker's result, by design. Every run gets its own name and report path. | A report mix-up in real use. |
| Files that git ignores, such as `node_modules/` or `.env`, are not watched for changes. | The step asked for staged, unstaged and untracked paths only. | An executor writing to an ignored path. |
| `--stdin --odd` reads as a missing value; `--stdin ./--odd` works. | The message is clear, and no brief file starts with `--`. | None expected. |
| Calibration reads `1 h 70 min` as 130 minutes and `0 s` as zero, and only a lowercase `about` counts. | None of these appears in a plan, and `0 min` already counted. | A stage row that uses one of these forms. |

### Findings deferred

These four ideas have no demonstrated benefit large enough to justify building them now. Revisit them when the recovered timing data shows where executor time goes.

| Finding | Reason to defer | Evidence that would justify another look |
|---|---|---|
| Read Codex usage once per preflight | A repeated probe costs about 0.57 seconds. | Repeated probes take a meaningful share of measured preflight time. |
| Prepare fresh-review input with a script | The time spent assembling review input is unknown. | Repeated measurements show a material preparation cost or missed files. |
| Collect audit findings with a script | No measured cost or recurring loss of findings. | Audits repeatedly spend time combining or correcting findings. |
| Produce a per-run timing report | The existing calibration reader currently discards useful measurements. | Corrected stage timings leave a specific delay unexplained. |

These are deferred findings, with no implementation steps in this plan.
