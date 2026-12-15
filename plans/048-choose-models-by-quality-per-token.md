# Plan 048 — Choose models by quality per token

Planning stops when Codex is missing, and new scores leave the old executor choices in place.
Rank the eligible models again on each refresh and give Claude Code a planning route of its own.

> **Executor instructions** — Read this plan in full, then work from the repository root.
> Run the checks in order. Stop at any STOP condition. Update row 048 in
> `plans/README.md` at each checkpoint unless the coordinating session owns that row.
> Do not stage, commit, change branches or push.

**Drift check** — Run this first. Compare changes with Current state and stop on a mismatch.

```bash
git -c core.fsmonitor=false diff --stat 7249e28..HEAD -- data/models.json data/benchmarks.json data/livebench.json bin/models.mjs bin/livebench.mjs bin/cli.mjs skills/scope skills/preflight template/AGENTS.md AGENTS.md docs/agents.md docs/improve.md docs/models.md docs/runbook.md docs/updating.md test plans/048-choose-models-by-quality-per-token.md plans/README.md
```

## Status

This is a Standard task with two execution stages and a fresh review.

- **Priority** P1 · **Effort** L · **Risk** HIGH · **Category** direction
- **Tier and model** Standard — plan with gpt-6.3-astra High (Codex) · execute with
  gpt-6.3-astra Medium (Codex) · review with Opus 5.5 Medium (Claude Code).
- **Depends on** plans 046 and 047 for provisional scores, allowances and the planning workflow.
- **Planned at** commit `7249e28`, 2026-12-14.
- **Estimate** including planning and checks, 3 / 8 / 16% of the Pro 5x week and
  2 / 4 / 7% of the Max 5x five-hour window, about 14–39 minutes of agent time.

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Planning | Decisions received | The plan and index agree with the answers | interactive | gpt-6.3-astra High (Codex, Pro 5x) | 1 / 2 / 4 | unknown | 5 to 10 min / unknown | Guess, no matching samples |
| Steps 1–2 | Verified | The ranking passes the fixture tests | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 1 / 3 / 6 | unknown | 0.5 to 6 min / 5 min | Old behaviour failed both cost fixtures, four floors, Mechanical, ties, validation, refresh, examples, picker comparison, account, budget and policy tests. Offline generation and ranking passed. Usage guess, measured executor time range |
| Steps 3–5 | done 2026-12-14; both sandbox-blocked preflight tests pass outside the sandbox | Both pickers, preflight and the instructions agree | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 1 / 3 / 6 | unknown | 0.5 to 6 min / 4 min 21 s | Picker, manual routes, sync, policy and offline checks passed. Two preflight tests need process lookup outside the sandbox. Usage guess, measured executor time range |
| Review fixes | Checked in sandbox | All nine findings have fixes and checks | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 1 / 3 / 6 | unknown | 0.5 to 6 min / 4 min 15 s to focused checks | Usage guess. Tests failed with Fable exclusion, age, reset, percentage parsing, default effort, score bounds, executor validation, transcript, proposal and cost handling removed or changed. Offline generation, sync and session budgets passed. Two process checks need an unrestricted run. |
| Step 6 | done 2026-12-14: a fresh review on Opus 5.5 found four blocking and three other problems; Codex fixed them in one more run, the reviewer confirmed each fix by disabling its check, and the Claude session fixed the last two (the estimates.md pointer, within the session budgets, and rounded preflight percentages). 492 of 492 | All checks pass and review findings are resolved | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 2 / 4 / 7 | unknown | 8 to 17 min / about 1 h 20 min, mostly the review | Guess scaled by 0.98 for usage and 0.42 for time | Guess scaled by 0.98 for usage and 0.42 for time |
| Fable on request | done 2026-12-14: the author changed decision 3 after the build. Fable leaves automatic routing; without Codex a Deep plan uses Opus 5.5 Extra High. The Fable eligibility path and its three tests were removed. A fresh review on Opus 5.5 ran all 81 picker cases and found nothing blocking. 489 of 489 | Fable appears in no automatic route | executor | gpt-6.3-astra Medium (Codex, Pro 5x) | 1 / 2 / 4 | unknown | 0.5 to 6 min / about 8 min | Usage guess, measured executor time range |
| Fable by name | done 2026-12-15: preflight accepts a model the author asked for by name when the needs file sets `model.authorAsked` to true. A request picks the model, not the step: a step the tables refuse still fails. An unknown estimate warns when attended and fails when unattended or when the reserve fills the window. A fresh review on Opus 5.5 found nothing blocking; its five findings were fixed or recorded, and each new test failed with its fix undone. 497 of 497 | Fable runs only with `authorAsked`, and preflight still checks its tool and usage | executor, then interactive fixes | gpt-6.3-astra Medium (Codex, Pro 5x), then Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 4 | unknown | 0.5 to 6 min / about 40 min, mostly the review | Usage guess, measured executor time range |

