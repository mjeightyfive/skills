# Plan 003: Measure what the skill set saves per task

> **Executor instructions.** Follow the steps in order. Run each verification command and record its result. Stop at any condition listed below. Update row 003 in `plans/README.md` unless the reviewer maintains the index.
>
> **Drift check.** Run `git diff --stat 5dae573..HEAD -- bin/calibration.mjs bin/cli.mjs skills/scope/scripts/calibration.mjs test/calibration.test.mjs skills/scope/references/estimates.md plans/README.md` first. If a listed file changed, compare it with the current state below before editing.
>
> **Revised at `5dae573`.** Commit `5dae573` moved the calibration logic and its command dispatch into `skills/scope/scripts/calibration.mjs`, so the scope skill can run it without the network. `bin/calibration.mjs` now only re-exports that script, and `bin/cli.mjs` passes `calibration` arguments to its `runCalibration()`. Wherever a step below names `bin/calibration.mjs` or the dispatch in `bin/cli.mjs`, make the change in the script instead.

## Status

- **Priority** P2
- **Effort** M
- **Estimate** 6 / 11 / 18% of one Max 5x usage window, 45 min / 1 h 20 min / 2 h, **guess**. This covers implementation and verification. Collecting project observations takes additional time.
- **Executor tier** Standard. Claude Code Opus 5.5 Medium. Cursor Opus 5.5 Medium, GPT-5.6 Sol Medium, or Grok 4.7 Medium. Codex gpt-6.2-sol Medium. Max 5x is the configured Claude Code plan.
- **Risk** MED. Comparing different tasks or omitting failed runs could make an expensive policy appear cheaper.
- **Depends on** None
- **Category** perf
- **Planned at** `dc701ec`, 2026-12-03

## Why this matters

The core profile adds about 4,700 tokens when a session starts. In the two-task example below, the likely saving is about 1,635 tokens per task after costs, but a net loss is plausible. The usage log can test that estimate by comparing the cost of finishing the same work under two policies.

## Current state

A token is a unit of text a model reads or writes. A usage window is the period over which a subscription measures consumption. The repository can estimate text size and observe window use. It has no measured conversion between them.

| File | What the executor will find |
|---|---|
| `scripts/session-cost.mjs:19` | `sessionCost(profile)` counts policy text, routing instructions and this repository’s skill descriptions. It rounds each component at four characters per token. |
| `bin/agents-md.mjs:11` | `hashBlock(s)` produces a 16-character identifier from normalized text. `parsePolicySections()` returns each named section and its actual text. A consumer can have local edits beneath an unchanged marker. |
| `skills/scope/scripts/calibration.mjs:19` | `ESTIMATE_KEYS` and `RESULT_KEYS` specify the accepted fields. `rowProblems()` currently treats every listed key as required. `buildRow()` checks a new line before appending it. |
| `skills/scope/scripts/calibration.mjs:334` | `runCalibration()` dispatches to `add`, `advise`, or the read-only log check. Each accepts `--file` to select a log. `bin/cli.mjs` calls it for `calibration`; `bin/calibration.mjs` re-exports the script. The script uses Node built-ins only and never the network, and `test/skill-commands.test.mjs` guards that. |
| `skills/scope/references/estimates.md` | `CALIBRATION ROWS` documents how to record a stage. A result can cover several estimates when only one usage reading was taken. |
| `test/calibration.test.mjs:16` | `tmp()` and `cli()` exercise the real command against temporary files. Existing tests cover old rows, invalid rows, grouped stages and read-only reporting. |
| `plans/README.md` | The index ends at 002. Add row 003 when execution begins if it is still absent. |

The live log in `$SKILLS_DATA_DIR`, or `~/.ai` by default, held **166 rows** at planning time. There were 143 older rows without `kind`, 15 estimates, eight results and zero validation errors. All eight results supplied usage and time samples. Three qualified for usage ratios. None recorded a matched control.

Estimate rows carry `kind`, `id`, `date`, `repo`, `task`, `stage`, `tool`, `model`, `effort`, `limit`, `plan`, `est_pct`, `est_min`, `basis` and `note`. Result rows carry `kind`, `id`, `covers`, `date`, `tool`, `plan`, `limit`, before and after readings for both window and cap, `duration_min`, `shared_account` and `note`. `covers` links results to estimate IDs. A ratio of actual to estimated usage measures forecast accuracy. It cannot establish savings.

### What does the first estimate predict?

The example assumes two accepted tasks per primary session using core. The comparison starts with the same project instructions and no skill set. All figures below are tokens. They count each primary startup once and cover extra sessions in the triggered costs. Actual repeated inputs, caching and model prices can change billed use.

