# Plan 036: Keep one task per session, name every helper's model, and set effort by tier

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. Do not edit `plans/README.md`: the coordinating
> session updates this plan's row, as "Schedule for plans 036 to 040" there says.
> Run only the narrow tests this plan names; the coordinating session, the one that starts each wave's executors and reviews their work, runs the
> full gate (`npm test`, the command that runs every fast check) once at the end of the wave.
>
> **Drift check (run first; it shows whether these files changed since the plan was written)**: `git diff --stat 8477a63..HEAD -- template/AGENTS.md AGENTS.md skills/scope/references/estimates.md skills/scope/references/prompts.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 Medium (Claude Code) · review: Opus 5.5 High (Claude Code)
- **Estimate**: 2 / 4 / 6 % of the Max 5x 5-hour window, review and coordination included. Basis: a 3 / 6 / 10 guess scaled by 0.6, the measured ratio of window points used to the likely guess over waves 1 to 4 of plans 026 to 035 (24 points against 40, `plans/README.md:121-124`). `calibration advise` was not run while writing this plan, because it needed an approval this session could not get. Run time 2 to 6 min: the measured range of the M-sized executors in those waves (`plans/README.md:89-90`, `:95-96`).
- **Risk**: MED — `template/AGENTS.md` loads on every request of every consumer project. A rule cut by mistake disappears everywhere at the next `update`.
- **Depends on**: plan 040's wave 0 audit, done on 2026-12-10. Runs in wave 1 with 037 and 039, which share no file with it. Plan 038 runs after it, because both edit `skills/scope/references/estimates.md`.
- **Category**: perf
- **Planned at**: commit `8477a63`, 2026-12-10

## Goal

Every session holds one task, hands off at a fixed size or age, names the model of every helper
agent it starts, and runs at an effort that matches the tier. A helper agent is a subagent that a
session starts to read, search or review for it. Effort is the setting that tells a model how
long to think before it answers.

## Why this matters

The usage tool, read on 2026-12-10 over 7 days, showed where the tokens go. These shares overlap:

- 48 to 63 % of usage came from sessions that should have started fresh after a task switch.
- 40 % came from sessions active over 8 or more separate hours.
- 21 to 24 % came from general-purpose helper agents whose model nobody chose, so they ran on the
  session's own, larger model.
- Up to 12 % came from max effort on tasks that did not need it.

A long session re-reads its whole context on every call, so each extra task makes every later call
cost more. The current rules name the fix only as a vague hint: "Propose commands for repeated
asks, new sessions for other work" (`template/AGENTS.md:71`) and "Fan reading and searching out to
fresh agents in parallel" (`:69`). Neither says when to hand off or which model a helper runs on.

An article on agent harnesses, published on 2026-12-08, measured the same pattern in an
illustrative support-desk test. A required specialist subagent added about 55 % to the cost, and a
reviewer on every tool call added about 89 %, with no gain in accuracy. Its advice is to give
real limits, to set depth with effort rather than with instructions, and to not require helper
agents. It also asks unattended runs for a way to report problems in the rules themselves, which
item (d) below adds.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [ ] `grep -c "new sessions for other work" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:0` and `AGENTS.md:0`
- [ ] `grep -c "One task per session" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:1` and `AGENTS.md:1`
- [ ] `grep -c "Haiku 5.5 to read and search" template/AGENTS.md` → `1`
- [ ] `grep -c "cost a step for nothing" template/AGENTS.md` → `1`
- [ ] `grep -c "A review lists every problem, blocking ones first" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:1` and `AGENTS.md:1`
- [ ] `grep -c "lists only what would block the merge" template/AGENTS.md AGENTS.md` → `template/AGENTS.md:0` and `AGENTS.md:0`
- [ ] `grep -c "max only when the author asks" skills/scope/references/estimates.md` → `1`
- [ ] `grep -c "If you can launch a" skills/scope/references/prompts.md` → `0`
- [ ] `node scripts/sync-agents-md.mjs --check` → exit 0, no conflict printed
- [ ] `node scripts/session-cost.mjs` → the `core` line's total is equal to or lower than the figure recorded in step 1, and so is every other profile's
- [ ] `node --test test/session-cost.test.mjs test/sync-agents-md.test.mjs test/agents-md.test.mjs test/models.test.mjs` → `# fail 0`
- [ ] `head -1 "$TMPDIR/plan-036/review.txt"` → `BLOCKING: 0`
- [ ] `git status --short` → no changed path outside this plan's Scope, except paths that plans 037 and 039 own in the same wave