At planning time the Codex session reported 0% used, rounded, resetting 2026-12-21 at
19:36 UTC. Both execution stages fit this week with a 15% shared-account reserve.
Claude usage and reset are unknown. One fresh window per tool covers the high estimate.
Read usage and session age again before each stage. Record actuals at each boundary.
The calibration command found no matching Codex samples and 13 usage and 32 time samples for Opus.

## Decisions on 2026-12-14

The author settled four choices.

1. **Quality floor.** Standard and Deep work, including retries, requires at least 90%
   of the best eligible quality score. Store the fraction in `data/models.json`.
   Small, exact steps are Mechanical. Rank them by quality per percentage point alone.
2. **Codex planning.** Rank planners by quality per percentage point of the week,
   using the same rule as executors. Today gpt-6.3-astra High wins both Standard and
   Deep plans. Recompute both on refresh. This replaces plan 047's fixed Extra High
   effort for Deep plans.
3. **Planning without Codex (changed on 2026-12-14).** “Use Fable only when I specifically ask for it. Do the else part by default.”
   Standard uses Opus 5.5 High. Deep uses Opus 5.5 Extra High without an account
   check. A fresh Opus 5.5 High session reviews the Deep plan once.
4. **Automatic routing.** Exclude the Fable family from all automatic planning,
   review and execution choices, including retries.

The Claude status line already shows the current model and effort. Announce every handoff
to Codex and every model change the session makes. An unchanged local step needs no announcement.

## Why does this matter?

A Claude-only machine needs a planner that can finish the work without buying extra usage.
Model prices and quality also change between releases. A single calculation keeps the
instructions, the picker and the checks before launch in agreement. Deep execution stays
in Claude Code on every attempt because its deny rules apply there.

## Current state

The order lives in two lists and a set of tier entries. The generator currently scores
the choices after the order has been set.

| Location | What to check before editing |
|---|---|
| `data/models.json`, under `routing` | `planners`, `executors` and `tiers` repeat choices. Deep execution has a Codex row with `"fromAttempt": 3`. |
| `data/livebench.json`, `data/benchmarks.json` | LiveBench release 20261106 gives role scores and costs per success. CursorBench 4.1 on 2026-12-14 gives effort scores and costs. |
| `bin/livebench.mjs:113–127` | `roleScore()` includes instruction following when present. `quota()` computes `(perSuccessDollars / weeklyApiDollars) * 100`. |
| `bin/models.mjs:210–262,283–303` | `routingModel()` finds by model alone. `routingCells()` restricts `onlyWhenOut` to execution. `roleNumbers()` applies the stand-in and allowance. |
| `bin/models.mjs:350–425,578–625,711–789` | `pickTable()` rounds quota to one decimal. `rewriteFiles()` and `refreshModels()` generate the tables. The current refresh skips a known LiveBench release. |
| `bin/cli.mjs:1172–1196` | The source picker calls `pickTable(loadPolicy(), loadLiveBench())` without CursorBench. |
| `skills/scope/scripts/pick-model.mjs:67–101` | `pick()` takes the first matching tool after selecting the latest attempt rule. |
| `skills/preflight/scripts/preflight.mjs:504–547,618–657,714` | `fallbackCheck()`, `tableAnswer()`, `planChecks()` and the model schema validate one route and its usage windows. |
| `skills/scope/references/estimates.md`, `executors.md`, `prompts.md` | PLANNING, PLANNER RUNS and PLAN IN CODEX assume Astra writes the plan. |

