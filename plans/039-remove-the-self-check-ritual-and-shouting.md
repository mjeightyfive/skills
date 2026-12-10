# Plan 039: Replace the handoff's self-check pass with a path check, and the capital-letter rules in `/improve` with their reasons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. Do not edit `plans/README.md`: the coordinating
> session updates this plan's row, as "Schedule for plans 036 to 040" there says.
> Run only the narrow tests this plan names; the coordinating session, the one that starts each wave's executors and reviews their work, runs the
> full gate (`npm test`, the command that runs every fast check) once at the end of the wave.
>
> **Drift check (run first)**: `git diff --stat 8477a63..HEAD -- skills/scope/references/handoff.md skills/scope/SKILL.md skills/improve/SKILL.md skills/improve/UPSTREAM.md skills/explore/SKILL.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Mechanical — plan: none, the plan is already written · execute: Haiku 5.5 (Claude Code) · review: Haiku 5.5 (Claude Code)
- **Estimate**: 1 / 1 / 2 % of the Max 5x 5-hour window, review and coordination included. Basis: a 1 / 2 / 4 guess scaled by 0.6, the measured ratio of window points used to the likely guess over waves 1 to 4 of plans 026 to 035 (`plans/README.md:121-124`); wave 4, a Haiku plan of the same size, used under one point (`plans/README.md:111-113`). `calibration advise` was not run while writing this plan, because it needed an approval this session could not get. Run time 0.5 to 2 min: the three Haiku executors in those waves ran 33 s to 66 s (`plans/README.md:103-104`, `:114`).
- **Risk**: LOW — text only. `/improve` is a fork, a copy of another author's skill, so every change is also listed in its `UPSTREAM.md`.
- **Depends on**: plan 040's wave 0 audit, done on 2026-12-10. Runs in wave 1 with 036 and 037, which share no file with it.
- **Category**: perf
- **Planned at**: commit `8477a63`, 2026-12-10

## Goal

The handoff ends with a check that every path and command it names exists, instead of a second
pass that asks the model what it left out. `/improve` states each hard rule with its reason,
instead of capitals and bold "Never" or "ONLY". `/improve` starts audit helpers only when its
effort level allows them, and names their model. The descriptions of `/improve`, `/scope` and
`/explore` lose their capitals. The named STOP points in plans stay.

## Why this matters

A ritual is a step that runs every time whether or not it finds anything. An article on agent
harnesses, published on 2026-12-08, measured rituals in an illustrative support-desk test: a
verify-your-work ritual added about 23 % to the cost with no gain in accuracy, and a "be extra
careful on every ticket" line added about 11 %. Its advice is to check finished work once,
against criteria, and to not shout or add rituals. It endorses named stop points, which plans keep.

The handoff's second pass, "What did you leave out that I'd miss?"
(`skills/scope/references/handoff.md:43-44`), asks the same model to grade its own output with no
criterion. The failure it should catch is concrete: a handoff that names a file or a command that
does not exist sends the next session down a wrong path. A check of each named path and command
catches exactly that, and costs one command per item.

Capitals and bold "Never" in `/improve`'s hard rules tell a current model to weigh a rule more than
its purpose warrants. A model that knows why a rule exists applies it in the cases the wording did
not foresee.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [ ] `grep -c "What did you leave out" skills/scope/references/handoff.md` → `0`
- [ ] `grep -c "second pass" skills/scope/references/handoff.md skills/scope/SKILL.md` → `skills/scope/references/handoff.md:0` and `skills/scope/SKILL.md:0`
- [ ] `grep -c "command -v" skills/scope/references/handoff.md` → `1`
- [ ] `grep -cwE "ONLY|WHOLE|FILES|NOT" skills/improve/SKILL.md` → `0`
- [ ] `grep -c '\*\*Never' skills/improve/SKILL.md` → `0`
- [ ] `grep -c "STOP" skills/improve/SKILL.md` → `1` (the escape hatch at line 113 stays)
- [ ] `grep -c "For repos of any real size" skills/improve/SKILL.md` → `0`
- [ ] `grep -c "Name the model and effort on each launch" skills/improve/SKILL.md` → `1`
- [ ] `grep -cwE "ONLY|NOT" skills/scope/SKILL.md` → `0`
- [ ] `grep -cwE "ONLY|NOT" skills/explore/SKILL.md` → `0`
- [ ] `grep -c "give their reason" skills/improve/UPSTREAM.md` → `1`
- [ ] `node --test test/overwrites.test.mjs test/skill-links.test.mjs test/session-cost.test.mjs` → `# fail 0`
- [ ] `node scripts/session-cost.mjs` → the same six lines as recorded in step 1, except that a token count may be lower once plan 036, in the same wave, has landed; no count is higher (`/improve`, `/scope` and `/explore` set `disable-model-invocation: true` at `skills/improve/SKILL.md:5`, `skills/scope/SKILL.md:4` and `skills/explore/SKILL.md:4`, so their descriptions are not in the always-loaded count)
- [ ] `head -1 "$TMPDIR/plan-039/review.txt"` → `BLOCKING: 0`
- [ ] `git status --short` → no changed path outside this plan's Scope, except paths that plans 036 and 037 own in the same wave

