# Plan 021: Route planning and execution to the best model on each subscription

> **Executor instructions**: Follow this plan step by step. Run every verification command and
> confirm the expected result before moving to the next step. If anything in "STOP conditions"
> occurs, stop and report. When done, update this plan's row in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 06f15b6..HEAD -- bin/models.mjs data/models.json test/models.test.mjs docs/agents.md docs/models.md skills/scope/references/estimates.md`
> If any in-scope file changed since this plan was written, compare "Current state" with the
> live code; on a mismatch, stop.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: 3 / 6 / 10 on Max 5x (guess), 30 min to 1 h
- **Risk**: LOW
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `06f15b6`, 2026-12-08

## Why this matters

The effort table names one model per tier and tool, picked from CursorBench, with a Cursor
column the author no longer pays for. The author now holds two subscriptions, Claude Max 5x and
ChatGPT Plus, and wants a planner model to write each plan and an executor model to carry out
each step. The research below shows that the best planner and the best executor differ, and
that Max 5x gives about 15 times the weekly quota of Plus, so the choice must weigh quota as
well as score. After this plan, agents read one short table in the estimates reference and know
which model plans and which executes, with the reason, at the cost of one file read.

## Decisions this plan records

Research done on 2026-12-08. Sources: LiveBench release `20261106` (https://livebench.ai, files
`data/20261106/table.csv`, `cost.csv`, `breakdown.json`), BenchLM instruction-following board
(https://benchlm.ai/instruction-following), and the Wokey quota tracker
(https://wokey.ai/coding-plan-comparison): Max 5x is worth about $785 a week at API prices, Plus
about $53. Max 5x therefore gives about three times more use per dollar of fee.

- **Planner score** is the mean of LiveBench Delegated Operations (write a command another agent
  follows to the letter), Long-Run Operations, Reasoning, Research, and BenchLM instruction
  following.
- **Executor score** is the mean of LiveBench Coding, Hard Fixes (every requirement in the brief),
  Systems Engineering (build from a spec), Operations and Commerce Apps (keep a live app correct
  as requirements change), Browser Sequential Planning (ordered steps), and instruction following.
- **Quota per task** is LiveBench API cost per successful task divided by the plan's weekly
  quota. A LiveBench Research task stands in for a plan.

Planners, in order of use:

1. Opus 5.5 High, Claude Code. Standard plans, and every planning discussion. Score 69.7, 1.3% of the Max week per plan.
2. Fable 5.2 High, Claude Code. Deep plans. Work that is hard to undo, or a plan an executor
   follows without judgement, counts as Deep. Score 80.8 and 1.8% per plan, both measured at xhigh. It runs at
   high, as Anthropic's model guide advises for Fable 5.2, and at xhigh only when a plan written
   at high left a gap that an executor hit. LiveBench measured Fable lower at max than at xhigh.
3. gpt-6.2-astra High, Codex. A review, once, of a Deep plan Fable wrote: at most five problems.
   It sits in the Deep plan cell, so its cost reaches the estimate.
   Score 74.0, but 13.7% of
   the Plus week per plan, which is about five Sol coding steps.

The planning discussion runs on Opus, in one session, with a running list of decisions in the draft
plan, written to `plans/NNN` once it settles. Fable and Astra each see the finished plan once, in a fresh session. A model
switch mid-discussion would re-read the whole conversation without the cache, because a prompt
cache serves only the model that wrote it, and Fable costs twice Opus per token.

Executors, in order of use:

1. gpt-6.1-terra Low, Codex. Small, exact steps: one file, or a clear list of
   requirements. Score 87.4, Hard Fixes 81.7, 2.7% of the Plus week
   per coding step.
2. gpt-6.2-sol Medium, Codex. Steps with several parts. Score 83.1, 2.5% per coding step.
3. Opus 5.5 Medium, Claude Code. Long or hard steps, and every step once Plus runs out.
   In the Deep tier it executes at high effort, because those steps are the hardest. Score 79.8,
   1.3% of the Max week per coding step; a long task costs 14.7% of the Max week against 12.1% of
   the Plus week on Sol, and Opus scores higher on long work (72.8 against 63.6).
4. Haiku 5.5, Claude Code. Mechanical edits: renames, file moves, config. Score 70.8, 0.2% per coding step.
5. gpt-6-astra High, Codex. Retry a short, hard step that failed twice. Score 87.6, but 7.1% of the
   Plus week per coding step, and one long task costs 128% of a Plus week.

Rejected: GPT-6 Astra as the first executor (empties Plus after about 14 coding steps); Sonnet 5.5
(Opus costs about the same per success and scores higher on every executor test); the Cursor
column (the author dropped Cursor); Gemini and Grok as choices (not on the author's
subscriptions). Gemini 4 Neon (planner 83.7, executor 84.3), Gemini 4 Hydrogen (65.3, 69.8) and
Grok 4.7 (57.2, 47.4) stay as comparison rows only.

## Current state

- `data/models.json` — the policy. `roles` picks Opus and Sol rows from the CursorBench snapshot;
  `codex` names the Codex model per tier; `cursorPinned` pins Grok 4.7 into the Cursor column;
  `effortWork` holds the Work column text.
- `bin/models.mjs` — `toolColumns()` builds the Claude Code, Cursor and Codex cells from the
  CursorBench picks, `codexCells()` and `pinnedCursorCells()`. `renderEffortTable()` and
  `renderProposingLine()` render them. `FILE_REGIONS` writes the regions into `docs/improve.md`,
  `docs/agents.md` and `skills/scope/references/estimates.md`. `renderModelsDoc()` writes
  `docs/models.md`.
- `skills/scope/references/estimates.md` — read once per session before the first estimate. Holds
  the `proposing-line` and `effort-table` regions, and prose that asks for a column per tool.
- `docs/agents.md:119-145` — the effort table region and notes on the Cursor and Codex columns.
- `test/models.test.mjs` — tests for the Cursor and Codex cells.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Regenerate | `node bin/cli.mjs models --offline` | lists the rewritten regions, exit 0 |
| Model tests | `node --test test/models.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line, pass |

## Scope

**In scope**: `data/models.json`, `bin/models.mjs`, `test/models.test.mjs`, `docs/agents.md`,
`docs/models.md` (generated), `skills/scope/references/estimates.md`, `plans/README.md`.

**Out of scope**: the `/improve` role regions in `docs/improve.md` (they still pair Opus with Sol
from CursorBench and are left as they are); the `Proposing work` policy section in
`template/AGENTS.md`; the author's `subscriptions.json` in the data folder, which only the author
edits.

## Git workflow

Do not create branches, commit or push. Print the commands from Reporting back in `AGENTS.md`.

## Steps

### Step 1: Record the routing in the policy

In `data/models.json`, remove `codex` and `cursorPinned`, and add `routing` with: `asOf`,
`sources`, `tools` (Claude Code on Max 5x at $785 a week, Codex on Plus at $53), `planners` and
`executors` as listed above (model, tool, effort, use, score, quota per task), `comparison`
(the Gemini and Grok rows), and `tiers`, whose cells name a planner or executor and an optional
`when`.

**Verify**: `node -e "JSON.parse(require('fs').readFileSync('data/models.json','utf8')).routing.tiers.deep"` → prints the Deep cells.

### Step 2: Render the routing

In `bin/models.mjs`, replace `codexCells`, `pinnedCursorCells` and `toolColumns` with
`routingCells(policy)`, which validates every tier cell against the planner and executor lists,
the tools and the known efforts, and fails loudly on a mismatch. Render the effort table as
`| Tier | Work | Plan with | Execute with |`, the proposing line from the Deep row, a new
`role-table` region for `estimates.md`, and the same tables in `docs/models.md`.

**Verify**: `node bin/cli.mjs models --offline` → rewrites `docs/agents.md` and `estimates.md`.

### Step 3: Update the prose

In `estimates.md`, replace the per-tool columns with `Plan with` and `Execute with`, add the
`role-table` region, and say how a step split across two subscriptions is estimated: two
figures, `plan:` and `execute:`, each on its own tool's plan. In `docs/agents.md`, replace the Cursor and Codex notes under the table.

**Verify**: `grep -c "Cursor" skills/scope/references/estimates.md` → only the enforcement line.

### Step 4: Tests

Replace the Cursor and Codex tests with tests that the tier cells name only listed models, that
an unknown model, tool or effort fails, and that the proposing line names planner and executor.

**Verify**: the gate passes, and each new test fails with its check undone.

## Done criteria

- [ ] The gate passes.
- [ ] `grep -rn "cursorPinned\|codexCells" bin test data` returns nothing.
- [ ] `estimates.md` holds the role table with three planners, five executors and the comparison line.
- [ ] `plans/README.md` row 021 updated.

## STOP conditions

- A skill other than `scope` reads the Cursor or Codex column by name.
- The gate still fails after three rounds of fixes.

## Maintenance notes

- The scores and quota figures are a snapshot from 2026-12-08. Re-run the research when a new
  LiveBench release lands or a subscription changes, and edit `routing` in `data/models.json`.
- Since plan 022, `node bin/cli.mjs models` recomputes the scores and quotas from each LiveBench
  release; only the BenchLM and Wokey numbers are still entered by hand. See
  `plans/022-refresh-routing-scores-from-livebench.md`.
- `docs/improve.md` still pairs Opus with Sol for `/improve` runs. Align it with the routing in a
  later plan if the split proves out.
- A Fable-against-Opus planning test on three real tasks would confirm the planner order; the
  Fable lead rests on a four-task LiveBench subtask.