The following commands currently give two refusals and a Codex retry, in that order.

```bash
node skills/scope/scripts/pick-model.mjs --tier standard --role plan --tool "Claude Code"
node skills/scope/scripts/pick-model.mjs --tier deep --role plan --tool "Claude Code"
node skills/scope/scripts/pick-model.mjs --tier deep --role execute --attempt 3
```

## How should the ranking work?

Quality per token here means quality per percentage point of the tool's weekly allowance.
The quota is an estimate of what a successful task consumes. A raw token count alone
misses differences in price and subscription allowances.

### Form the candidate pool

Compare choices within one tool, role and attempt. Apply access and effort restrictions
before finding the highest quality. The Claude planner and reviewer choices above are fixed.

| Work | Eligible models | Eligible efforts |
|---|---|---|
| Standard and Deep planning in Codex | Astra and Sol | High, Extra High |
| Small, exact execution (Mechanical) | Astra, Sol, Terra in Codex. Opus, Sonnet, Haiku in Claude Code | Low for the listed GPT models, Opus and Sonnet. Haiku uses its default, with no explicit effort |
| Standard execution | Astra and Sol in Codex. Opus, Sonnet, Haiku in Claude Code | Medium, High, Extra High |
| Standard retry from attempt 3 | Same as Standard execution | High, Extra High |
| Deep execution | Claude Code only, same Claude families | High, Extra High |
| Deep retry from attempt 3 | Claude Code only, same Claude families | Extra High |

Start with both Astra versions, Sol 6.2, Terra 6.1 and the listed Claude families at 5.5.
Match supported releases by family and exact version. A newer release can compete alongside
older eligible versions. Keep Max for explicit requests. Use only efforts the launcher
can set. Do not assign a benchmark effort to a model with an unmeasured default.

### Calculate the score and quota

Use the full precision of the inputs until display. Calculate these values for each eligible pair.

1. Let `L` be the existing `roleNumbers()` score for the role. The planner uses four
   LiveBench parts and the executor uses five. Include the model's instruction-following
   score when available. Label its absence, as for Sonnet 5.5.
2. Let `C` be the CursorBench score for this model and effort. Combined quality is
   `Q = (L + C) / 2`.
3. Let `B` be the unrounded weekly percentage from `roleNumbers()`. Use the research
   cost per success for planning and the coding cost for execution. Use the planner
   basis for review. The current weekly allowances are $265 in Codex and $785 in Claude Code.
4. Estimate the effort's weekly cost as `W = B × cost(effort) / cost(High)`.
   Both costs come from CursorBench for the same model. Label this ratio as an estimate.
5. For a Mechanical candidate with no explicit effort, use the model's existing role
   score and weekly quota directly, `Q = L` and `W = B`. Skip the effort-specific
   calculations in steps 2 and 4. Never substitute a named effort for the default.
6. For Standard and Deep pools, including retries, keep candidates where
   `Q >= qualityFloor × max(Q)`. Mechanical pools have no floor.
   Select the largest `Q / W` among the remaining eligible candidates.
   Break exact ties by measured over provisional, higher quality, lower quota, lower
   effort, then ascending model ID. Never use input order to break a tie.

A stand-in is a measured row borrowed from another model until the real row arrives.
GPT-6.3 Astra uses GPT-6.2 Astra's LiveBench parts, its own 90.2 instruction-following
score and a cost multiplier of 0.8. Divide quota by its allowance multiplier of 3.
Apply each multiplier once. Use the model's own row as soon as it appears, drop the
stand-in multiplier and retain the independent allowance multiplier. Mark provisional
choices in the table and picker output.

### What wins with the saved data?

GPT-6.3 Astra High wins both Codex planning tiers. The best planning quality is 69.96,
so the minimum is 62.964. The High calculation gives `L = 75.52`, `C = 62.1`,
`Q = 68.81` and `W = 100 × 7.2474 × 0.8 / (265 × 3)`.

