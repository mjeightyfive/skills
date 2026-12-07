# Plan 014: Trim `/drive` to what the built-in run skill lacks

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- skills/drive`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 3 / 5 / 9 on Max 5x (guess), 45 min to 1 h 45 min
- **Risk**: MED, because the generated project skill depends on this text
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The `/drive` skill repeats advice that Claude Code's built-in `run` skill already gives: how to
launch an app, wait until it is ready, tear it down and keep evidence. About 530 tokens say
this again. Six more rules repeat the Verifying section of `AGENTS.md`. Cutting both saves about
900 tokens each time `/drive` runs. A short pointer is enough, as long as the project skill that
`/drive` generates is still found by `run`.

## Current state

- `skills/drive/SKILL.md` — the skill. Its steps cover the toolset proposal, the doctor, the feature map, the proof that a journey can fail, and `run-log.mjs`. All of these are unique to `/drive` and stay.
- `skills/drive/UPSTREAM.md` — lists local changes. Each change here must be added to it.
- `skills/drive/scripts/run-log.mjs` — the runner. Stays as it is.
- The built-in `run` skill first looks for a project skill that "launches/drives this app", matched by its description in `.claude/skills`. `.agents/skills` reaches that folder through a symlink.
- Parts to cut:
  - about 530 tokens of generic launch, readiness, teardown and evidence advice;
  - six rules that repeat the Verifying section of `AGENTS.md`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Measure a skill body | `wc -c skills/drive/SKILL.md` | smaller by about 2,700 characters |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `skills/drive/SKILL.md`, `skills/drive/UPSTREAM.md`, `skills/drive/references/` if the generic advice lives there, and `docs/` pages that quote the removed text.

**Out of scope**: `skills/drive/scripts/`, every other skill, and `AGENTS.md`.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Mark each passage

Read `skills/drive/SKILL.md` and its references in full. Label every passage as one of: unique to `/drive`, generic launch practice, or a repeat of a Verifying rule. Write the labels in your notes with the line ranges.

**Verify**: the generic passages total about 530 tokens, at 3 characters per token, within 30 %. If they are far fewer, STOP and report.

### Step 2: Replace the generic advice

Replace the generic launch, drive, cleanup and evidence advice with one sentence: the generated skill states this app's specifics, and generic launch practice comes from the agent's run skill. Keep anything that is specific to how `/drive` records results.

**Verify**: `grep -n "readiness\|teardown" skills/drive/SKILL.md` shows no generic advice left.

### Step 3: Replace the repeats

Replace each of the six Verifying repeats with a pointer to the Verifying section. Keep a rule if it adds a detail Verifying lacks, and say in the report which ones.

**Verify**: each removed rule has a matching sentence in `template/AGENTS.md`. Show the match for each in the report.

### Step 4: Make the generated skill findable

In the part of `/drive` that generates the project's `verify-<app>` skill, require its description to say that it launches and drives this app, so the built-in `run` skill finds it.

**Verify**: generate a `verify-<app>` skill for a scratch project, and read its description. It must name the app and the words "launch" and "drive".

### Step 5: Record the changes

Add one line per change to the local-changes list in `skills/drive/UPSTREAM.md`.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

### Step 6: Check that `run` finds it

In a scratch project with a generated `verify-<app>` skill, ask a fresh session to run the app. Check that it uses the project skill and does not improvise a launch.

**Verify**: the session names the project skill. If it does not, STOP.

## Test plan

- The existing tests cover the skill's frontmatter and the generic-name rule.
- Add a test that reads the template for the generated description and fails when it lacks "launches and drives". See it fail on the old text. Put it with the other skill tests.
- A fresh agent reviews the diff, because skill text that other agents follow changes.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `wc -c skills/drive/SKILL.md` is smaller by about 2,700 characters
- [ ] The new description test exists and was seen failing on the old text
- [ ] `skills/drive/UPSTREAM.md` lists each change
- [ ] `plans/README.md` status row updated

## STOP conditions

- The generic passages are far smaller than 530 tokens.
- A removed rule has no matching sentence in `AGENTS.md` and holds a fact that no other file states.
- The built-in `run` skill does not find the generated skill in step 6.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched and the size before and after.
- **Found** — any repeat that turned out to add a detail.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- The built-in `run` skill may change its matching. Re-run step 6 after a major update.
- Plan 015 does not touch `/drive`, so the two plans do not collide.