## Decision for the author

Record the answer here, with the date, before step 3.

**Decided by the author on 2026-12-10**
- Decision 1: yes. The descriptions of `/improve` and `/scope` are rewritten in plain case, with their reasons. Step 5 applies the same answer to `/explore`.

1. **Should the descriptions in `/improve`'s and `/scope`'s front matter lose their capitals
   too?** The front matter is the block at the top of `SKILL.md` that the
   tool reads to list the skill. Plan 040's baseline audit found the same capitals in `/scope`'s
   description (finding B14), so one answer covers both.
   - **Yes, rewrite them in plain case with their reasons (recommended)** — pro: the same rule for
     the whole file, and both skills are user-invoked only (`skills/improve/SKILL.md:5`,
     `skills/scope/SKILL.md:4`), so the wording no longer steers when they fire. Con: one more line
     in `/improve` that differs from the upstream source.
   - **No, keep the upstream description** — pro: the fork's description stays word for word.
     Con: the capitals stay in the one line every listing shows. Upstream has been inactive since
     2026-06-15 (`skills/improve/UPSTREAM.md:2`), so a later merge is unlikely to need it.

## Current state

- `skills/scope/references/handoff.md` holds the handoff rules `/scope` follows. Lines 5-6:
  "Record the handoff's estimate before writing it and its actual after the second pass, as
  CALIBRATION ROWS says." Lines 41-44:

  ```
  End the document with: "Ask before assuming — flag anything ambiguous above."

  Then do a second pass answering "What did you leave out that I'd miss?" and
  add the answer to the same section under that heading.
  ```

- `skills/scope/SKILL.md:92-94`: "The reserve pays for five things, in this order: the plan file
  update, the result rows, the handoff, its second pass, the report." The scope skill has no
  `UPSTREAM.md`, so no list needs updating for it. This file is not in the request that produced
  this plan, but it names the second pass, so it must change with `handoff.md`.
- `skills/improve/SKILL.md`, the shouted lines:
  - `:3` (description): "Audit a WHOLE codebase as a senior advisor and write self-contained
    implementation plan FILES for other sessions to execute. Strictly read-only - never implements
    or refactors anything. Use ONLY when the user explicitly types /improve or explicitly asks for
    a full-repo audit producing plan files. Do NOT use for ordinary code review, a diff/branch/PR
    review, cleanup, simplification, security review of pending changes, or anything answerable
    inline - /code-review, /simplify and /security-review own those."
  - `:18`: "1. **Never modify source code yourself.** No edits, no fixes, no "quick wins while you're
    in there." The ONLY files you may create or modify live under `plans/` ..."
  - `:19`: "2. **Never run commands that mutate the user's working tree** — no installs, ..."
  - `:21`: "4. **Never reproduce secret values.** If the audit finds credentials, ..."
  - `:49`: "... — **always including "## Finding format"** (paste the sections ...)"
- `skills/improve/SKILL.md:47` starts Phase 2's fan-out: "For repos of any real size, fan out with
  parallel read-only subagents (in Claude Code: **Explore** agents) — one per category (or cluster
  of related categories)." The table at `:58-66` gives the default `quick` level 0 to 1 subagents,
  and the brief list at `:48-56` names no model or effort. Plan 040's baseline audit reads this as
  a standing order to delegate, with helpers left on the session's own model (finding B3); 24 % of
  usage went to helpers whose model nobody chose.
- `skills/scope/SKILL.md:3` (description) ends: "Use ONLY when the user types /scope or explicitly
  asks for a staged, budgeted run. Do NOT use for questions or small jobs, or for a choice between
  approaches, which is /explore." `:4` sets `disable-model-invocation: true`. These are the only
  words in the file that `grep -cwE "ONLY|NOT"` counts.
