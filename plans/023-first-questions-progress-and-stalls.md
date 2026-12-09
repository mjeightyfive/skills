# Plan 023: Agents ask the right first questions, report progress, and catch stalled runs

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: this plan was written on top of plans 021 and 022 before they were
> committed. Find the commit that added plan 021 with
> `git log --format=%h -1 -- plans/021-route-planning-and-execution-by-subscription.md`, then run
> `git diff --stat <that SHA>..HEAD -- template/AGENTS.md AGENTS.md skills/drive skills/scope/references/estimates.md docs/runbook.md test/run-log.test.mjs`.
> If the log prints nothing, plan 021 is not committed yet: STOP. If any in-scope file changed
> since that commit, compare the "Current state" excerpts against the live files; on a
> mismatch, STOP.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: plan: spent while writing this file. execute: 5 / 9 / 15 % of the Max 5x window on Opus 5.5 Medium (guess: no measured usage rows for this tool, model and plan); on gpt-6.2-sol in Codex, unknown, because no rows exist for Plus yet. Run time 40 min to 1 h 15 min (a 2 to 4 h guess scaled by 0.30, the measured time factor from 7 samples).
- **Risk**: MED — the policy text reaches every consumer project on `update`
- **Depends on**: plans/021-route-planning-and-execution-by-subscription.md (edits the `estimates.md` it rewrote)
- **Category**: dx
- **Planned at**: commit `06f15b6` plus the uncommitted plans 021 and 022, 2026-12-09

## Why this matters

A survey of the author's own Claude Code sessions on 2026-12-09 counted 1,679 typed prompts in
299 sessions. 35 of those sessions ran out of context and were compacted. 36% of prompts were
pasted output or very long. The author typed "status", "status and eta" or "is it stuck" 11
times and "try again" 20 times. One run stalled for a long time because a background build was
cut off by the tool's 10-minute time limit, and nothing reported it. One agent searched a folder
the author had not named and wrote a stray file there. Each of these costs tokens and the
author's time. After this plan, agents ask every question that matters in their first reply,
stay in the folders they were given, and report each stage with the time left. They also run
long commands in the background with a time limit, catch a stall within minutes, and never ask
for a paste.

## Current state

- `template/AGENTS.md` — the policy every consumer receives. Named sections sit between markers
  such as `<!-- skills:policy:long-runs:begin -->` (lines 59-71) and
  `<!-- skills:policy:task-size:begin -->` (lines 29-48). `update` copies them into each
  project's `AGENTS.md`. This repository's own `AGENTS.md` (with `CLAUDE.md` linked to it)
  receives them the same way; `docs/agents.md:86-115`, "How AGENTS.md is kept in sync",
  describes how.
- The long-runs section today says, among other lines:
  > Keep contexts small. A long context is re-read on every call, so every call costs more as it
  > grows. Past about 150k tokens, or half the context window, write the state into the plan
  > file and continue in a fresh session.
- `skills/drive/scripts/run-log.mjs` (354 lines) — the runner every check goes through:
  ```
  node run-log.mjs [--name <n>] [--tee] [--keep <k>] [--lines <n>] [--] <command> [args...]
  Success: PASS <name> <duration> <log path>
  Failure: FAIL <name> exit <code> <duration> <log path>, then the last <n> lines
  ```
  Logs go to `$TMPDIR/<repo>-runs/`, and `prune` keeps the newest 5 per name (`--keep`). It has
  no time limit, no way to ask about a run that is still going, and no stall detection.
  `test/run-log.test.mjs` is its test file and the pattern to follow.
- `skills/scope/references/estimates.md` — read before the first estimate. Its WINDOW section
  covers the usage window. It has no format for a stage report.
- `test/session-cost.test.mjs` — the token budget for what every session loads: `core: 5840`,
  and other profiles between 5840 and 6680. Policy text counts against it.
  `node scripts/session-cost.mjs` prints each profile's total; on 2026-12-09 core was 5690, so
  every profile had about 150 tokens of headroom.
- `test/agents-md.test.mjs:324` — "this repository's own AGENTS.md carries the template's policy
  sections unchanged". It fails while a marked section in `AGENTS.md` differs from
  `template/AGENTS.md`.
