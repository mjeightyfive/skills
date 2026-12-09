# Plan 033: Let `/explore` apply its own skip rule, and keep variant output out of the patches

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/explore/SKILL.md docs/scope.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Mechanical — plan: none, the plan is already written · execute: gpt-6.1-terra Low (Codex) · Haiku 5.5 (Claude Code)
- **Estimate**: execute 1 / 1 / 3 % of the Max 5x window on Haiku 5.5 (guess: no rows for Haiku). Run time 15 to 30 min (guess).
- **Risk**: LOW — text in one skill file.
- **Depends on**: plans/027 (defines the tier words this plan uses: run after it)
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`/explore` builds up to eight variants of a change in throwaway clones, measures each, and keeps a
log so a later run does not test the same idea again. Its skip rule needs to know which files a
variant touched, but the log has no column for them, and the patches that hold them are deleted
when the task ends. So a later run either repeats a variant or skips one whose files have changed.
Two more gaps sit in the variant steps: nothing says where a variant saves its screenshots, so a
screenshot saved inside the clone becomes part of the patch applied to the author's tree; and the
variant tiers use "smallest tier" and "mid-tier", which `SKILL.md:17` defines only as "whatever
models this tool offers at those levels", instead of the Mechanical, Standard and Deep tiers that
the effort table names.

This compounds on every `/explore` run: each one launches up to six subagents at once, and each
repeated variant costs a full build and test.

## Current state

- `skills/explore/SKILL.md:23-25`:

  ```
  - Read plans/experiments.md in the project. If it is missing, create it with
    the header row below and include it in the diff. Skip a hypothesis the log already records, unless a file that
    variant touched has changed since the commit it ran against.
  ```

- `SKILL.md:74-77`, the log row:

  ```
  The log has one row per variant, updated as results arrive:
  # | date | hypothesis | success test | result | kept, dropped or
  inconclusive | cost, % of window | commit it ran against
  - # is <task>/<n>, matching the patch. The commit is HEAD's short SHA.
  ```

- `SKILL.md:101-103`: "Delete the task's temp folder once the pick is applied or I turn every
  option down. Report the cleanup. Keep the experiment log." The patches live in that folder.
- `SKILL.md:64-69`, the patch:

  ```
  - Ends by running its success test in its clone and saving everything it
    changed, new files included, as <n>.patch in the task's temp folder. Inside
    the clone, git diff HEAD --binary, followed by
    git diff --no-index --binary /dev/null <file> for each file that
    git ls-files --others --exclude-standard lists. No commits and no
    staging, in the clone either.
  ```

  `git diff --no-index` exits 1 when it finds a difference, which here is every time.
- `SKILL.md:59-61`: "Up to 6 at once, while their combined high estimates fit inside the cap.
  Smallest tier for config or search variants, mid-tier for anything that writes UI or logic;
  never higher."
- `SKILL.md:91-93`: "Visual variants carry screenshots at 375, 768 and 1280 px, light and dark
  where the site has both. Give the temporary screenshot paths under "Needs you"". No step says
  where a variant writes them.
- `plans/explore-mode.md:170-171`, a finished plan nobody reads at run time, holds the only
  archive rule: "The log grows without limit. Once it passes about 200 rows, archive dropped rows
  older than six months to `plans/experiments-archive.md`."
- The effort table in `skills/scope/references/estimates.md` names the tiers Deep, Standard and
  Mechanical (see plan 027).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |
| Session cost | `node scripts/session-cost.mjs` | every profile within its budget |

## Scope

**In scope**: `skills/explore/SKILL.md`.

**Out of scope**: `plans/explore-mode.md` (history) and `plans/experiments.md` in any project:
existing rows keep their columns; only new rows get the new one.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with `skills/explore/SKILL.md` in `git add`.

## Steps

### Step 1: Log the files each variant touched

1. In `SKILL.md:75-76`, add a column after `commit it ran against`: `files touched`.
2. After line 77, add: "- Files touched are the paths in `git diff HEAD --name-only` plus the
   untracked files, inside the clone, written when the patch is saved. A row from before this
   column counts as touching every file, so it never skips."

**Verify**: `grep -ci "files touched" skills/explore/SKILL.md` → `2`.

### Step 2: Keep screenshots out of the clone, and say what exit 1 means

1. After the sentence that ends "No commits and no staging, in the clone either." (line 69), add:
   "`git diff --no-index` exits 1 when it finds a difference, which is success here. Screenshots
   go to the task's temp folder as `<n>-<width>-<theme>.png`, never inside the clone, so they
   stay out of the patch."
2. In the "Before any work" list, after the skip rule, add: "- Every visual variant takes its
   screenshots at 375, 768 and 1280 px, light and dark where the site has both."

**Verify**: `grep -c "never inside the clone" skills/explore/SKILL.md` → `1`.

### Step 3: Use the effort table's tier names

1. In `SKILL.md:17-18`, replace "Tiers are smallest, mid-tier and strongest: whatever models this
   tool offers at those levels." with "Tiers are Mechanical, Standard and Deep, as the effort table
   in `.agents/skills/scope/references/estimates.md` names them."
2. In `SKILL.md:60-61`, replace "Smallest tier for config or search variants, mid-tier for
   anything that writes UI or logic; never higher." with "The Mechanical tier for config or search
   variants, the Standard tier for anything that writes UI or logic; never Deep. The effort table
   in `.agents/skills/scope/references/estimates.md` names the models."

**Verify**: `grep -ci "mid-tier\|smallest\|strongest" skills/explore/SKILL.md` → `0`. Before this
step it prints `3`.

### Step 4: Move the archive rule into the skill

After "Keep the experiment log." (line 103), add: "Once it passes about 200 rows, move dropped rows
older than six months to `plans/experiments-archive.md`."

**Verify**: `grep -c "experiments-archive.md" skills/explore/SKILL.md` → `1`.

### Step 5: Gate and text review

Run the gate and `node scripts/session-cost.mjs`. Give a fresh agent on the Mechanical tier the
diff and these criteria: the skip rule can now be applied from the log alone; no screenshot can
enter a patch; every command in the diff runs.

**Verify**: `PASS npm-test`; no profile over budget; the review lists nothing blocking.

## Test plan

No new test: the change is text. `test/skill-links.test.mjs` checks the new path reference.

## Done criteria

- [ ] Steps 1 to 4 checks print the expected counts
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift).
- Plan 027 is not done yet: the tier names in step 3 would point at a table that still disagrees.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- A later change to the log's columns updates the skip rule in the same edit.
