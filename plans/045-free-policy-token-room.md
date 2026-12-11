# Plan 045: Free token room in the policy by moving the review how-to into a reference

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git -c core.fsmonitor=false status --short -- template/AGENTS.md AGENTS.md test/session-cost.test.mjs skills/drive/references`
> The output must be empty. Then `grep -c '^- A change that alters behaviour, alters a check' template/AGENTS.md`
> → `1`. Any other result is drift: stop and report.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Standard — plan: Opus 5.5 (Claude Code) · execute: gpt-6.1-terra Low (Codex, started from Claude chat as `skills/scope/references/executors.md` says; every text below is exact, so no judgement is left to the executor) · Opus 5.5 Medium (Claude Code, when Plus runs out) · review: Opus 5.5 High (Claude Code), since the change moves policy rules and tightens a check
- **Estimate**: execute in Codex on Plus: 1 / 2 / 4 % of the 5-hour window (guess: `calibration.mjs advise` has 1 of 3 Codex samples; plan 044's run used 1 % for a job of the same size). Run time 0.5 to 6 min per executor run (the measured executor range, as `advise` says). On Max 5x, if Plus is used up: 1 / 2 / 4 % on Opus 5.5 Medium (guess scaled by 0.98, measured). Review and checks in the Claude session: 1 / 2 / 3 % of the Max 5x window, 6 to 13 min (guess scaled by 0.98 for usage and 0.42 for time, measured).
- **Risk**: MEDIUM — the policy loses the detail of how to pick and brief a reviewer. An agent that skips the new reference may pick a weaker or stronger reviewer than before, or skip running command examples. The kept bullet names the reference in the same sentence that asks for the review.
- **Depends on**: plan 044 (its policy sentence used up the room). A clean tree for the drift check's paths.
- **Category**: dx
- **Planned at**: commit `144b4b7`, 2026-12-11

## Stage table

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Steps 1 to 6 | done 2026-12-11, 13:21:22 to 13:22:58 UTC, in one try. The gate failed only on three tests the sandbox blocks, and passed outside it, 389 of 389 | Done criteria pass | executor | gpt-6.1-terra Low (Codex, Plus) | 1 / 2 / 4 | 1 | 0.5 to 6 min / 2 min | guess: 1 of 3 Codex samples. Actual: Plus 5-hour window 7 % to 8 %; weekly 1 % to 1 % |
| Review | done 2026-12-11: both checks bite; two blocking and three other problems in the moved text, all fixed as the revision note under step 2 says | a fresh review finds nothing blocking | interactive | Opus 5.5 High (Claude Code, Max 5x) | 1 / 2 / 3 | unknown | 6 to 13 min / 3 min | guess scaled by 0.98 and 0.42, measured. The Max 5x window was not read around it |

## Goal

After this plan, every profile has about 105 tokens of room under its session-cost budget,
instead of 4 to 9. The policy keeps the rule that a fresh agent checks every change, on another
model family where the tool offers one. The detail of which model reviews which change, when a
mechanical change may skip it, and what its brief holds, moves into a reference that the rule
names. The budgets drop by 140, so the policy cannot grow back by more than about 105 tokens
without a decision.

## Why this matters

Every project loads the whole policy in every request. `test/session-cost.test.mjs` caps that
load per profile. Plan 044 added one sentence and had to trim another to fit: each profile was
left with 4 to 9 tokens of room, so the next rule of any length would fail the test. The author
chose to free room by moving detail out, not by raising the budgets.

The review bullet in Verifying is the longest paragraph in the policy, 434 tokens. Most of it is
a how-to used only when a review starts: which tier reviews which kind of change, when a
mechanical change may skip the review, and what the brief must hold. Moving that part into a
reference saves 240 tokens in every profile, measured on 2026-12-11.

A first draft of the shorter bullet lost three things, which a review caught: text-only
changes no longer got a review from the policy, "another model family" applied only to strong
reviewers, and the examples "a test, a benchmark, a screenshot" were gone. The bullet in step 2
keeps all three: it says "Every change", keeps the model-family clause for every reviewer, and
keeps the examples.

## Current state

- `template/AGENTS.md` is the source of the policy that `skills-setup` writes into every project.
  `scripts/sync-agents-md.mjs` copies its `skills:policy:<id>` blocks into this repository's
  `AGENTS.md`, and `test/sync-agents-md.test.mjs` fails while the copy is out of date.
- The review bullet is one line in the Verifying block of `template/AGENTS.md`. It reads, in
  full:
  ```
  - A change that alters behaviour, alters a check, or matches a `REVIEW.md` trigger is checked by a fresh agent given the diff of the task's own paths, new files included, and the criteria, never the worker's conclusion, whatever its size: one changed line of logic counts. Code logic, security and changes to checks get a strong agent, on the Standard tier or above. It tries to break the change by running it on real inputs, on another model family where the tool offers one. A mechanical change, such as a rename, a file move, formatting, generated output or a text edit, skips the fresh agent only when a check that could fail covers it, and the report names that check. Any other change that is only text, such as docs, policy prose or a plan, gets an agent on the Mechanical tier, Haiku 5.5 in Claude Code. It must run every command example in the diff that this file's rules allow, and report each result or why it did not run. When unsure, review on the Standard tier. The criteria include the `REVIEW.md` items whose trigger the diff matches, and the verifier reads any changed check first. When two agents disagree about whether something works, settle it by running something — a test, a benchmark, a screenshot — never by a third opinion. Each such run states what it expects before it runs.
  ```
- `skills/drive/references/` holds `long-commands.md` and `web.md`. Every profile extends `core`,
  which installs `mine/drive`, so `.agents/skills/drive/references/` exists in every project.
  The Verifying block already points into it for `run-log.mjs`. Match the style of
  `long-commands.md`: a `#` title, a first paragraph that says what the file is for, `##`
  sections, sentences of about 20 words.