- `docs/runbook.md` — the author's runbook for small, mid-sized and large tasks.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Runner tests | `node --test test/run-log.test.mjs` | all pass |
| Policy and cost tests | `node --test test/agents-md.test.mjs test/session-cost.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS npm-test` line |

## Scope

**In scope** (the only files you should modify):
- `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`
- `skills/drive/SKILL.md` or a new `skills/drive/references/long-commands.md`, for the runner's new
  options
- `template/AGENTS.md` — the `task-size` and `long-runs` policy sections only
- `AGENTS.md` — only through the sync that `docs/agents.md` describes
- `skills/scope/references/estimates.md` — a new STAGE REPORTS block
- `docs/runbook.md`, `plans/README.md` (row 023)

**Out of scope** (do NOT touch, even though they look related):
- Hooks of any kind. The skill set never installs hooks into a consumer project.
- Raising any budget in `test/session-cost.test.mjs`. That would loosen the check that judges
  this change.
- `template/claude/settings.json` and other tool settings.
- A script that scans past transcripts for repeated asks (deferred: transcripts differ by tool).

## Git workflow

- Do not create or switch branches. Work on the current branch. If this work needs its own branch, print the `git switch -c` command and stop.
- Do not commit. When the plan is finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`. Take the message style from `git log`.
- Do not push or open a PR.

## Steps

### Step 1: Give the runner a time limit, a status query and a clean-up

In `skills/drive/scripts/run-log.mjs`:

1. `--timeout <seconds>` stops the command after that many seconds, kills its process group,
   and prints `TIMEOUT <name> after <duration> <log path>`, then the last lines, as a failure
   does. The exit code is 124. A timeout is always printed, never silent.
2. While a command runs, keep a status file beside its log, `<log>.status.json`, with `pid`,
   `startedAt` and `lastOutputAt`, and on exit `exitCode` and `endedAt`. Update `lastOutputAt`
   when output arrives, writing the file at most once every 5 seconds. The runner itself runs in
   the foreground of its own process; an agent puts it in the background with its tool's own
   feature, such as Claude Code's background commands. The status file is what makes that
   background run visible.
3. `run-log.mjs status [--name <n>] [--stall <seconds>]` reads the newest status file for the name
   (all names when `--name` is left out) and prints one line per run:
   - `RUNNING <name> <elapsed>, last output <ago> ago <log path>`
   - `STALLED <name> no output for <ago> <log path>`, when the last output is older than `--stall`
     (default 300 seconds), or when `process.kill(pid, 0)` throws `ESRCH` and the file has no
     exit code
   - the `PASS`, `FAIL` or `TIMEOUT` line, when the run has ended
4. Put the decision in a pure function, `runState(status, now, stallSeconds)`, so tests pass
   fixed times instead of waiting.
5. `run-log.mjs clean` deletes every ended run's log and status file in this repository's runs
   folder and prints how many it deleted. Runs that are still going stay.

**Verify**: `node --test test/run-log.test.mjs` → the step 1 tests in "Test plan" pass.

### Step 2: Document the runner's new use

Write the options into a new `skills/drive/references/long-commands.md`, and add one line to
`skills/drive/SKILL.md` that points to it. Say: a command that may outlast the tool's own time limit, or
two minutes, runs in the background through the runner with `--timeout`. Check it with `status`
at its estimated end and every few minutes after. Run `clean` when the task ends.

**Verify**: `node --test test/skill-links.test.mjs test/drive-description.test.mjs` → all pass.

### Step 3: Add the stage report format to `estimates.md`

Add a STAGE REPORTS block after WINDOW. At each stage boundary, the agent reports one line and
updates the plan's status row:

```text
Stage 3 of 7 done: <what is verified>. Window 42% used. Left: 4 stages, about 1 h 10 min (likely estimates × 0.30, measured). Next: <stage>.
```

The time left is the sum of the remaining stages' likely run times, scaled by the time factor that
`calibration advise` prints for the tool, model and plan running the stages, or marked "guess"
without one. For example, `node bin/cli.mjs calibration advise --tool "Claude Code" --model "Opus 5.5" --plan "Max 5x"`
printed `scale time estimates by 0.30 (7 samples, measured)` on 2026-12-09. A stall
or a timeout is reported the moment it is found, in one line: the command, its last output line,
and the next action.

**Verify**: `grep -n "STAGE REPORTS" skills/scope/references/estimates.md` → one match.

### Step 4: Add the rules to the policy, within the token budget

Add these rules to `template/AGENTS.md`. All of them together may add at most 140 tokens: run
`node scripts/session-cost.mjs` before and after, and keep every profile under its budget. Put
the detail in `estimates.md` and the drive reference, and keep each rule to one short sentence.
Put each one in the section named:

- **task-size**: The first reply to a task of more than a few steps restates the goal and its
  done check. It lists what it assumes and asks every question whose answer changes the work, at
  most four, in one round, each with a recommended default.
- **task-size**: Search only this session's folders and the paths the author named. Ask where
  anything else lives.
- **long-runs**: A command that may outlast the tool's time limit runs in the background through
  the runner with `--timeout`. A stall or a timeout is reported at once. Each stage ends with the
  stage line that `estimates.md` describes.
- **long-runs**: Never ask the author to paste output. Run the command, read the tool's terminal
  where it can, or ask for a file path and search the file.
- **long-runs**: When the author asks for the same commands or steps a second time, propose a
  command that does them.
- **long-runs**: When a request is unrelated to the session's work, propose a fresh session and
  give the one line that starts it.

Then make the same edits inside the same markers in this repository's `AGENTS.md`. The test at
`test/agents-md.test.mjs:324` fails until the two match. Do not run `update` for this: it also
pulls upstream skills.

**Verify**: `node --test test/agents-md.test.mjs test/session-cost.test.mjs` → all pass. If the
session-cost test fails, shorten the new rules or move their detail into `estimates.md` or the
drive reference. Never raise a budget.

### Step 5: Update the runbook

In `docs/runbook.md`, "How do I see progress without asking?" gains the stage line and the
`status` query. "What do I type first?" says the agent now asks its questions in one round by
itself.

**Verify**: `grep -n "STALLED\|stage" docs/runbook.md` → at least one match each.

## Test plan

In `test/run-log.test.mjs`, following its existing structure:

- `--timeout 1` on `node -e "setTimeout(() => {}, 60000)"` prints a `TIMEOUT` line and exits 124
  within a few seconds.
- `runState` with fixed times returns `RUNNING`, `STALLED` (old `lastOutputAt`), `STALLED`
  (missing `pid`, no exit code), and the ended states.
- `status` after a finished run prints its `PASS` line.
- `clean` deletes an ended run's log and status file, and keeps a running one's.

Each new test is run once with its change undone and must fail; record that it did, and delete a
test that passes either way. To undo a change without touching git state, copy the repository to
`$TMPDIR/plan-023-check/` without `node_modules` and `.git`, write the old runner there with
`git show HEAD:skills/drive/scripts/run-log.mjs > $TMPDIR/plan-023-check/skills/drive/scripts/run-log.mjs`,
run the new tests in the copy, and delete the copy. Tests use no `sleep` to wait for a state;
time comes from `runState` arguments.

## Done criteria

- [ ] `node --test test/run-log.test.mjs` passes, with the new tests listed in "Test plan"
- [ ] `node --test test/agents-md.test.mjs test/session-cost.test.mjs` passes with no budget changed: `git diff -- test/session-cost.test.mjs` is empty
- [ ] `grep -c "skills:policy" AGENTS.md` equals `grep -c "skills:policy" template/AGENTS.md`
- [ ] The gate prints one `PASS npm-test` line
- [ ] A fresh agent on the Standard tier has reviewed the runner change and the policy text, and its blocking findings are fixed
- [ ] `plans/README.md` row 023 updated

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 021 is not committed (the drift check's log prints nothing).
- The rules cannot fit the session-cost budget even with their detail moved into references.
  Report the token count of each new rule.
- Making `AGENTS.md` match the template would mean changing anything outside the policy markers.
- Killing the process group is not possible on the platform the tests run on.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Consumer projects receive the new rules on their next `update`. Their `AGENTS.md` grows by the
  same lines; the session-cost test covers every profile.
- A tool whose own time limit changes needs no change here: `--timeout` is set from the estimate,
  not from the tool.
- Deferred: a script that scans past transcripts for repeated asks and proposes commands.