| Cost | Low | Likely | High | Unit and assumption |
|---|---:|---:|---:|---|
| Core or CLI startup | 4,547 | 4,547 | 4,547 | Per session, measured text. Includes 3,294 policy, 613 routing and 640 description tokens. |
| Web startup | 4,659 | 4,659 | 4,659 | Per session, measured text. Use this in place of the core figure for web. |
| Third-party descriptions | 184 | 184 | 184 | Per core session, **guess**. Two descriptions at the supplied average of 92. Web has 17, or about 1,564 tokens. |
| Fresh verifier | 1,500 | 2,000 | 3,000 | Per task, **guess**. One task in four needs a separate review costing 6k / 8k / 12k, including its startup. |
| Reading invoked skills | 250 | 500 | 1,000 | Per task, **guess**. One task in four loads 1k / 2k / 4k extra tokens in the primary session. |
| Estimates, usage checks and handoffs | 100 | 300 | 600 | Per task, **guess**. Allow 100 routinely, plus 0 / 200 / 500 averaged across tasks for occasional handoffs and restarts. |
| **Total core cost per task** | **4,216** | **5,166** | **6,966** | Half of 4,731 startup tokens plus the three triggered costs. Totals rounded at the end. |

| Gross saving per task | Low | Likely | High | Work avoided and assumption |
|---|---:|---:|---:|---|
| Choosing model and effort by task | 0 | 0 | 0 | **Guess.** Hold text volume constant. A cheaper model may use less of a window for the same text. Measure that effect in window points. |
| Estimating and checking the window | 0 | 400 | 1,000 | **Guess.** Avoid one abandoned 4k-token start on 0% / 10% / 25% of tasks. |
| Starting fresh near 150k context tokens | 0 | 3,000 | 9,000 | **Guess.** On 0% / 5% / 15% of tasks, avoid resending 60k old tokens once. Restart costs appear above. |
| Using checks that print pass or fail | 300 | 1,500 | 3,000 | **Guess.** Replace inspection of long output with a short result. Count only the difference in text read. |
| Using a fresh verifier | 0 | 1,500 | 4,000 | **Guess.** Across all tasks, prevent a later repair costing 20k tokens on 0% / 7.5% / 20%. |
| Following the plain-English rules | 0 | 400 | 1,000 | **Guess.** Avoid one 2k-token clarification on 0% / 20% / 50% of tasks. Count wording changes only. |
| **Gross saving per task** | **300** | **6,800** | **18,000** | Assign each avoided action to one row only. |

**Net estimate, all guesses.** Pair low savings with high costs, likely with likely, and high savings with low costs. Using unrounded amounts gives **−6,666 / +1,635 / +13,785 tokens per task**, or **−13,331 / +3,269 / +27,569 per two-task core session**. A negative value means the set costs more. With one task per session, the likely result falls to **−731 tokens**. Task count alone can reverse the answer.

### What evidence will count as savings?

Use the change in **window percentage points per finished task** as the primary measure. A reading from 19% to 23% costs four points. It already includes startup, review and rework on the same account. Keep token estimates beside this measure and charge each expense once.

1. Define a comparison before collecting results. Choose one repository, task class, task size, tool, plan, window type, available models and acceptance check. A class describes comparable work, such as fixing a parser defect. Size uses the categories below.
2. Select 20 different tasks in that class in advance. Run each twice from the same starting files, with identical prompts, fresh sessions and the same resource limit. Randomize which version runs first. Keep the first solution private from the second run.
3. For the whole-set comparison, use a minimal control with the same project rules, safety restrictions and acceptance check. Omit the set’s policies, routing and skill descriptions from that session. Verify what each session actually loaded, including user-level instructions. A policy-update comparison instead runs the previous and new versions with the same profile. Keep model choices available to both sides and record the tier actually used.
4. Run each task through acceptance, including corrections and verifier use. Record failures and interrupted runs. A failed acceptance check counts against quality. An incomplete pair, contaminated reading or unresolved quality decision leaves the comparison inconclusive. Report counts and reasons.
5. Use a repeatable command to judge acceptance where possible. For prose, conceal the version and run the same judge twice. An earlier judge changed **14% of verdicts on identical text**. Record disagreements and resolve them against a written rule with a blind human review, or mark quality unresolved. The 14% figure describes verdicts, not usage.
6. Decide once after the first 20 planned pairs, or **40 result rows**. For each pair subtract candidate cost from control cost. Sort those 20 differences. Report the median and the interval from the sixth to the fifteenth value, an approximately 96% interval for the population median under independent sampling. Count a saving only when all tasks pass under both versions and the lower endpoint exceeds the meter’s uncertainty. With whole-point readings, use two points for a difference derived from four rounded readings. Apply the same rule in reverse for a cost increase. Otherwise report `inconclusive`.