| Codex planner | Quality | Week per plan | Quality per point |
|---|---:|---:|---:|
| GPT-6.3 Astra High, provisional | 68.81 | 0.7293% | **94.35** |
| GPT-6.3 Astra Extra High, provisional | 69.96 | 1.1085% | 63.11 |
| GPT-6.2 Astra High | 68.42 | 2.7349% | 25.02 |
| GPT-6.2 Astra Extra High | 68.57 | 3.2859% | 20.87 |
| GPT-6.2 Sol High | 57.72 | 0.8691% | Below minimum |
| GPT-6.2 Sol Extra High | 58.12 | 1.0084% | Below minimum |

For Standard execution, Astra Medium costs an estimated
`100 × 5.5736 × 0.8 / (265 × 3) × 1.86 / 4.27 = 0.2443%` of the week.
The following rows show the winners and selected alternatives. For small, exact steps
compare all eligible candidates on each tool by `Q / W` alone.

| Executor | Quality | Week per step | Quality per point |
|---|---:|---:|---:|
| GPT-6.3 Astra Low, provisional | 66.48 | 0.0933% | 712.9 |
| GPT-6.1 Terra Low | 61.16 | 0.1697% | 360.3 |
| GPT-6.2 Sol Low | 60.74 | 0.1730% | 351.1 |
| GPT-6.3 Astra Medium, provisional | 72.48 | 0.2443% | 296.7 |
| GPT-6.2 Astra Medium | 73.02 | 1.2439% | 58.7 |
| GPT-6.2 Sol Medium | 66.79 | 0.3797% | 175.9 |
| GPT-6.3 Astra High, provisional | 75.28 | 0.5609% | 134.2 |
| GPT-6.3 Astra Extra High, provisional | 76.43 | 0.8525% | 89.7 |
| Opus 5.5 Low | 61.27 | 0.4654% | 131.7 |
| Sonnet 5.5 Low | 51.39 | 0.3223% | 159.4 |
| Haiku 5.5 default, no explicit effort | 70.77 | 0.1920% | 368.6 |
| Opus 5.5 Medium | 64.92 | 0.9275% | 70.0 |
| Sonnet 5.5 Medium | 52.64 | 0.4615% | 114.1 |
| Opus 5.5 High | 67.17 | 1.2594% | 53.3 |
| Opus 5.5 Extra High | 68.27 | 2.1283% | 32.1 |

For small, exact Claude Code steps, Haiku 5.5 at its default scores 368.6 points per
percentage point of the week. Sonnet Low scores 159.4 and Opus Low scores 131.7.
The separate rule for read-only helpers stays unchanged.

| Execution | Codex | Claude Code |
|---|---|---|
| Small, exact | gpt-6.3-astra Low | Haiku 5.5 at its default, no explicit effort |
| Standard | gpt-6.3-astra Medium | Opus 5.5 Medium |
| Standard retry | gpt-6.3-astra High | Opus 5.5 High |
| Deep | Ineligible | Opus 5.5 High |
| Deep retry | Ineligible | Opus 5.5 Extra High |

## Commands you will need

Run checks from the repository root. Each check must exit 0 unless a step names an expected failure.

| Purpose | Command |
|---|---|
| Regenerate from saved data | `node bin/cli.mjs models --offline` |
| Sync this repository's policy | `node scripts/sync-agents-md.mjs` |
| Check the policy | `node scripts/sync-agents-md.mjs --check` |
| Ranking and generation | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/executor-ranking.test.mjs test/models.test.mjs test/livebench.test.mjs` |
| Routing and checks before launch | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/pick-model.test.mjs test/preflight.test.mjs` |
| Policy tests | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/agents-md.test.mjs test/sync-agents-md.test.mjs` |
| All repository checks | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` |

## Scope

Only these files may change during implementation.

