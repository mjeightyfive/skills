# Plan 006: Count what actually loads in the session cost measure

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- scripts/session-cost.mjs test/session-cost.test.mjs bin/cli.mjs data docs README.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Status**: DONE on 2026-12-07. The gate passes, and a fresh review found no blocking problems. Its points were fixed: the 1,536-character cap now has a test, `descriptions` stops with a clear message when offline or when a source is missing, and two terms in the README are explained.
- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 3 / 6 / 10 on Max 5x (guess), 30 min to 1 h 30 min
- **Risk**: MED, because it re-bases a check that other plans use
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

`scripts/session-cost.mjs` is the number every other token plan is judged by, and today it is
wrong in three ways. It assumes 4 characters per token, but Claude Code's own report shows 3.0.
It counts descriptions of skills that the model never sees. It counts only the marked sections
of `AGENTS.md`, not the whole file a project receives. Until the measure is right, no later plan
can show what it saved.

## Current state

- `scripts/session-cost.mjs` — computes the tokens a profile adds to every request.
- `test/session-cost.test.mjs` — holds one budget per profile (core, web, motion, cli, mobile, swift).
- `template/AGENTS.md` — the file a project receives. Marked sections are synced; unmarked ones are seeded once.
- `bin/cli.mjs` — exports `routingBlock(profile)` and `resolveProfile(profile)`, and its `audit` command already reads the upstream skill repositories.
- Measured facts, each from Claude Code's own report:
  - The three instruction files (global instructions, this repository's `AGENTS.md`, the memory index) came to 8,719 tokens for 26,345 characters. That is 3.0 characters per token.
  - A skill that sets `disable-model-invocation: true` has no description in context. Five of the six own skills set it, which is about 525 tokens that never load.
  - The skill listing has a budget of 1 % of the context window, and each entry is capped at 1,536 characters.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| One test file | `node --test test/session-cost.test.mjs` | all pass |
| Measure | `node scripts/session-cost.mjs` | every profile within its budget |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `scripts/session-cost.mjs`, `test/session-cost.test.mjs`, `bin/cli.mjs` (a new `descriptions` command only), `data/skill-descriptions.json` (new), the docs that describe the measure (found in step 6).

**Out of scope**: every skill body, `skills.json`, and `template/AGENTS.md`. This plan changes how tokens are counted, not what is loaded.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Read how `audit` reads upstream skills

Read `audit` in `bin/cli.mjs`. Note how it fetches an upstream skill and which reference format `skills.json` uses.

**Verify**: you can state in one line where the upstream description text comes from. If you cannot, STOP.

### Step 2: Change the token constant

In `scripts/session-cost.mjs`, use 3 characters per token. Put one comment line next to the constant that names its source: Claude Code's context report, 26,345 characters for 8,719 tokens.

**Verify**: `node scripts/session-cost.mjs` prints higher numbers than before for every profile.

### Step 3: Count the whole `AGENTS.md`

Count all of `template/AGENTS.md` as a project receives it, unmarked sections included, plus `routingBlock(profile)`. Today only the marked sections count.

**Verify**: a test that adds text inside the unmarked Non-negotiable section raises the figure.

### Step 4: Count descriptions the model can see

- For every skill in `resolveProfile(profile)` and in the manifest's `global` list, skip it when its frontmatter sets `disable-model-invocation: true`.
- Otherwise count `name` and `description`, plus `when_to_use` when present. Cap each entry at 1,536 characters.
- Upstream skills have no `SKILL.md` here. Add `data/skill-descriptions.json`, a snapshot that maps each upstream reference to its description length in characters and whether the model may invoke it. Fill it through a new `descriptions` command in `bin/cli.mjs`, which reads the same public data `audit` reads.
- When a profile skill is missing from the snapshot, `sessionCost` throws an error that names the skill and the refresh command.

**Verify**: `node bin/cli.mjs descriptions` writes the snapshot, and `node scripts/session-cost.mjs` runs without the missing-skill error.

### Step 5: Re-base the budgets and add tests

In `test/session-cost.test.mjs`, set each budget to the new measured value rounded up to the next 10. This re-bases the check on a new measure and does not loosen it. Name it under Changed with that reason. Add three tests, each seen failing before the change:

- A profile whose own skill sets `disable-model-invocation` gets no description tokens for it.
- A profile skill missing from the snapshot throws an error that names the refresh command.
- Text in the unmarked Non-negotiable section counts.

**Verify**: `node --test test/session-cost.test.mjs` passes. With the change undone, the three new tests fail.

### Step 6: Update the docs

Run `grep -rn "session-cost\|session cost" docs README.md plans`. Update every figure and every sentence that describes the old measure.

**Verify**: `node .agents/skills/plain-english/scripts/skim.mjs --flags README.md docs/agents.md` exits 0, if that script exists. Then run the gate.

## Test plan

The three tests in step 5, modelled on the existing tests in `test/session-cost.test.mjs`. Each is run once with the change undone and must fail. A fresh agent reviews the diff, because this plan changes a check.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `node scripts/session-cost.mjs` shows every profile within its new budget
- [ ] The three new tests exist, and each was seen failing with the change undone
- [ ] `git diff --stat` lists only in-scope paths
- [ ] `plans/README.md` row for 006 reads `DONE`

## STOP conditions

- The code in "Current state" does not match what you read (drift).
- A step's verification still fails after three rounds of fixes.
- `audit` cannot read upstream descriptions without a credential or a download of code.
- The fix appears to need a change to a skill body or to `skills.json`.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched, with the budget change named and its reason.
- **Found** — the new measured numbers per profile, old against new.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Every later token plan (007, 009, 011, 015) reads its saving from this measure.
- When a new upstream skill joins a profile, run `descriptions` again, or the measure throws on purpose.
- Review point: the budgets move up. That is the new measure, not growth.
