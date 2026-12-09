# Plan 028: Put the handoff in one known place, and resume through `/scope`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/scope/SKILL.md skills/scope/references/handoff.md skills/scope/references/estimates.md skills/scope/references/prompts.md skills/improve/references/reconcile.md skills/improve/UPSTREAM.md docs/runbook.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. Plans 026 and 027 change some of
> these files on purpose: compare only the lines quoted below.

## Status

- **Priority**: P1
- **Effort**: S
- **Tier and model**: Mechanical — plan: none, the plan is already written · execute: gpt-6.1-terra Low (Codex) · Haiku 5.5 (Claude Code)
- **Estimate**: execute 1 / 2 / 4 % of the Max 5x window on Haiku 5.5 (guess: no rows for Haiku). Run time 20 to 45 min (guess).
- **Risk**: LOW — text only, in skill files and one doc.
- **Depends on**: plans/026 (edits `prompts.md` and `estimates.md` first); plans/027 (edits `skills/scope/SKILL.md` first). Run after both; never in parallel with them.
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

A task that spans several sessions survives only through what one session leaves for the next.
Today the rules put the handoff in two places, and the prompt that starts the next session does
not start `/scope`, so the new session runs without the rules that keep it inside the window.
`handoff.md` saves the handoff "as a file beside the plan file", with no name, while `estimates.md`
and the runbook write it "in the plan file", and `reconcile.md` looks in neither. The resume
prompt names the plan file, the handoff and the stage, but `/scope` has
`disable-model-invocation: true`, so only a typed `/scope` loads it.

This compounds with every session boundary: each one is a chance to lose the handoff or to run
the next stage with no reserve, no stage report and no estimate row.

## Current state

- `skills/scope/references/handoff.md:1-5`:

  ```
  HANDOFF
  Write one whenever the session ends with a stage later, parked or
  unfinished. Ask me first; unattended, write it without asking. Save it as a file beside the plan file. Record the handoff's
  estimate before writing it and its actual after the second pass, as
  CALIBRATION ROWS says.
  ```

  Line 42-43: "Then do a second pass answering "What did you leave out that I'd miss?" and append
  the answer to the same file under that heading."
- `skills/scope/references/estimates.md:123-126` (WINDOW):

  ```
  - When the remainder reaches the reserve, finish the change in hand so
    nothing is left broken, and stop. Ask whether to write a handoff: where
    the work stands, what is verified and what is next, in the plan file, for
    a fresh session. Unattended, write it without asking.
  ```