- `data/models.json`, `bin/models.mjs`, `bin/cli.mjs`, and `bin/livebench.mjs` for shared scoring helpers.
- `skills/scope/SKILL.md`, `skills/scope/scripts/pick-model.mjs` and
  `skills/scope/references/{estimates.md,executors.md,prompts.md,routing.json}`.
- `skills/preflight/scripts/preflight.mjs` and `skills/preflight/references/{needs.md,needs-example.json}`.
- `template/AGENTS.md` and the generated policy in `AGENTS.md`.
- `docs/{models,agents,improve,runbook,updating}.md`.
- `test/{models,livebench,pick-model,preflight,agents-md}.test.mjs`,
  new `test/executor-ranking.test.mjs` and its fixtures under `test/fixtures/`.
- This plan and row 048 of `plans/README.md`.

Keep the two saved benchmark snapshots, completed plans, permission settings, account data
and the separate `/improve` advisor pairing unchanged. Use fixtures for refresh tests.
Consumer updates, external messages and changes to subscriptions or credits are outside this plan.

## Git workflow

Work on the current branch and leave unrelated changes alone. Never stage, commit, switch
branches, push or open a pull request. At completion print the command blocks from
Reporting back in `AGENTS.md` with only the task's paths.

## Steps

### Step 1 — Record the old behaviour

Run the drift check and record `git -c core.fsmonitor=false status --short`.
Use the subprocess pattern in `test/pick-model.test.mjs` and the temporary checkout
in `test/livebench.test.mjs`. Capture existing picker results for a differential test
that compares the old and new behaviours. Write tests for the cases under Test plan.

**Verify** — Run the ranking and routing commands. Record each new test failing for the
intended reason on the old behaviour. A missing import or fixture is not evidence.

### Step 2 — Resolve the model choices once

Replace the repeated winners in `routing.executors` and `routing.tiers` with eligibility,
attempt rules and `qualityFloor: 0.9`. Keep fixed Claude planning and review routes explicit.
Point `routing.plan` at this plan. Add one resolver in `bin/models.mjs` that accepts the
policy and both snapshots. Use it for both planning tiers and every execution pool.
Apply the floor only to ranked Standard and Deep choices, including retries.
For Mechanical work, compare every eligible ratio. Preserve Haiku's `effort: null`
in the generated table and picker JSON. Omit the effort argument at launch.

Use `parseModelName()` and `classifyFamily()` on the exact base name. Fable has a null
family in the saved CursorBench rows. Exclude it from every automatic pool.
Discover new supported versions from matching rows without changing a winner list.
Report incomplete new candidates. Reject missing required rows, non-finite scores, invalid
scales and missing or non-positive costs before replacing a usable snapshot.

Feed the same resolved choices into `routingCells()`, `pickTable()`, the role and effort
tables, the proposal line, `renderModelsDoc()` and the source CLI. Preserve the distinction
between a plan, its review and a retry even when the same model fills several roles.
Keep unrounded costs for ranking and preflight, including multiplication by step count.
Show enough decimals that a positive cost never displays as zero.

Recompute on every run, including offline runs and unchanged release IDs. Preserve the
existing download cache for an unchanged release. Use the saved data on that path.
Show changes of winner, effort, score and quota on refresh. Validate the combined result
before writing new inputs or outputs. Keep the last usable data on failure and report it.

**Verify** — Run offline generation and the ranking command. Both must exit 0.
In `test/executor-ranking.test.mjs`, use the temporary checkout from Step 1.
Raise only GPT-6.3 Astra High's fixture cost from $4.27 to $8.00. Extra High must
then beat High for both plans because its relative cost falls. In a separate fixture,
raise only Astra Medium's $1.86 cost to $6.00. High must win Standard execution.
Add a Mechanical fixture where the most efficient candidate scores below 90% of
the best quality. It must still win. On the same scores and costs a Standard or
Deep ranking must exclude it. Show this test failing with the floor applied to all tiers.
Read the five generated files as buffers before and after a second offline run
in the temporary checkout. Assert equal bytes for each file.

### Step 3 — Choose a planner when Codex is missing or full

Update `pick()`, `parsePickArgs()`, `runPick()`, CLI help and preflight together.
An explicit tool asks which route that tool offers. Before launch the coordinating
session checks the preferred tool and the limits in `executors.md`.