- `skills/explore/SKILL.md:3` (description) ends: "Use ONLY when the user types /explore or
  explicitly asks to try the options and measure them. Do NOT use for questions, small jobs or a
  plain search of the codebase." `:4` sets `disable-model-invocation: true`. Line 3 is the only line
  in the file that `grep -cwE "ONLY|NOT"` counts, so it prints `1` today. `/explore` has no
  `UPSTREAM.md`. Plan 040's baseline audit lists this as finding B15.
- `skills/improve/SKILL.md:113`, which stays: "- Escape hatches: "if X turns out to be true, STOP and
  report back instead of improvising."" Upper-case abbreviations such as ADR, PRD, PR, HIGH and LOW
  (`:38`, `:66`, `:78`, `:122`) are names, not shouting, and stay.
- `skills/improve/UPSTREAM.md:4-42` lists every local change to the fork, one bullet each. The
  repository's rules forbid editing a skill that has an `UPSTREAM.md` without adding the change
  there (`AGENTS.md:29-31`).
- `template/overwrites/improve/OVERWRITES.md:16-18` holds the only `Find:` text for `/improve`, and
  it is in `references/plan-template.md`, not in `SKILL.md`. `test/overwrites.test.mjs` fails if a
  seeded `Find:` text stops matching.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines; record them in step 1 |
| Narrow tests | `node --test test/overwrites.test.mjs test/skill-links.test.mjs test/session-cost.test.mjs` | `# fail 0` |

## Scope

**In scope**: `skills/scope/references/handoff.md`, `skills/scope/SKILL.md` (lines 3 and 93
only), `skills/improve/SKILL.md`, `skills/improve/UPSTREAM.md`, `skills/explore/SKILL.md` (line 3
only).

**Out of scope**:
- STOP conditions and escape hatches in plans and in `skills/improve/references/plan-template.md`:
  named stop points stay.
- `skills/improve/references/*.md`: this plan changes only `SKILL.md`.
- Any rule's meaning, except in step 4. Each rewrite keeps what the rule allows and forbids, and
  adds its reason. Step 4 changes when `/improve` starts helpers, on purpose, to match its own
  effort table.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with the
  in-scope paths you changed in `git add`. The author commits after the review.

## Steps

### Step 1: Record the session cost

Run `node scripts/session-cost.mjs` and copy its six lines into your report.

**Verify**: six lines, one per profile.

### Step 2: Replace the second pass with a path and command check

In `skills/scope/references/handoff.md:43-44`, replace the two lines with:

```
Then check every path and command the handoff names: `ls` each path, and
`command -v` each program or `ls` each script a command runs. Fix or mark
as missing any that does not exist before the session ends.
```

In `:5-6`, replace "after the second pass" with "after that check". In `skills/scope/SKILL.md:93`,
replace "the handoff, its second pass, the report" with "the handoff, its path check, the report".

**Verify**: the three `handoff.md` and `SKILL.md` checks in Done criteria print the expected counts.

### Step 3: Give `/improve`'s hard rules their reasons

In `skills/improve/SKILL.md`:

1. `:18`: replace "1. **Never modify source code yourself.** No edits, no fixes, no "quick wins while
   you're in there." The ONLY files" with "1. **Do not modify source code yourself.** The plans are
   the product, and an edit made during the audit skips the plan, its review and its checks. The
   only files".
2. `:19`: replace "2. **Never run commands that mutate the user's working tree** —" with "2. **Do not
   run commands that change the user's working tree**, because the author may hold uncommitted
   work there:".
3. `:21`: replace "4. **Never reproduce secret values.**" with "4. **Do not reproduce secret
   values**, because plans are committed and shared."
4. `:49`: replace "**always including "## Finding format"**" with "always including "## Finding
   format", because Phase 3 vets findings by its fields".
5. Replace the description at `:3` with:
   `description: Audit a whole codebase as a senior advisor and write self-contained implementation plan files for other sessions to execute. Read-only, because the plans are the product. Use when the user types /improve or asks for a full-repo audit that produces plan files. Not for ordinary code review, a diff, branch or PR review, cleanup, simplification, a security review of pending changes, or anything answerable inline: /code-review, /simplify and /security-review own those.`
   Today the `grep -cwE` Done criterion prints `2`: lines 3 and 18.
6. In `skills/scope/SKILL.md:3`, replace "Use ONLY when the user types
   /scope or explicitly asks for a staged, budgeted run. Do NOT use for questions or small jobs, or
   for a choice between approaches, which is /explore." with "Use when the user types /scope or
   asks for a staged, budgeted run. Not for questions or small jobs, or for a choice between
   approaches, which is /explore." Change nothing else on the line. `/scope` has no `UPSTREAM.md`,
   so no list needs this change.