## Decision for the author

Record the answers here, with the date, before step 2.

**Decided by the author on 2026-12-10**
- Decision 1: a session hands off after 4 hours of activity.
- Decision 2: the user-level rules file keeps only a short pointer. The author edits that file outside this repository.

1. **How many hours of activity before a session hands off?** Activity
   means hours in which the session made at least one call; 40 % of usage came from sessions
   active over 8 or more such hours.
   - **4 hours (recommended)** — pro: every session in the 40 % group hands off at least once,
     well before its context grows to its largest. Con: a long but focused run hands off once
     more than it would need to.
   - **8 hours** — pro: fewer handoffs on a long, focused task. Con: the sessions that the usage
     tool flagged keep running as they do now.
2. **What should the author's user-level rules file hold?** The author does it outside this
   repository. The user-level file (`~/.claude/CLAUDE.md` in Claude Code) repeats
   the Writing and git rules that `AGENTS.md` already loads in every managed repository, about 400
   tokens on every request. `docs/writing.md:83-85` already says a user-level copy "would load
   it twice".
   - **Keep only a short pointer there (recommended)** — pro: about 400 tokens fewer per request in
     every repository session. Con: a session outside a managed repository loses the full rules.
   - **Leave it as it is** — pro: the same rules in every session, managed or not. Con: the rules
     load twice inside every managed repository.

## Current state

- `template/AGENTS.md` holds marked policy sections (`<!-- skills:policy:<id>:begin -->` to
  `...:end -->`) that `update` rewrites in every consumer project. This repository's `AGENTS.md`
  carries copies of them, which `node scripts/sync-agents-md.mjs` writes from the template
  (`scripts/sync-agents-md.mjs`, 38 lines; `--check` writes nothing and exits 1 on a difference).
- `template/AGENTS.md:69` (Long runs; `AGENTS.md:93`):

  ```
  Keep contexts small. A long context is re-read on every call, so every call costs more as it grows. Past about 150k tokens, or half the context window, write the state into the plan file and continue in a fresh session. Fan reading and searching out to fresh agents in parallel; keep decisions, and edits to shared files, in one place, one at a time.
  ```

- `template/AGENTS.md:71` (Long runs; `AGENTS.md:95`):

  ```
  Log your own work through `run-log.mjs` first, and report stalls and stages as `estimates.md` says. Propose commands for repeated asks, new sessions for other work.
  ```

- `template/AGENTS.md:67` (Long runs; `AGENTS.md:91`):

  ```
  Watch the usage window. Before a job of more than a few steps, check that its high estimate fits what is left of the window minus a handoff reserve. The window rules are in `.agents/skills/scope/references/estimates.md`.
  ```

- `template/AGENTS.md:48` (Working by task size; `AGENTS.md:70`) ends with "Search the
  repository first, then one parent folder at a time; skip the home folder, Desktop and Documents
  unless needed." `skills/scope/references/estimates.md:113-115` (FIRST REPLY) gives the same rule
  in its own words: "Look first in any path the author named, then in the project repository,
  then in its parent folder, one level up at a time. Leave the home folder itself, Desktop and
  Documents alone unless the task needs them."
- `template/AGENTS.md:142` (Reporting back; `AGENTS.md:168`): "- **Found** — anything learned that
  was not a change."
- `template/AGENTS.md:183` (Reporting back; `AGENTS.md:209`) starts: "A review lists only what would
  block the merge; a problem the change did not introduce is marked pre-existing and goes under
  Found." Plan 040's baseline audit (finding B17) reads this as a severity filter. The Opus 5.5
  notes in the claude-api skill build on the Opus 5 notes, which say the model follows such a
  filter literally and finds fewer real problems, and advise reporting everything, then filtering.
- `template/AGENTS.md:106` (Verifying) already sets the reviewer's tier: "Code logic, security and
  changes to checks get a strong agent, on the Standard tier or above" and "When unsure, review on
  the Standard tier." This plan does not repeat that in Long runs.