- Use Claude Code when Codex is missing or its available window cannot cover the step
  and reserve. Check executable availability separately. An installed tool with an
  unreadable usage response has unknown usage. Do not declare its allowance exhausted.
- Keep the existing checks for an explicit limit and one full window. A missing Codex
  executable must not require a fabricated usage percentage or a successful Codex probe.
- In Claude Code, select Opus 5.5 High for Standard and Opus 5.5 Extra High for
  Deep without checking the Claude account. Only an explicit request can select Fable.
- Keep the single Deep review in its own slot. Always use a fresh Opus 5.5 High
  reviewer, including when Opus Extra High wrote the plan. A second review is refused.

**Verify** — Run the routing command and the first two commands in Current state.
Both commands exit 0 with Opus 5.5 High and Opus 5.5 Extra High respectively.
Omitting the tool returns gpt-6.3-astra High for both tiers with today's data.

### Step 4 — Keep Deep retries in Claude Code

Keep the first two attempts on the initial route. Use the computed retry row from
attempt 3 for Standard and Deep. For Deep, remove the Codex route on every attempt.
Keep Mechanical attempts on the route chosen without a floor. Preserve validation of attempts and the distinction
between a usage error and a refusal.

In `test/preflight.test.mjs` replace the general-purpose `deepCodexRetry` fixture with
a valid Standard Codex retry for usage arithmetic. Keep explicit refusals for Deep
Codex execution. Check that rounding a small cost cannot admit an over-budget run.

**Verify** — Run the routing command. The third command in Current state now returns
Opus 5.5 Extra High. Adding `--tool Codex` exits 1 on attempts 1, 2 and 3.
With the saved data the following commands must exit 0. Expect `gpt-6.3-astra` with
`"effort":"low"` and `Haiku 5.5` with `"effort":null`, respectively.

```bash
node skills/scope/scripts/pick-model.mjs --tier mechanical --role execute --tool Codex --json
node skills/scope/scripts/pick-model.mjs --tier mechanical --role execute --tool "Claude Code" --json
```

### Step 5 — Announce handoffs and document both planning paths

Add this rule inside the `proposing-work` markers in `template/AGENTS.md`.

> Before every handoff to Codex and every model change the Claude session makes,
> say in one line which step, model, effort and tool will run. Give the reason for a change.

Use these examples in `executors.md`.

> Step 2 — gpt-6.3-astra Medium in Codex will generate the model tables.
>
> Step 3 — Opus 5.5 Extra High in Claude Code will plan because Codex is unavailable.

Repeat the line for a new Codex handoff even if the choice is unchanged. Report a
different actual model when discovered. The status line covers unchanged local work.
Keep the existing proposal and estimate rules. Sync the local policy from the template.

Update PLANNING, PLANNER RUNS, the planner prompts and the examples in scope and
preflight. Use the selected effort in launches and resumes. Preserve `xhigh` for
Codex Extra High when it wins. Keep the Codex draft read-only, ask the questions in
one round and resume the same thread with writes limited to `plans/`.

Without Codex, the selected Claude planner drafts first, receives the answers and
writes only the plan and index. Send the one Deep review's findings to the original
planner. Keep the five-finding limit and the two-round rule. Update the runbook and
refresh instructions. Regenerate every marked model region and `routing.json` from source.

**Verify** — Run the policy sync, its check, offline generation and the policy tests.
All four must exit 0. In `test/agents-md.test.mjs`, check that the synced section
names both announcement triggers and all three details. In `test/models.test.mjs`,
check the planning and retry examples against the two fixture winners from Step 2.
An example that always prescribes Extra High for Deep Codex planning or sends a
Deep retry to Codex must fail the ranking command.

### Step 6 — Check the whole change and obtain a fresh review

Run the narrow checks first and the full suite after each completed change. Repeat
offline generation and compare the contents. The coordinating Claude session reruns
the full suite outside the Codex sandbox if process lookup or localhost is blocked.

