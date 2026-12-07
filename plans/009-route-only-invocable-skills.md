# Plan 009: Route only skills the model can invoke

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- skills.json bin/cli.mjs AGENTS.md test`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 1 / 2 / 4 on Max 5x (guess), 20 to 50 min
- **Risk**: LOW
- **Depends on**: plans/006-count-what-loads-in-session-cost.md (reads the new measure)
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The routing block in every project's `AGENTS.md` is generated from the `routing` entries in
`skills.json`. Some entries say when to use a skill that the model can never invoke on its own,
because its frontmatter sets `disable-model-invocation: true`. The author calls those skills by
name, so a routing line for them costs tokens on every request and changes nothing. Cutting
them saves about 330 tokens per request.

## Current state

- `skills.json`, key `routing` — the source of the routing block. Entries name skills and say who owns what.
- `bin/cli.mjs`, `routingBlock(profile)` — renders the block into `AGENTS.md`.
- `AGENTS.md`, section "Installed skills" — the generated result. Do not hand-edit it.
- Five of the six own skills set `disable-model-invocation: true`. The sixth is the prose-style skill, which fires on its own.
- Some entries hold a fact that a model-invocable skill needs, such as which of two motion skills owns a given kind of work. Keep those.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Update the block | `node bin/cli.mjs update` in this repository | `AGENTS.md` routing block regenerated |
| Measure | `node scripts/session-cost.mjs` | every profile within its budget |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

Check the exact `update` usage with `node bin/cli.mjs --help` first.

## Scope

**In scope**: `skills.json` (the `routing` entries), `bin/cli.mjs` (only if a check needs it), `AGENTS.md` (by regeneration only), a new test file `test/routing.test.mjs`, `test/session-cost.test.mjs` (budgets).

**Out of scope**: skill bodies, and the policy sections of `AGENTS.md`.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: List the entries and their skills

For each `routing` entry in `skills.json`, list the skills it names and whether each is model-invocable. Own skills: read the frontmatter. Upstream skills: read `data/skill-descriptions.json` from plan 006.

**Verify**: your list shows, for every entry, at least one flag value. If a skill has no value in either place, STOP.

### Step 2: Cut the entries that name only non-invocable skills

Delete each entry whose skills are all non-invocable. For an entry that mixes both kinds, keep it only if the text states a fact the invocable skill needs, and cut the words about the other skill.

**Verify**: `node bin/cli.mjs update`, then `git diff -- AGENTS.md` shows only removed routing lines.

### Step 3: Add the check that stops it returning

Create `test/routing.test.mjs`. It reads `skills.json` and fails when a `routing` entry names only skills the model cannot invoke. The error names the entry and says to remove it. See it fail on the old `skills.json`.

**Verify**: `node --test test/routing.test.mjs` passes, and fails when the cut entries are put back.

### Step 4: Lower the budgets

Run `node scripts/session-cost.mjs`. Lower each budget in `test/session-cost.test.mjs` to the new value rounded up to the next 10. Name it under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

## Test plan

`test/routing.test.mjs`, as in step 3, plus the lowered budgets. A fresh agent reviews the diff, because it adds a check and changes which text projects receive.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] `node --test test/routing.test.mjs` passes and was seen failing on the old file
- [x] `node scripts/session-cost.mjs` shows each profile about 330 tokens lower
- [x] `plans/README.md` status row updated

## STOP conditions

- `AGENTS.md` shows routing lines that `skills.json` does not produce (a hand edit).
- A step's verification still fails after three rounds of fixes.
- A routing entry holds a fact that no skill states elsewhere, and cutting it would lose it.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — entries cut and entries kept, each with the reason.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Plan 011 edits the prose-style routing entry after this plan.
- When a skill later drops `disable-model-invocation`, its routing line may be needed again. The new test will not catch that direction.