- `/scope`'s delegation test, `skills/scope/SKILL.md:139-155` (DECIDE THE SHAPE): a chunk goes to a
  subagent when it is independent and cheap to hand over, and it is either big enough ("likely more
  than 10 tool calls, or reading where you only need the conclusion") or cheaper elsewhere. Lines
  167-169 already tell `/scope` to set the model and effort on every subagent; only `/scope` reads
  that file.
- `skills/scope/references/estimates.md:54-68` is the role table between
  `<!-- skills:models:role-table:begin -->` and `...:end -->`. `skills-setup models` rewrites
  everything between those markers (`bin/models.mjs:462`), so this plan edits only the bullets after
  it, `estimates.md:70-75`. `estimates.md:99-101` says the Deep planner never runs at max effort:
  "CursorBench scores it 61.3 at max against 58.8 at extra high, for 2.8 times the tokens per task."
- `skills/scope/references/prompts.md:11-16` makes every printed prompt start by wrapping its work
  in a subagent: "If you can launch a subagent with an explicit model and effort, run the work below
  in one set to those; otherwise state the model and effort you are running at before you start,
  and stop if it is below that tier."
- The always-loaded budget: `test/session-cost.test.mjs:15-22` fails when a profile's total passes
  its budget (`core: 5840`). `node scripts/session-cost.mjs` prints each profile's total, counting 3
  characters per token (`scripts/session-cost.mjs:11`).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines; record them in step 1 |
| Sync this repository's `AGENTS.md` | `node scripts/sync-agents-md.mjs` | no conflict printed |
| Sync check | `node scripts/sync-agents-md.mjs --check` | exit 0 |
| Narrow tests | `node --test test/session-cost.test.mjs test/sync-agents-md.test.mjs test/agents-md.test.mjs test/models.test.mjs` | `# fail 0` |

## Scope

**In scope**: `template/AGENTS.md` (marked sections only), `AGENTS.md` (only through
`node scripts/sync-agents-md.mjs`), `skills/scope/references/estimates.md` (lines 70-75 only, never
inside a `skills:models` marker), `skills/scope/references/prompts.md`.

**Out of scope**:
- Non-negotiable in `template/AGENTS.md:7-27`: unmarked, so seed-only; an edit reaches no existing
  project.
- `skills/scope/SKILL.md`: its delegation test stays as it is; Long runs states a short form of it.
- The WINDOW section of `estimates.md`: plan 038 owns it.
- The author's user-level rules file: the author cuts it to a short pointer, as Decision 2 records.
- Raising any budget in `test/session-cost.test.mjs`.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with the
  in-scope paths you changed in `git add`. The author commits after the review.

## Steps

### Step 1: Record the session cost

Run `node scripts/session-cost.mjs` and copy its six lines into your report.

**Verify**: six lines, one per profile; `core` is at or below 5,840.

### Step 2: Rewrite the Long runs rules on sessions and helpers

In `template/AGENTS.md:69`, replace the whole paragraph with the text below. The 4 hours come from
Decision 1.

```
One task per session: a long context is re-read on every call. On an unrelated request, past about 150k tokens or half the context window, or after 4 hours of activity, write the state into the plan file and continue in a fresh session. Give a helper agent only an independent chunk that is quick to brief and either large or cheaper on a smaller model, and name its model: Haiku 5.5 to read and search. Keep decisions and edits to shared files in one place.
```

In `:71`, replace "Propose commands for repeated asks, new sessions for other work." with "Propose a
command for an ask that repeats."

In `:67`, replace the paragraph with: "Before a job of more than a few steps, check its high estimate
against the usage window, as WINDOW in `.agents/skills/scope/references/estimates.md` says."

**Verify**: `grep -c "One task per session" template/AGENTS.md` → `1`;
`grep -c "Watch the usage window" template/AGENTS.md` → `0`.

### Step 3: Add the rule-feedback line to Found, cut one repeat, and replace the review-filter sentence

In `template/AGENTS.md:142`, replace the Found line with: "- **Found** — anything learned that was
not a change, and one line on any rule that was unclear, clashed with another or cost a step for
nothing."

In `:48`, delete the second sentence, "Search the repository first, then one parent folder at a
time; skip the home folder, Desktop and Documents unless needed." `estimates.md:113-115` keeps it,
and the first sentence of `:48` already sends every task past a few steps there.

In `:183`, replace the first sentence, "A review lists only what would block the merge; a problem
the change did not introduce is marked pre-existing and goes under Found.", with "A review lists
every problem, blocking ones first; one the change did not introduce is marked pre-existing and
goes under Found." The new sentence is 3 characters shorter, so the always-loaded cost does not
grow. Leave the rest of the paragraph as it is. This comes from plan 040's baseline audit,
finding B17.

**Verify**: `grep -c "cost a step for nothing" template/AGENTS.md` → `1`;
`grep -c "one parent folder at a time" template/AGENTS.md` → `0`;
`grep -c "A review lists every problem, blocking ones first" template/AGENTS.md` → `1`.

### Step 4: Name the helper models and the default effort in `estimates.md`

After `skills/scope/references/estimates.md:75`, outside every `skills:models` marker, add two
bullets:

```
- A helper agent that reads or searches runs on Haiku 5.5 in Claude Code, or the Mechanical
  executor elsewhere; one that reviews follows Verifying in AGENTS.md. Name the model and
  effort on every launch: a helper left on the default runs on the session's own model.
- Effort, when nothing above names one: high to plan and for Deep steps, medium for Standard
  steps, and max only when the author asks. Max costs far more tokens for a small gain, as
  PLANNING says.
```

**Verify**: `grep -c "max only when the author asks" skills/scope/references/estimates.md` → `1`;
`node --test test/models.test.mjs test/livebench.test.mjs` → `# fail 0` (the generated regions are
unchanged).

### Step 5: Stop printed prompts from requiring a subagent

In `skills/scope/references/prompts.md:13-16`, replace the sentence that starts "Then this line: "If
you can launch a subagent" with:

```
  Then this line: "State the model and effort you are running at before you
  start, and stop if it is below that tier. This is one task: on an unrelated
  request, write the state into the plan file and stop."
```

**Verify**: `grep -c "If you can launch a" skills/scope/references/prompts.md` → `0`.

### Step 6: Sync and measure

Run `node scripts/sync-agents-md.mjs`, then `node scripts/session-cost.mjs`.

If any profile's total is above its step 1 figure, shorten in this order and measure after each:
(1) in the Found line, drop ", clashed with another"; (2) in the new Long runs paragraph, drop "or
half the context window, ". If a profile is still above its step 1 figure, STOP.

**Verify**: the sync prints no conflict; every profile's total is equal to or lower than in step 1;
`node --test test/session-cost.test.mjs test/sync-agents-md.test.mjs test/agents-md.test.mjs` →
`# fail 0`.

### Step 7: Fresh review

The coordinating session gives a fresh agent on Opus 5.5 High the diff of the in-scope paths and
these criteria, never the executor's report:

- No rule was lost: each cut sentence is stated elsewhere, at the line this plan names.
- The new Long runs text matches `/scope`'s delegation test at `skills/scope/SKILL.md:139-155` and
  does not require a helper for any task.
- No `skills:models` region in `estimates.md` changed.
- The review sentence at `template/AGENTS.md:183` still sends pre-existing problems to Found, and
  a review that follows it still puts blocking problems first.
- Every command in the diff runs as written.

The reviewer writes its verdict to `$TMPDIR/plan-036/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-036/review.txt"` → `BLOCKING: 0`.

## Test plan

No new test: the change is policy text. The checks that could fail are already in the gate (`npm test`):
`test/session-cost.test.mjs` fails when a profile grows past its budget, `test/sync-agents-md.test.mjs`
fails when `AGENTS.md` drifts from the template, and `test/models.test.mjs` fails when a generated
region in `estimates.md` was edited by hand. Step 6 compares the session cost with step 1, which is
stricter than the budget test, because the budget leaves some room.

## STOP conditions

- The quoted lines do not match the files (drift).
- `node scripts/sync-agents-md.mjs --check` fails on the unchanged tree: this repository's
  `AGENTS.md` has drifted from the template; report the diff instead of syncing.
- The sync reports a conflict.
- After the two fallback cuts in step 6, a profile's total is still above its step 1 figure.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Give the
session cost per profile before and after.

## Maintenance notes

- Consumer projects get the new Long runs, task-size and Reporting back text on their next
  `update`, because all three sections are marked. Non-negotiable and the Cursor rules file are
  seed-only and do not change.
- "Haiku 5.5" now appears in Long runs and in the bullets step 4 adds after `estimates.md:75`,
  outside the generated regions.
  When `skills-setup models` changes the Mechanical executor, update both by hand.
- Plan 040 measures this change with the harness and prompt audits. If the audits show the new
  helper rule is ignored, a check belongs in `/scope`, not more prose here.
- Plan 040's baseline audit, 2026-12-10, checked this plan. Steps 2, 3 and 5 already cover its
  findings B1, B2, B10 and B16; the review sentence in step 3 was added for B17. Its finding B6,
  that the move to a fresh session is a guard the model no longer needs, does not fit here: the
  rule exists for cost, and the usage tool's shares are its measurement.