Read `skills/drive/references/fresh-review.md`. Give a fresh Opus 5.5 Medium reviewer
only the task diff, new files, criteria and applicable review rules. Have it state
expected results first and try both pickers and preflight with real inputs. Resolve
disagreements by running the disputed case. Record results and update the index.

**Verify** — Run the full repository check and `git -c core.fsmonitor=false diff --check`.
Both exit 0. Account for untracked files separately with `git -c core.fsmonitor=false status --short`.

## Test plan

Test what callers see. Each new test must fail with its change undone. Delete tests
that pass either way and report why. Never relax a check to reach green.

| Test file | Cases |
|---|---|
| `test/executor-ranking.test.mjs` | Test just below, at and above the floor for Standard, Standard retry, Deep and Deep retry. A cheaper candidate below the floor can win Mechanical on efficiency alone. Cover default effort, exact ties, missing costs, invalid scales and tiny positive quotas. Generate permutations to prove input order cannot change a winner. Reject a fixed Fable planner and exclude Fable even when it would win execution. |
| `test/models.test.mjs`, `test/livebench.test.mjs` | New supported version, score-only and effort-cost changes, real row replacing a stand-in, invalid refresh, repeated generation and agreement across all outputs. |
| `test/pick-model.test.mjs` | Source and installed pickers agree in text and JSON. Both Codex plans can change effort. Exercise both Opus planning efforts, exactly one review, attempts 1–3, unknown tools and malformed arguments. |
| `test/pick-model.test.mjs`, `test/preflight.test.mjs` | Check both Mechanical winners in Step 4. On Claude Code, accept Haiku 5.5 with effort omitted from the needs file. Reject Haiku with an explicit effort and Opus 5.5 Low for that saved-data slot. |
| `test/preflight.test.mjs` | Missing executable, full, available and unknown windows, reserve boundary, wrong model or effort and precision across many steps. |
| `test/agents-md.test.mjs` | A synced policy carries the handoff and model-change rule. Check an example transcript for repeated Codex handoffs and an unchanged local step during review. |

For the differential test, normalise display precision and compare unchanged routes,
refusals and exit codes. List the approved differences in the test fixture. They are
computed winners and costs, Claude planner fallbacks, the new retry routes and the
associated conditions. Preserve all existing malformed-input and failed-refresh checks.

## Done criteria

Record the result of each command from Commands you will need before checking its box.

- [x] **Ranking and generation** exits 0 for the saved winners, both changed winners,
  the Fable exclusion and the byte comparison in Step 2.
- [x] **Ranking and generation** passes the below-floor fixture only for Mechanical work.
  The four Standard and Deep execution pools enforce the 90% minimum.
- [x] Both Mechanical commands in Step 4 exit 0 and return gpt-6.3-astra Low in
  Codex and Haiku 5.5 with null effort in Claude Code. Preflight rejects Opus 5.5 Low for that slot.
- [x] **Routing and checks before launch** exits 0 for both pickers, both Opus planning efforts,
  the separate Deep review and the refusal of every Deep Codex execution attempt.
- [x] **Check the policy** and **Policy tests** both exit 0 for the synced rule and its triggers.
- [x] **All repository checks** exits 0. The Step 1 record lists the original failure
  of each new test. The Step 6 review has no unresolved blocking findings.
- [x] `git -c core.fsmonitor=false diff --check` exits 0 and the Step 6 status command
  shows only in-scope changes beside the original unrelated paths.
- [x] The stage table records the outcome and `grep -E '^\| 048 .*\| DONE' plans/README.md`
  prints one row.

## STOP conditions

Stop if the code has drifted from Current state or a required edit falls outside Scope.
Stop if no safe route exists, permissions must change or a check still fails after three rounds of fixes.
Stop if a required winner cannot be launched at its stated effort or the data cannot
distinguish two model versions.
Never infer paid access or change account settings to continue.

## Maintenance notes

The effort cost ratio estimates how much of a week each success uses. Compare it with
measured usage as samples accumulate. Recheck allowance multipliers when subscriptions
change. Keep the reason for each changed winner visible in the refresh output.
