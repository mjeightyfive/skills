# Plan 011: One prose skill instead of two

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- skills/plain-english skills.json AGENTS.md test`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 2 / 3 / 6 on Max 5x (guess), 30 min to 1 h 15 min
- **Risk**: MED, because it changes a skill that fires on its own
- **Depends on**: plans/006-count-what-loads-in-session-cost.md (reads the measure), plans/009-route-only-invocable-skills.md (both edit the prose-style routing entry)
- **Category**: tech-debt
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

Two skills set how prose is written. The `plain-english` skill is this repository's own and
layers on an upstream `writing-guidelines` skill. Both descriptions load on every request, and
a writer must read two rule sets and edit both. The upstream body is about 300 tokens. Copying
it into `plain-english`, with credit, leaves one skill and one rule set, and saves about 100
tokens per request.

## Current state

- `skills/plain-english/SKILL.md` — the own skill. Its text says it layers on `writing-guidelines`.
- The upstream `writing-guidelines` skill — installed through `skills.json`, with a body of about 300 tokens, which holds the base rules and the review format.
- `skills.json` — lists the upstream skill in the profiles, and has an `exclude` list that records each skill left out on purpose, with a reason.
- `skills.json`, key `routing` — has a "prose style" entry that names both skills.
- `AGENTS.md`, Writing section — refers to `plain-english`, which layers on `writing-guidelines`.
- A skill with an `UPSTREAM.md` must record its local changes. `skills/plain-english/` may not have one yet.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install after a manifest change | `node bin/cli.mjs init` and `node bin/cli.mjs update` | no error, `AGENTS.md` updated |
| Measure | `node scripts/session-cost.mjs` | every profile within its budget |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

Check each command's usage with `node bin/cli.mjs --help` first.

## Scope

**In scope**: `skills/plain-english/SKILL.md`, `skills/plain-english/UPSTREAM.md` (new), `skills.json`, `AGENTS.md` and `template/AGENTS.md` (the Writing wording, by sync), `docs/writing.md` if it names the upstream skill, `test/session-cost.test.mjs` (budgets).

**Out of scope**: other skills, and any change to the rules' meaning. This plan merges text; it does not rewrite it.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Read the licence and the body

Read the upstream skill's licence line and its body. Record the licence for `UPSTREAM.md`.

**Verify**: you can state the licence in one line. If the licence does not allow a copy with credit, STOP.

### Step 2: Vendor the body into `plain-english`

Copy the rules the base skill holds, and its review format, into `skills/plain-english/SKILL.md`, in plain English. Remove the line that says it layers on the other skill. Create `skills/plain-english/UPSTREAM.md` with the source, the licence line and a local-changes list.

**Verify**: `grep -n "layers on" skills/plain-english/SKILL.md` returns nothing.

### Step 3: Leave the upstream skill out

In `skills.json`, remove the upstream skill from every profile and add it to `exclude` with the reason: "its rules now live in `plain-english`". Edit the "prose style" routing entry so it names `plain-english` only. Update the Writing wording in `template/AGENTS.md`.

**Verify**: `node bin/cli.mjs init` and `node bin/cli.mjs update` finish without error, and `grep -rn "writing-guidelines" AGENTS.md template skills.json` shows only the `exclude` entry.

### Step 4: Measure and check

Run `node scripts/session-cost.mjs`. Lower any budget that moved, to the new value rounded up to the next 10. Name it under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

### Step 5: Check that the skill still fires

Start a fresh session in a scratch project that installs the profile. Ask it to draft a short README. Check that `plain-english` is the skill that loads.

**Verify**: the skill name appears in the session. If it does not load, STOP.

## Test plan

- The existing `test/` suite covers the manifest and the sync.
- Add a test that fails when a skill in `exclude` is also listed in a profile. See it fail first. Skip it if one exists already, and say so.
- A fresh agent reviews the diff, because a skill that fires on its own changes.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] `grep -rn "writing-guidelines" skills.json` shows one match, inside `exclude`, with a reason
- [x] `skills/plain-english/UPSTREAM.md` names the source and the licence
- [x] `node scripts/session-cost.mjs` shows each profile about 100 tokens lower
- [x] `plans/README.md` status row updated

## STOP conditions

- The licence does not allow a copy with credit.
- The upstream body is much longer than 300 tokens, or has changed since this plan.
- A step's verification still fails after three rounds of fixes.
- Another skill depends on the upstream skill by name.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched.
- **Found** — rules in the upstream body that `plain-english` already said.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Upstream changes no longer arrive by themselves. `UPSTREAM.md` records the version copied, so a later check can compare.
- Consuming projects keep the old skill folder until they run `update`.
