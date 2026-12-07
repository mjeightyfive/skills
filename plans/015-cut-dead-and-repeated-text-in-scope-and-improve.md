# Plan 015: Cut dead and repeated text from `/scope` and `/improve`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- skills/scope skills/improve bin/calibration.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: L
- **Tier and model**: Deep — Opus 5.5 High · Cursor: Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High · Codex: gpt-6.2-astra High
- **Estimate**: 4 / 8 / 14 on Max 5x (guess), 1 h to 2 h 30 min
- **Risk**: MED, because the text is the skills' procedure
- **Depends on**: plans/007-load-estimate-rules-only-in-scope.md (it moves rules into the same reference file this plan shortens)
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The `/scope` and `/improve` skills hold about 6,000 tokens of text that no run needs. Some
describes flows that are switched off. Some documents scripts, which `--help` can print on
demand. Some repeats `AGENTS.md`, and some is generic harness advice. This is dead and repeated
text, not a rewrite of the skills' working steps, so it does not conflict with the earlier
decision to leave the skill bodies alone.

## Current state

Sizes are tokens at 3 characters per token, from reading both skills in full.

- `skills/improve/references/closing-the-loop.md` — describes two flows that are disabled. About 1,900 tokens.
- `skills/scope/references/estimates.md` — documents the calibration scripts. About 2,500 tokens. This belongs in `bin/calibration.mjs --help`.
- About 1,100 tokens in the two skills repeat `AGENTS.md`: the reserve, the plan lookup, the decision format, the Reporting back headings, the 150k rule and the three fix rounds.
- About 700 tokens are generic harness instructions.
- `skills/improve/UPSTREAM.md` — must list each change made to `/improve`.
- Plan 007 moves the estimate rules into `estimates.md`. Read plan 007's result before step 2.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Size of a file | `wc -c <file>` | smaller after each step |
| Script help | `node bin/calibration.mjs --help` | prints the documented options |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `skills/scope/SKILL.md`, `skills/scope/references/`, `skills/improve/SKILL.md`, `skills/improve/references/closing-the-loop.md`, `skills/improve/UPSTREAM.md`, `bin/calibration.mjs` (help text only), `docs/scope.md`, `docs/improve.md`.

**Out of scope**: `skills/improve/references/plan-template.md` (plan 007 changes it), `skills/drive/`, and the working steps of both skills.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Prove each flow is dead

For each flow in `closing-the-loop.md`, find what disables it: a flag, a line in `SKILL.md`, or no caller. Run `grep -rn "closing-the-loop" skills docs bin test`.

**Verify**: for each flow you can name the disabling line, and no live file loads the reference. If a live caller exists, STOP.

### Step 2: Delete the dead flows

Delete the text of the disabled flows. Remove the file if nothing is left, and remove every link to it.

**Verify**: `grep -rn "closing-the-loop" skills docs bin test` returns no matches, and `wc -c` shows about 5,700 characters removed.

### Step 3: Move the script docs to `--help`

Read plan 007's result first. Then move the documentation of each calibration script in `estimates.md` into the help output of `bin/calibration.mjs`. Leave one line in `estimates.md`: run `node bin/calibration.mjs --help` for the options.

**Verify**: `node bin/calibration.mjs --help` prints every option that `estimates.md` documented. Compare the two by reading, and list the options in the report.

### Step 4: Replace the repeats and cut the generic text

- Replace each passage that repeats `AGENTS.md` with a pointer to the section, for example "see Long runs in `AGENTS.md`". Keep a rule only if it adds a detail the policy lacks.
- Cut the generic harness text that tells the agent what its tools already say.

**Verify**: each removed rule has a matching sentence in `AGENTS.md` or `template/AGENTS.md`. Show the matches in the report.

### Step 5: Record and measure

Add one line per change to `skills/improve/UPSTREAM.md`. Run `wc -c` on every touched skill file and total the saving.

**Verify**: the saving is about 6,000 tokens, which is about 18,000 characters, within 30 %. If it is far smaller, say why in the report.

### Step 6: Run both skills once

In a scratch project, run `/scope` on a small task and `/improve` on a tiny directory. Check each reaches its normal end without reading a file that no longer exists.

**Verify**: neither run reports a missing file. Delete the scratch project.

## Test plan

- Existing tests cover the skill frontmatter and the generic-name rule.
- Add a test that fails when a skill links to a reference file that does not exist. See it fail on a broken link. Skip it if one already exists, and say so.
- A fresh agent reviews the diff, because the text is a procedure that other agents follow. Its criteria: no working step was removed, and every removed rule has a home.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] `grep -rn "closing-the-loop" skills docs bin test` returns no matches
- [x] `node bin/calibration.mjs --help` lists every option the old `estimates.md` documented. `bin/calibration.mjs` only re-exports the scope script and prints nothing, so this was checked with `node bin/cli.mjs calibration --help`, which runs the same help.
- [x] `skills/improve/UPSTREAM.md` lists each `/improve` change
- [x] `plans/README.md` status row updated

## STOP conditions

- A flow marked dead has a live caller.
- Plan 007 is not done.
- A removed rule has no matching sentence in `AGENTS.md` and holds a fact that no other file states.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched, with sizes before and after.
- **Found** — each rule kept despite being a repeat, and why.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Help text is now the place to document a script option. A reviewer should reject a new option without it.
- The saving counts only when a skill is used, not on every request.