**Verify**: `grep -c '\*\*Never' skills/improve/SKILL.md` → `0`; `grep -c "STOP" skills/improve/SKILL.md` → `1`;
`grep -cwE "ONLY|NOT" skills/scope/SKILL.md` → `0`.

### Step 4: Start `/improve`'s audit helpers only when the level allows, and name their model

This step comes from plan 040's baseline audit, finding B3. In `skills/improve/SKILL.md:47`,
replace the first sentence, "For repos of any real size, fan out with parallel read-only
subagents (in Claude Code: **Explore** agents) — one per category (or cluster of related
categories).", with:

```
When the effort level in the table below allows subagents, run them in parallel and read-only (in Claude Code: **Explore** agents), one per category or cluster of related categories. Name the model and effort on each launch, from the effort table in `.agents/skills/scope/references/estimates.md`: a subagent left on the default runs on this session's own model.
```

Leave the rest of `:47`, from "If the host agent can't spawn subagents", as it is.

**Verify**: `grep -c "For repos of any real size" skills/improve/SKILL.md` → `0`;
`grep -c "Name the model and effort on each launch" skills/improve/SKILL.md` → `1`.

### Step 5: Write `/explore`'s description in plain case

This step comes from plan 040's baseline audit, finding B15, and follows Decision 1. In
`skills/explore/SKILL.md:3`, replace "Use ONLY when the user types /explore or explicitly asks to
try the options and measure them. Do NOT use for questions, small jobs or a plain search of the
codebase." with "Use when the user types /explore or asks to try the options and measure them. Not
for questions, small jobs or a plain search of the codebase." Change nothing else on the line, and
no other line in the file: plan 038 edits `:43-46` in wave 2. `/explore` has no `UPSTREAM.md`, so
no list needs this change.

**Verify**: `grep -cwE "ONLY|NOT" skills/explore/SKILL.md` → `0`.

### Step 6: Record the local changes

Add one bullet at the end of `skills/improve/UPSTREAM.md`, in its style: "Hard Rules 1, 2 and 4
give their reason instead of a bold Never, the subagent brief says why it always includes the
Finding format, Phase 2 starts subagents only when the effort level allows them and names their
model and effort, and the description drops its capitals."

**Verify**: `grep -c "give their reason" skills/improve/UPSTREAM.md` → `1`.

### Step 7: Narrow tests

Run the narrow tests and the session cost.

**Verify**: `# fail 0`; the six session-cost lines match step 1.

### Step 8: Fresh review

The coordinating session gives a fresh agent on Haiku 5.5 the diff of the in-scope paths and these
criteria, never the executor's report:

- Every rewritten rule still allows and forbids what it did before, except Phase 2's first
  sentence in `/improve`, which step 4 changes on purpose: it must now agree with the effort table
  at `skills/improve/SKILL.md:58-66`, and name the model and effort of each helper.
- No named STOP point was removed.
- The new handoff check names a command for each kind of item it checks.
- Every command in the diff runs as written. The reviewer runs each one that `AGENTS.md` allows and
  reports its result.

The reviewer writes its verdict to `$TMPDIR/plan-039/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-039/review.txt"` → `BLOCKING: 0`.

## Test plan

No new test: the change is text. `test/overwrites.test.mjs` fails if a seeded `Find:` text stopped
matching, `test/skill-links.test.mjs` fails on a broken link, and the `grep` counts in Done criteria
fail if a shouted word or the old pass comes back. A lint rule against capitals in skills is not
added: abbreviations such as ADR and PR are legitimate, and plan 040's prompt audit measures the
rest.

## STOP conditions

- The quoted lines do not match the files (drift).
- A rewrite in step 2 or step 3 seems to need a change in meaning, not only in emphasis.
- An edited sentence is a `Find:` text in `template/overwrites/improve/OVERWRITES.md`.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- An upstream update of `improve` must keep these changes; `UPSTREAM.md` is the list to re-apply.
- Plan 040's baseline audit, 2026-12-10, checked this plan. Steps 2 and 3 already cover its findings
  B4 and B13; step 3 item 6 was added for B14, step 4 for B3, and step 5 for B15. The two sizes
  for a fresh session in `skills/scope/SKILL.md:226-228` (B19) went to plan 038, step 8, in wave 2:
  one of its two options edits `template/AGENTS.md`, which plan 036 owns in wave 1.
- Consumers get the new text on their next `update`. No seed-only file changes.
- The always-loaded budget does not move: neither `handoff.md` nor `/improve`'s body loads on every
  request, and `/improve`'s description is hidden from the skill list.
