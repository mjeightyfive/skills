# Plan 008: Match review cost to risk

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- template/AGENTS.md AGENTS.md test/session-cost.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 1 / 2 / 4 on Max 5x (guess), 15 to 40 min
- **Risk**: LOW
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The Verifying section sends every change that alters behaviour or a check to a fresh agent.
A text-only change, such as docs, policy prose or a plan, gets the same strong and costly
review as a logic change. A review of text costs about 50,000 tokens more than it needs to. A
cheaper agent can do it, if it must run every command example in the diff, because wrong
command examples are the factual errors a text review exists to catch.

## Current state

- `template/AGENTS.md`, Verifying — the bullet that starts "A change that alters behaviour, alters a check, or matches a `REVIEW.md` trigger is checked by a fresh agent". It says a mechanical change skips the fresh agent only when a check that could fail covers it.
- `AGENTS.md` — this repository's copy, synced from the template.
- `test/session-cost.test.mjs` — holds the budgets. The bullet change adds a few words, so a budget may need a rise.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Policy sync | the snippet in plan 004, "Commands you will need" | no output |
| Measure | `node scripts/session-cost.mjs` | every profile within its budget |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `template/AGENTS.md`, `AGENTS.md` (by sync only), `test/session-cost.test.mjs` (budgets only), `docs/agents.md` if it describes the review rule.

**Out of scope**: every skill file, and any change to what counts as a "mechanical" change.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Rewrite the bullet

In the Verifying bullet, say three things in plain sentences:

- A strong fresh agent reviews code logic, security and changes to checks.
- A change that is only text, such as docs, policy prose or plans, gets a fresh Haiku 5.5 agent. It must run every command example in the diff and report each result.
- No agent is needed where a check that could fail already covers the change, and the report names that check.

**Verify**: `grep -n "Haiku 5.5" template/AGENTS.md` finds the new sentence, once.

### Step 2: Sync and measure

Run the policy sync. Run `node scripts/session-cost.mjs`. If a profile exceeds its budget, raise that budget by the growth rounded up to the next 10, and name it under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

### Step 3: Check the rule on a real diff

Pick a recent text-only diff from `git log -p -3 -- docs`. Describe, in the report, which agent the new bullet picks for it and which command examples it would have to run.

**Verify**: the report names one command example and what running it would show. If the diff has none, the report says so.

## Test plan

No new test. The rule is prose, and `test/session-cost.test.mjs` covers the size. A fresh agent is not needed for this plan: it is a text change, and the sync and gate cover the mechanics. State that in the report.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `AGENTS.md` and `template/AGENTS.md` hold the same new bullet
- [ ] `grep -c "run every command example" template/AGENTS.md` prints 1
- [ ] `plans/README.md` status row updated

## STOP conditions

- The Verifying bullet no longer matches the excerpt in "Current state".
- A step's verification still fails after three rounds of fixes.
- The sync reports a conflict inside a policy marker.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Text in `template/AGENTS.md` outside the policy markers is copied once. If the bullet sits in a marked section, existing projects get it on `update`. Check which, and say so.
- A review that keeps finding nothing on text changes is a reason to drop the Haiku step, not to widen it.