- `test/skill-links.test.mjs` fails when the policy names a `.agents/skills/...` path that does
  not exist in this checkout. No test quotes the review bullet's wording.
- `scripts/session-cost.mjs` prints each profile's tokens. On 2026-12-11, at `144b4b7`:
  core 5835, web 6511, motion 6672, cli 5834, mobile 6146, swift 6025.
- `test/session-cost.test.mjs` holds the budgets: core 5840, web 6520, motion 6680, cli 5840,
  mobile 6150, swift 6030. Its comment block above `const budgets` records each past change.
- The repository is name-free (`test/generic.test.mjs`): no person, no project, no absolute
  home path.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Token counts | `node scripts/session-cost.mjs` | one line per profile |
| Budget test | `node --test test/session-cost.test.mjs` | `fail 0` |
| Links, names, sync | `node --test test/skill-links.test.mjs test/generic.test.mjs test/sync-agents-md.test.mjs` | `fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

Run every git command as `git -c core.fsmonitor=false`.

## Scope

**In scope** (the only files you should modify):
- `skills/drive/references/fresh-review.md` (create)
- `template/AGENTS.md` (one line)
- `AGENTS.md` (through `node scripts/sync-agents-md.mjs` only)
- `test/session-cost.test.mjs` (six numbers and one comment line)
- `plans/README.md` (this plan's row)
- this plan file (its stage table and Done boxes)

**Out of scope** (do NOT touch, even though they look related):
- Every other line of `template/AGENTS.md`. Other long paragraphs, such as "Gate first" or
  the design bullet, stay: this plan frees enough room with one move.
- `skills/drive/SKILL.md` — the reference is named from the policy, not from the skill.
- `skills/scope/references/estimates.md` — the tiers stay defined there.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit, stage or push. Print the commit block that Reporting back in `AGENTS.md` shows,
  with the in-scope paths in `git add`.

## Steps

### Step 1: Write the reference

Create `skills/drive/references/fresh-review.md` with exactly this text:

````
# Fresh review

Verifying in `AGENTS.md` asks for a fresh agent to check a change. Read this before you start
one. It says which model reviews which change, and what its brief holds.

## Which model reviews the change

- Code logic, security and changes to checks get a strong agent, on the Standard tier or
  above.
- A mechanical change, such as a rename, a file move, formatting, generated output or a text
  edit, skips the fresh agent only when a check that could fail covers it. The report names
  that check.
- Any other change that is only text, such as docs, policy prose or a plan, gets an agent on
  the Mechanical tier, Haiku 5.5 in Claude Code. It must run every command example in the diff
  that the rules in `AGENTS.md` allow, and report each result or why it did not run.
- When unsure, review on the Standard tier.

## What the brief holds

- The diff of the task's own paths, new files included, and the criteria. Never the worker's
  conclusion.
- The `REVIEW.md` items whose trigger the diff matches.
- An instruction to read any changed check first.
- An instruction to say what each run should show before it runs, including a run that settles
  a disagreement between two agents.
````

**Verify**: `grep -c 'run every command example' skills/drive/references/fresh-review.md` → `1`;
`grep -c 'Standard tier' skills/drive/references/fresh-review.md` → `2`.

### Step 2: Shorten the review bullet

In `template/AGENTS.md`, replace the whole review bullet quoted in Current state with this one
line:

```
- Every change is checked by a fresh agent given the diff of the task's own paths, new files included, and the criteria, never the worker's conclusion, whatever its size: one changed line of logic counts. It tries to break the change by running it on real inputs, on another model family where the tool offers one. Pick its model, and see when a mechanical change may skip it, in `.agents/skills/drive/references/fresh-review.md`. When two agents disagree about whether something works, settle it by running something — a test, a benchmark, a screenshot — never by a third opinion.
```

**Verify**: `grep -c 'drive/references/fresh-review.md' template/AGENTS.md` → `1`;
`grep -c '^- Every change is checked by a fresh agent' template/AGENTS.md` → `1`;
`grep -c 'Haiku 5.5 in Claude Code' template/AGENTS.md` → `0`;
`node scripts/session-cost.mjs` → core 5595, web 6271, motion 6432, cli 5594, mobile 5906,
swift 5785 tokens.

**Revised 2026-12-11, after the review.** The fresh review found that the bullet above, with the
reference as step 1 wrote it, changed what three rules mean, and that the pointer named only
the model. The bullet now ends:

```
It tries to break the change by running it on real inputs. Read `.agents/skills/drive/references/fresh-review.md` to pick its model and write its brief, and to see when a mechanical change may skip it. When two agents disagree about whether something works, settle it by a run — a test, a benchmark, a screenshot — whose expected result is written down first, never by a third opinion.
```

- "Each such run states what it expects before it runs" bound whoever settles a disagreement.
  The step 1 text moved it into the reviewer's brief only. It is back in the policy.
- "On another model family where the tool offers one" followed the strong-agent sentence in
  the old bullet. In the policy it would cover every reviewer, against the Haiku 5.5 rule for
  text reviews. It now sits on the strong-agent line of the reference.
- The duty to run every command example in a text-only diff was not in the brief list, so a
  reviewer might never hear of it. The list now holds it.

The counts after this revision are core 5598, web 6274, motion 6435, cli 5597, mobile 5909
and swift 5788: 101 to 106 tokens of room under the budgets of step 4.

### Step 3: Sync this repository's AGENTS.md

Run `node scripts/sync-agents-md.mjs`.

**Verify**: it prints `AGENTS.md policy "verifying" updated from template`;
`node --test test/skill-links.test.mjs test/generic.test.mjs test/sync-agents-md.test.mjs`
→ `fail 0`.

### Step 4: Lower the budgets by 140

In `test/session-cost.test.mjs`, set the budgets to core 5700, web 6380, motion 6540, cli 5700,
mobile 6010 and swift 5890. Add this line as the last line of the comment block above
`const budgets`:

```
// Every profile lowered by 140 when the fresh-review rules moved into the drive skill's reference.
```

**Verify**: `node --test test/session-cost.test.mjs` → `fail 0`. The room left is core 105,
web 109, motion 108, cli 106, mobile 104 and swift 105.

### Step 5: Run the gate

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → one `PASS` line. Inside
a sandbox that blocks process lookup or localhost, list the tests that fail for that reason only,
and go on: the session that started you runs the gate again.

### Step 6: Update the index

Set row 045 in `plans/README.md` to `DONE (<date>)` with one line on what moved and the room
left, and fill in this plan's stage table row and Done boxes.

## Test plan

- The budget test is the check. Lowering it by 140 makes it stricter. The reviewer shows that
  it bites: with the old review bullet restored in a copy of the template under `$TMPDIR`,
  `sessionCost(profile, { template })` for every profile is above its new budget.
- `test/skill-links.test.mjs` fails if the new path is misspelt or the file is missing. The
  reviewer shows that too, in a copy without the file.
- The moved text is prose. The reviewer checks it against the old bullet, clause by clause:
  every rule in the old bullet is either kept in the policy or in the reference, and none
  changed its meaning.

## Done criteria

Check a box only after that command was run and its result recorded:

- [x] `grep -c 'drive/references/fresh-review.md' template/AGENTS.md AGENTS.md` → `1` for each file
- [x] `node --test test/session-cost.test.mjs` → `fail 0` with the lowered budgets
- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`, 389 of 389, outside the Codex sandbox
- [x] `git -c core.fsmonitor=false status --short` shows only the in-scope paths
- [x] `plans/README.md` row 045 updated

Results: reference counts 1 and 2; template counts 1, 1 and 0; token counts matched. Sync updated verifying; links, names, sync and budget tests passed. Full gate: 386 passed, three sandbox failures (two process lookup, one localhost EPERM). Status showed only in-scope paths; index row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check prints anything, or the grep does not print `1`.
- `node scripts/session-cost.mjs` after step 2 differs from the expected counts by more than 5
  tokens in any profile. The template changed since this plan was written.
- A step's verification still fails after three rounds of fixes.
- The fix seems to need a change to any line of `template/AGENTS.md` other than the review
  bullet.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
  Write out each decision in the report, not as a pointer to this plan file.
  Put it as one question in bold, plus what waits on it. List its options as
  bullets with bold names, recommended first, marked "(recommended)", each
  with one short pro and one short con. An action gives the exact step or
  command.
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- The next policy rule spends from about 105 tokens of room. When the room runs out again, the
  next candidates are the "Gate first" bullet in Verifying (230 tokens) and the design bullet
  (199 tokens), whose details could move into `skills/drive/references/web.md` or a new
  reference.
- Projects get the change on their next `skills-setup update`. Until then their copy of the
  policy still holds the long bullet, which is still correct.
