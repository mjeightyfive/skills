# Plan: add an explore mode to orchestrate, with an experiment log

## Status

- **Priority**: P2
- **Effort**: M
- **Estimate**: 8 / 15 / 25 % of the usage window at Deep tier (guess, no matching calibration rows)
- **Tier**: Deep, high effort for steps 1–3; Mechanical, low effort for step 4
- **Depends on**: none (decided 2026-12-02)
- **Planned at**: commit `f7c6f75`, 2026-12-02
- **State**: done. The first cold read found 24 behaviour-changing gaps and the second found 8; both rounds were fixed, which is inside the two-round STOP limit. No third read

## Why this matters

Exploration is cheap now. When a task means choosing between approaches, trying all of the
plausible ones and measuring them beats picking two on paper and hoping. Two things stand in
the way here:

1. `orchestrate` is built to minimise spend. Its first priority after correctness is "the
   lowest total usage" (`skills/orchestrate/SKILL.md:8`). It runs chunks in parallel only
   "at most 3 at once" and only when their combined high estimate is under half the usable
   budget (around line 138).
2. `/improve next` lists 4–6 ideas with trade-offs (`skills/improve/SKILL.md:119`), but
   `improve` is read-only, so nothing ever tries them.

Nothing records what was tried. A later session re-runs an idea that already failed, because
the failure only lived in a chat.

## Decision: how parallel variants are isolated

Decided: local clones outside the repository, 2026-12-02. Once the author picks, the agent
applies the winning patch to the working tree with `git apply` (never `--index`), so history
and the index stay untouched.

Refined after the cold read, 2026-12-02: clones start from HEAD without the author's
uncommitted changes. A patch that carried them would not apply to the working tree it came
from. When a question needs uncommitted work, the agent asks the author to commit first.
Nothing is committed or staged, in the clones either.

Variants that run at the same time need their own copy of the code. The policy forbids the
usual way to get one: `template/AGENTS.md:21` says "Never create or switch branches", and
rule 2 forbids commands that change repository state.

- **Local clones outside the repository (recommended).** Each variant gets
  `git clone --local <repo> ~/.ai/explore/<task>/<n>/`, plus the uncommitted diff applied
  with `git diff HEAD | git -C <clone> apply`.
  - Pro: the author's repository keeps its refs, branches and worktree list untouched, so
    the rules hold as written.
  - Con: each clone needs its own dependency install. The winner comes back as a patch the
    author applies.
- **Detached worktrees.** `git worktree add --detach ~/.ai/explore/<task>/<n>`.
  - Pro: the fastest option, and tools understand worktrees.
  - Con: it writes to the repository's `.git/worktrees`, so it needs a written exception
    to rule 2, plus cleanup the author runs.
- **One variant at a time in the working tree.**
  - Pro: no new machinery, and no rule changes.
  - Con: no parallelism. Each variant has to be undone by hand, because `restore` and
    `stash` are off limits, so most of the gain is lost.

Steps 1–3 are written for the recommended option. With another option, change step 2's
isolation bullet and nothing else.

## Proposed design

A new `EXPLORE` section in `skills/orchestrate/SKILL.md`. It applies when the task is
choosing between approaches, or when the author writes `/orchestrate explore <question>`.

1. **Read the log first.** Open `plans/experiments.md` (or `~/.ai/experiments/<repo>.md`
   outside a git repository). Do not re-run an idea it already records unless something it
   depended on has changed.
2. **Write the hypotheses before any work.** List up to 8. Each one gets three things:
   - a hypothesis
   - a success test that is a command or a measurement, never an opinion
   - an estimate, as % of the window
3. **Budget.** The author names an exploration cap as % of the window. Without one, use a
   third of the usable budget and say so in the first reply. Exploring may take up the whole
   cap, which is the one place where the "lowest total usage" priority gives way.
4. **Fan out.**
   - Run each variant at Mechanical or Standard tier, in its own isolated copy.
   - In explore mode, the "at most 3 at once" limit rises to 6.
   - The combined high estimate must still fit inside the cap.
5. **Record every result in the log**, including failures and inconclusive ones. Use this
   row format:

   | # | Date | Hypothesis | Success test | Result | Verdict | Cost, % of window | Commit |
   |---|---|---|---|---|---|---|---|

   Verdict is one of: kept, dropped, inconclusive.
6. **Stop early.** Stop when the remaining variants could not change the pick, even if they
   all succeeded. Say which were skipped and why.
7. **Settle by running.** Re-run the success test of each surviving variant in its own copy
   and compare the results. Never rank variants by another model's opinion.
8. **Hand over the pick under Needs you.** Ask one question, with the surviving variants as
   the options: recommended first, each with its measured result as the pro and its cost or
   risk as the con. Visual variants follow the Verifying section: screenshots per width and
   theme.

## Scope

- In: `skills/orchestrate/SKILL.md`, the README's "Which to reach for" and "Using
  orchestrate", and `docs/agents.md` if the policy needs an exception (worktree option only).
- Out: `skills/improve/` (it stays read-only), `bin/`, `skills.json`, and every consumer
  repository.

## Steps

### Step 1: record the decision

Copy the chosen option into this file's "Open decision" section as "Decided: …", with the
date. If the choice is detached worktrees, also add the exception to `template/AGENTS.md`
rule 2 and say in the report that Non-negotiable is seed-only, so consumers will not receive
the exception without editing their own file.

Verify: `grep -n "^Decided:" plans/explore-mode.md` returns one line.

### Step 2: write the EXPLORE section

Add the section to `skills/orchestrate/SKILL.md`, between DECIDE THE SHAPE and ROUTE EACH
CHUNK, in the file's existing style: capitalised heading, short hyphenated bullets, wrapped
at about 76 characters. Cover design points 1–8. Add "or explores alternatives" to the
`description:` front matter, keeping `disable-model-invocation: true`.

Verify: `grep -c "^EXPLORE$" skills/orchestrate/SKILL.md` prints 1, and
`grep -n "at most 3 at" skills/orchestrate/SKILL.md` still matches (explore mode raises the
limit; it does not remove it).

### Step 3: read it cold

Have a fresh agent at Standard tier read only the new section and answer two questions:
- What would it do for "should the product grid use masonry, a fixed grid or justified
  rows?"
- Where would it write results?

Fix every place the agent had to guess.

Verify: the agent's answer names the log path, the cap, and the Needs you format, with no
guesses.

### Step 4: update the guide

In `README.md`:
- Under "Which to reach for", add a row and a note for choosing between approaches.
- Under "Using orchestrate", add one sentence on explore mode and the log.

Verify: `grep -n "explore" README.md` shows both.

## Done criteria

- [ ] `npm test` exits 0
- [ ] `git diff --stat` shows only the files under Scope, plus this plan
- [ ] Step 3's cold read reports no guesses

## STOP conditions

- The decision is still open: do nothing past this file.
- `orchestrate`'s budget or parallel rules have changed since `f7c6f75` in a way that
  contradicts design points 3–4.
- The cold read needs more than two rounds of fixes. Report what keeps being misread.

## Report back

Needs you, Changed, Found and Not verified, as the repository's `AGENTS.md` Reporting back
section sets. Append a calibration row for each step in the format orchestrate's
CALIBRATION ROWS sets, with this plan's estimate as `est_pct`.

## Maintenance notes

- If `orchestrate`'s parallel limit or reserve changes, check that explore mode's cap still
  sits inside the usable budget.
- The log grows without limit. Once it passes about 200 rows, archive dropped rows older than
  six months to `plans/experiments-archive.md`.
