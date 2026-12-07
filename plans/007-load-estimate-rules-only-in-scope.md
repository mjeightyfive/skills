# Plan 007: Load the estimate rules only when `/scope` runs

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- template/AGENTS.md AGENTS.md bin/models.mjs skills/scope skills/improve/references/plan-template.md test`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: L
- **Tier and model**: Deep — Opus 5.5 High · Cursor: Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High · Codex: gpt-6.2-astra High
- **Estimate**: 5 / 9 / 15 on Max 5x (guess), 1 h to 2 h 30 min
- **Risk**: MED, because it moves policy text that every project receives
- **Depends on**: plans/006-count-what-loads-in-session-cost.md (reads the measure that shows the saving)
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The Proposing work and Long runs sections of `template/AGENTS.md` carry the full estimate
rules, the model tables and the window rules. Every request in every project reads them, even
when the task is a typo. They are needed only when a task is big enough to plan. Moving them
into the `/scope` skill's reference files saves about 1,300 tokens per request. The move also
lets two conflicts be settled in one place.

## Current state

- `template/AGENTS.md` — Proposing work and Long runs hold the estimate and window rules. `AGENTS.md` in this repository receives them by sync.
- `bin/models.mjs` — writes generated regions into `AGENTS.md`, marked `skills:models:*`. These regions must move to the skill file.
- `skills/scope/references/estimates.md` — where the rules go.
- `skills/improve/references/plan-template.md` — has no field for a model or an effort.
- Two conflicts to settle:
  - `template/AGENTS.md` says every plan's Status names a model and an effort. `/scope` says plan files name none, and the plan template has no field for them.
  - `/scope` allows "low or medium" effort for the Standard tier, while `template/AGENTS.md` sets Standard at Medium.
- Proposing work rules that `/scope` does not yet hold, which must be added to the reference file:
  - when to give a full estimate;
  - every tool named, in a table with one column per tool;
  - the tier name elsewhere, and the one-line format for a single task;
  - "no model" for steps that need none;
  - the data-folder rule;
  - "enforcement does not travel";
  - handed-off prompts that are the same in every tool but for the model, effort and enforcement;
  - the effort table itself.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Policy sync | the snippet in plan 004, "Commands you will need" | no output |
| Measure | `node scripts/session-cost.mjs` | every profile within its budget |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `template/AGENTS.md`, `AGENTS.md` (by sync only), `bin/models.mjs`, `skills/scope/SKILL.md`, `skills/scope/references/estimates.md`, `skills/improve/references/plan-template.md`, `test/session-cost.test.mjs` (budgets), `docs/models.md`, `docs/scope.md`.

**Out of scope**: `skills/improve/SKILL.md` and `skills/drive/`, which plans 014 and 015 change. Plan 015 depends on this plan, so do not shorten `estimates.md` here beyond the move.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Read how the model regions are generated

Read `bin/models.mjs` and find every place that writes or checks the `skills:models:*` markers, including tests. List them in your notes.

**Verify**: you can say which file receives each generated region today. If a region is read by a test you did not expect, STOP.

### Step 2: Move the generated regions

Make `bin/models.mjs` write the model table and the proposing line into `skills/scope/references/estimates.md` instead of `template/AGENTS.md`. Update the tests that read the old place.

**Verify**: `npm test` passes with the regions in the new file and absent from `AGENTS.md` after the sync.

### Step 3: Shrink the policy text

- Reduce Proposing work in `template/AGENTS.md` to two lines: say what to propose and name `/scope` for the rules.
- Reduce the "watch the window" part of Long runs to one line that points to `/scope`.
- Add the rules listed under "Current state" to `skills/scope/references/estimates.md`, each as short plain sentences.

**Verify**: after the sync, `node scripts/session-cost.mjs` shows each profile lower by about 1,300 tokens, within 20 %.

### Step 4: Settle the two conflicts

- Keep "Status names tier, model and effort". Add `Tier and model` and `Estimate` fields to `skills/improve/references/plan-template.md`, as this repository's own plans use them.
- Change `/scope`'s "low or medium" for Standard to Medium, to match `template/AGENTS.md`.

**Verify**: `grep -rn "low or medium" skills template docs` returns no matches.

### Step 5: Lower the budgets

In `test/session-cost.test.mjs`, lower each budget to the new measured value rounded up to the next 10. State this under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

## Test plan

- A test that fails when `AGENTS.md` contains a `skills:models:*` marker after the sync. Seen failing on the old code.
- The lowered budgets are the check that the saving stays. Run `node scripts/session-cost.mjs` and confirm the new figures.
- A fresh agent reviews the diff, because policy text and a check change. Its criteria: every rule that left `AGENTS.md` is present in the `/scope` reference.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `grep -c "skills:models" AGENTS.md` prints 0
- [ ] `node scripts/session-cost.mjs` shows each profile about 1,300 tokens lower than before this plan
- [ ] Each rule in the "Current state" list is found by `grep` in `skills/scope/references/estimates.md`
- [ ] `plans/README.md` status row updated

## STOP conditions

- The code in "Current state" does not match what you read.
- A step's verification still fails after three rounds of fixes.
- A consuming project's test reads text that this plan removes from `template/AGENTS.md`.
- The fix appears to need a change in a file outside Scope.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched, and the budget change with its reason.
- **Found** — the measured saving, and any rule that had no home in `/scope`.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Unmarked prose in `template/AGENTS.md` is copied once, so a repository that already has the file keeps the long text until its policy sections are synced. Say so in the report.
- Plan 015 shortens the same reference file afterwards.
- A later change to a model table now happens in the skill file, not in the policy.