Routine before-and-after project rows can show trends immediately. Label those results `observational`. Changes in task mix, models or project state can also move them.

## Commands you will need

| Purpose | Command | Expected result |
|---|---|---|
| Measure current startup | `node scripts/session-cost.mjs` | Six profiles. At the planned commit, core and CLI show 4,547 and web shows 4,659. |
| Check an old-format fixture | `node bin/cli.mjs calibration --file test/fixtures/calibration/valid.jsonl` | 16 rows, two legacy rows, eight estimates, six results and zero errors. |
| Test calibration | `node --test test/calibration.test.mjs` | All calibration tests pass. |
| Run every fast check | `npm test` | Exit 0. Run after each completed change. |

## Scope

**In scope.** Change `skills/scope/scripts/calibration.mjs`, the help text in `bin/cli.mjs` if it lists calibration commands, `test/calibration.test.mjs`, `skills/scope/references/estimates.md` and row 003 in `plans/README.md`. Use temporary logs in tests.

**Out of scope.** Leave consumer repositories, policy text, the startup calculator, dependencies, subscriptions and historical logs untouched. This plan delivers the estimate, recording method and report. Spending project usage to collect the 40 results is a later decision.

## Git workflow

Work on the current branch. Leave an unstaged diff. At handoff, print explicit-path `git add`, `git commit` and `git push` commands for the author. If a separate branch becomes necessary, print the proposed command and stop.

## Steps

### Step 1. Record what ran without breaking old logs

Keep the existing required key sets in `skills/scope/scripts/calibration.mjs`. Let `rowProblems()` and `buildRow()` accept one additional optional result key, `savings`. Validate its fields when present. Preserve rejection of unknown keys, existing estimate IDs and the append-only write path.

| Field inside `savings` | Meaning and rule |
|---|---|
| `policy_version`, `profile` | Store the observed policy identifier and installed profile at run start. Use `minimal` for the verified control and `unknown` when unavailable. |
| `fixed_tokens` | Nonnegative integer or `unknown`. Record the measured four-character startup count for repository-owned text at that version. Exclude third-party guesses. A verified minimal control has zero set-owned tokens. |
| `task_size`, `task_class` | Size is `tiny`, `small`, `feature` or `multi-session`. Class is a stable, nonempty label chosen before work begins. |
| `tier`, `rework_rounds` | Record `Mechanical`, `Standard`, `Deep`, `mixed` or `unknown`. Count correction cycles after the first submitted answer. Use zero for first-pass acceptance and `unknown` for an unavailable count. |
| `outcome` | `pass`, `fail`, `interrupted` or `unresolved`. Record the final acceptance decision. |
| `study`, `pair`, `arm` | Optional as a group. Use one study ID, one task ID shared by its two runs, and `control` or `candidate`. Rows without this group are observational. |

Document a reproducible policy identifier. From the **consumer’s** loaded `AGENTS.md`, use `parsePolicySections()`, sort sections by ID and hash the ordered `id=hashBlock(inner)` lines with `hashBlock()`. This equals a fingerprint of the installed section hashes when the text is pristine and distinguishes local edits. Record the version at start. If the profile snapshot used by the startup calculator cannot be matched to that run, record `unknown` for `fixed_tokens`.

Derive whether the estimate held. For an eligible reading, test whether actual window points fall within the inclusive low and high estimate. Keep unknown readings unknown. Leave this result out of the stored fields so it cannot contradict the source readings.

**Verify.** Run `node --test --test-name-pattern='savings metadata' test/calibration.test.mjs` before implementation. Expect the new valid row to fail at `add result`. After implementation, expect exit 0 for round-trip, invalid-field and compatibility cases. Run `npm test`.

### Step 2. Report how cost changes between policies

Add `calibration savings [--file <path>]` to `runCalibration()` and its usage text in `skills/scope/scripts/calibration.mjs`, and to the help in `bin/cli.mjs` if it lists calibration commands. Build the report in the same script from `checkLog()` results. Follow the existing check command’s file handling and exit status. Report malformed rows with their line numbers. Keep the report read-only.

For routine monitoring, record one result covering one estimate for a whole task, from start through acceptance. Existing stage results remain useful for forecasting. Exclude stage-only and bundled readings from per-task totals. Document that the `savings` object identifies a whole-task result and reject it when `covers` contains several IDs.

Group by repository, tool, plan, window type, class, size, profile and policy version. Print task count, accepted count, median observed cost in window points, median rework rounds and estimate-hit count with its eligible denominator. Show failed attempts separately with their observed cost. Print counts for historical rows, shared accounts, unknown readings, resets and zero changes below meter resolution. Keep incompatible groups separate.