- `template/AGENTS.md`, Long runs (synced into this repository's `AGENTS.md`): "Past about 150k
  tokens, or half the context window, write the state into the plan file and continue in a fresh
  session."
- `docs/runbook.md:115-121`: "Ask the agent to write where the work stands into the plan file".
- `skills/improve/references/reconcile.md:7`: "**IN PROGRESS** (stale) — flag it to the user; an
  executor probably died mid-run. Check the worktree if one exists." No handoff is read.
- `skills/scope/SKILL.md:3-5`: the description says "Use ONLY when the user types /scope", and
  line 5 is `disable-model-invocation: true`.
- `skills/scope/SKILL.md:52-55` (SIZE THE REQUEST): "Resuming: when a plan file or handoff for this
  task already exists, read those instead of repeating discovery. Start from the first stage that
  is neither done nor parked".
- `skills/scope/SKILL.md:229-239` (REPORT):

  ```
  REPORT
  Use the headings and the decision format of Reporting back in AGENTS.md,
  with every parked decision under Needs you. Add an estimate-versus-actual
  table (stage | chunk | model | effort | estimated % | actual % | estimated
  time | actual time) and a decision log limited to choices where a real
  alternative existed (decision, why, what the alternative would have cost or
  saved).
  - When stages remain, add the paths of the plan file and the handoff, when
    the window resets, how many windows the rest needs, and as the last line the prompt that resumes the work
    in a fresh session: both paths, the stage to start with, and the tier and
    effort to run it at.
  ```

  The plan file's stage table (`SKILL.md:117-119`) keeps estimates and actuals per stage, while
  this table asks per chunk for estimated and actual times. BUDGET (`SKILL.md:189-191`) gives each
  chunk a % of the window but no run time, and parallel chunks cannot measure either (`SKILL.md:219-221`: "their spend
  cannot be read or controlled until they finish").
- `skills/scope/references/prompts.md:17-25`: each receiving session fills in "that row's actual %
  and run time" in the plan file, while streams that run at the same time get "an append-only
  progress file for signals". Two streams running at once would both write the plan file, against
  `SKILL.md:172`: "One writer per set of files."
- `docs/runbook.md:105-111`: the stage prompt is "Continue plans/NNN-slug.md from the first step
  its status row does not list as verified.", and step 7 says "The last stage runs the gate and
  the review, and prints the commit commands."

## Decision for the author

Record the answer here, with the date, before step 1.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. A handoff lives in a `## Handoff` section at the end of the plan file, replaced by each new handoff.

1. **Where does a handoff live?** Steps 1 and 2 wait on this.
   - **A `## Handoff` section at the end of the plan file, replaced by each new handoff
     (recommended)** — pro: one file to pass, read and reconcile, as `estimates.md`, `AGENTS.md`
     and the runbook already say. Con: the plan file grows by the handoff's length while work is
     in progress.
   - **A file beside the plan file, named `<plan file name>.handoff.md`** — pro: the plan file
     stays short, and the handoff can be deleted once resumed. Con: three texts change to name the
     second file, and every resume and reconcile must look for it.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |
| Session cost | `node scripts/session-cost.mjs` | every profile within its budget in `test/session-cost.test.mjs` |

## Scope

**In scope**: `skills/scope/references/handoff.md`, `skills/scope/references/estimates.md` (WINDOW
only), `skills/scope/SKILL.md` (REPORT only), `skills/scope/references/prompts.md` (the parallel
streams bullet only), `skills/improve/references/reconcile.md`, `skills/improve/UPSTREAM.md`,
`docs/runbook.md`.

**Out of scope**:
- `template/AGENTS.md` and `AGENTS.md`: both already say "into the plan file". If Decision 1 picks
  the sibling file, list the Long runs sentence under Needs you instead of editing it; plan 030
  owns that file.
- The calibration rows: plan 026 owns them.
- Seed-only files: none. These are published skill files; consumers get them on `update`.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Give the handoff one place

- **If Decision 1 is the plan file section**: in `handoff.md:3`, replace "Save it as a file beside
  the plan file." with "Write it as a `## Handoff` section at the end of the plan file, replacing
  any earlier one." In `handoff.md:42-43`, replace "append the answer to the same file under that
  heading" with "add the answer to the same section under that heading".
- **If Decision 1 is the sibling file**: in `handoff.md:3`, replace the same sentence with "Save it
  beside the plan file as `<plan file name>.handoff.md`." In `estimates.md:125`, replace "in the
  plan file" with "in `<plan file name>.handoff.md` beside the plan file". In
  `docs/runbook.md:115` and `:120`, name the same file.

**Verify**: `grep -rn "beside the plan file" skills/scope` → no output for the section option, or
exactly the one new line in `handoff.md` for the sibling option.

### Step 2: Make reconcile read the handoff

In `skills/improve/references/reconcile.md:7`, replace "Check the worktree if one exists." with
"Read its handoff (the `## Handoff` section, or `<plan file name>.handoff.md`, as `/scope` writes
it) and report its next step." Then add one line to the local-changes list in
`skills/improve/UPSTREAM.md`: "- `reconcile.md` reads a stale plan's handoff instead of looking
for a worktree."

**Verify**: `grep -c "handoff" skills/improve/references/reconcile.md` → `1`;
`grep -c "reconcile.md" skills/improve/UPSTREAM.md` → at least `1`.

### Step 3: Make the resume prompt start `/scope`

In `skills/scope/SKILL.md`, REPORT, replace "the prompt that resumes the work in a fresh session:
both paths, the stage to start with, and the tier and effort to run it at." with "the prompt that
resumes the work in a fresh session. It starts with `/scope` (in a tool without slash commands:
"Use the scope skill"), then names the plan file, the handoff, the stage to start with, and the
tier and effort to run it at."

**Verify**: `grep -c 'It starts with `/scope`' skills/scope/SKILL.md` → `1`.

### Step 4: Report estimates per stage, as the plan file keeps them

In `skills/scope/SKILL.md`, REPORT, replace "(stage | chunk | model | effort | estimated % | actual
% | estimated time | actual time)" with "(stage | tier and effort | estimated % | actual % | run
time, estimated / actual), copied from the plan file's stage table".

**Verify**: `grep -c "copied from the plan file's stage table" skills/scope/SKILL.md` → `1`.

### Step 5: Keep one writer for the plan file when streams run at once

In `skills/scope/references/prompts.md`, at the end of the bullet that starts "Give streams that
run at the same time a contract", add: "A stream that runs while others run writes its readings
and actuals to the progress file; the session that owns the plan file copies them into the stage
rows."

**Verify**: `grep -c "copies them into the stage" skills/scope/references/prompts.md` → `1`.

### Step 6: Run the gate at every stage in the runbook

In `docs/runbook.md:109-111`, replace step 6 and step 7 with: "6. Each stage runs the gate, then
updates the plan's status row. Open the plan file to see where the work stands; that costs no
tokens. 7. The last stage also runs the fresh review that `AGENTS.md` asks for, and prints the
commit commands."

**Verify**: `grep -c "Each stage runs the gate" docs/runbook.md` → `1`.

### Step 7: Gate and text review

Run the gate. Give a fresh agent on the Mechanical tier the diff and these criteria: every text
that names the handoff's place names the same place; the resume prompt starts `/scope`; every
command example in the diff runs.

**Verify**: `PASS npm-test`; the review lists nothing blocking.

## Test plan

No new test: the change is text. `test/skill-links.test.mjs` and `test/skills.test.mjs` in the gate
check the links and the `/command` names in the changed files.

## Done criteria

- [ ] Decision 1 is recorded, and step 1's check passes for the chosen option
- [ ] Steps 2 to 6 checks print the expected counts
- [ ] The gate prints `PASS npm-test`
- [ ] A fresh agent on the Mechanical tier reviewed the diff
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift beyond plans 026 and 027).
- Decision 1 has no recorded answer: do steps 3 to 6, then stop.
- A change would touch `template/AGENTS.md` or `AGENTS.md`.
- `node scripts/session-cost.mjs` shows a profile over its budget.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- A new place that writes or reads a handoff must name the same place as `handoff.md`.
- Deferred: the estimate id in runbook prompts, which waits on plan 026's choice of store.