For a named study, print the two version and profile labels, comparable task count, median paired difference, interval and decision from the control procedure. Accept profile differences only for a minimal-versus-installed comparison. Reject duplicate arms, mixed versions within an arm, incompatible settings and extra pairs beyond the declared sample. Retain model and effort from the linked estimates for inspection. A change in the selected model can be part of the policy’s effect.

**Verify.** Run `node --test --test-name-pattern='savings report' test/calibration.test.mjs` before adding the command. Expect failure on `unknown calibration command savings`. After implementation, expect all report cases to pass. Run the new command on `test/fixtures/calibration/valid.jsonl`. Expect zero eligible tasks and no savings claim. Run `npm test`.

### Step 3. Document the collection procedure and verify the handoff

Extend `CALIBRATION ROWS` in `skills/scope/references/estimates.md` with one copyable estimate/result example, the fingerprint calculation and the control procedure above. Show how to use `--file` for trial runs. Explain that three usage samples can calibrate a forecast, while a savings claim requires the separate 20-pair comparison.

Run the documented example against a temporary log. Use the estimate ID printed by the command. Add a test named `savings example` that exercises the documented payload and checks the printed group, cost, rework and estimate outcome. Run it before the documentation change and observe the missing-example failure.

**Verify.** `node --test --test-name-pattern='savings example' test/calibration.test.mjs` passes. `npm test` exits 0. Give a fresh verifier the diff and done criteria. Record any blocking finding and its reproducing command. Update row 003 after verification.

## Test plan

Use the `cli()` and `tmp()` pattern in `test/calibration.test.mjs`. Exercise public commands and their output. Record each new test’s expected failure on the old behavior before accepting its passing result.

| Case | Required observation |
|---|---|
| Mixed history | Old untagged rows, old estimate/result pairs and new rows validate together. Existing `calibration` and `advise` results for old fixtures stay the same. |
| Bad metadata | Unknown keys, negative counts, partial study IDs and a tagged result covering two estimates fail validation. A rejected append leaves the file unchanged. |
| Cost and forecast | Readings of 19 and 23 produce four points. An estimate of 2 / 3 / 4 holds. Unknown, reset, zero and shared readings have explicit exclusion counts. |
| Matched decision | Twenty independent pairs each costing eight versus four points produce a median and both endpoints of +4. Reversing arms produces −4 and a cost increase. |
| Noise and quality | Nineteen pairs, tied costs, an interval crossing the meter threshold, an unresolved verdict and a failed task each prevent a savings claim. |
| Pair integrity | Duplicate arms, missing partners, changes of task size or plan, and incompatible policy versions cannot enter a completed comparison. |
| Read-only command | Valid, empty and old-only logs produce an informative report. Invalid input exits nonzero. File bytes and modification time stay unchanged. |

## Done criteria

- [ ] `node scripts/session-cost.mjs` reproduces the starting profile figures at the planned commit.
- [ ] `node --test test/calibration.test.mjs` passes, with failure-first evidence recorded for every new behavior.
- [ ] `node bin/cli.mjs calibration --file test/fixtures/calibration/valid.jsonl` reports 16 rows and zero errors.
- [ ] `node bin/cli.mjs calibration savings --file test/fixtures/calibration/valid.jsonl` reports zero eligible tasks.
- [ ] `npm test` and `git diff --check` exit 0. Fresh review has no unresolved blocking finding.
- [ ] `rg '^\| 003 .*DONE' plans/README.md` finds the completed row, unless the reviewer owns the index.

## STOP conditions

- Stop if the drift check reveals incompatible schema, command or policy-marker changes.
- Stop if compatibility requires rewriting historical rows or changing existing `advise` results.
- Stop if implementation requires an out-of-scope edit or a check still fails after three repair rounds.
- During later collection, stop a control run if the loaded instructions cannot be isolated or identical acceptance checks cannot run. Report the comparison as observational or inconclusive.
- If the meter cannot resolve a difference, report it as inconclusive. A guessed token conversion cannot resolve it.

## Report back

- **Needs you** — List any author decision or action. If none, write “Nothing.”
- **Changed** — Name the files, the optional result fields and the new report command.
- **Found** — Give the measured startup cost, eligible counts and any supported difference with its interval. Label guesses and observational trends.
- **Not verified** — Name missing checks or observations. Until a study completes, state that project savings remain unverified.

## Maintenance notes

Recalculate startup costs when policies, routing or descriptions change. Keep the value recorded for each historical run. Review changed task definitions, meter precision, available models and acceptance rules before comparing versions.

Replace the initial guesses as matched observations accumulate. A whole-set comparison measures the combined effect. Attributing savings to an individual rule requires a comparison in which that rule alone changes.