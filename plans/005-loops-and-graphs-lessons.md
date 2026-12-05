# Plan 005: Name what each dependency reads, return only the failed unit, and turn fixed-answer steps into scripts

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. The reviewer who dispatched you maintains
> `plans/README.md`: do not edit it.
>
> **Drift check (run first)**: `git diff --stat 78f0d0b..HEAD -- skills/scope/SKILL.md skills/improve/references/plan-template.md skills/improve/UPSTREAM.md`
> If any of these files changed since this plan was written, compare the
> "Current state" excerpts against the live files before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Estimate**: Cursor Pro, 2 / 4 / 7 % (guess), 10 to 25 min
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `78f0d0b`, 2026-12-05

## Why this matters

An article on agent workflows, "Loops and Graphs", splits the work into two layers. A loop makes one unit of work correct: produce, check, correct, and repeat until the check passes. A graph decides which units exist, which run at the same time, and where results go back. The `scope` skill already covers most of this:

- independent chunks;
- a fresh verifier;
- scripts for mechanical work;
- a cap of three rounds.

It does not yet state five points that save waiting, rework and tokens:

1. A step depends on another only when it reads that step's output. Typing steps in order creates false waits.
2. A failed unit goes back alone, with its scope. Sending back the whole batch rewrites correct work, and each rewrite can fail again.
3. A unit that fails three rounds shows the plan is wrong, so a fourth attempt is not the answer.
4. A confirmed cause becomes a rule in the briefs of the chunks not yet started, so later chunks do not repeat the mistake.
5. A step with one right answer, such as merging, ranking, deduplicating, counting or comparing, is code. A model adds cost and variance to it.

## Current state

- `skills/scope/SKILL.md:137-138`, DECIDE THE SHAPE: "1. Independent: it needs no other chunk's result and shares no files with one."
- `skills/scope/SKILL.md:157-170`, ROUTE EACH CHUNK, ends with "Do not retry without new evidence or a changed approach." and "- Use scripts for mechanical work instead of model calls."
- `skills/scope/SKILL.md:96-132`, STAGE THE WORK: each later stage gets a brief with "what is known or ruled out".
- `skills/improve/references/plan-template.md:38`: "- **Depends on**: plans/NNN-*.md (or "none")".
- `skills/improve/references/plan-template.md:153`: "- A step's verification still fails after three rounds of fixes."
- `skills/improve/references/plan-template.md:192`: the index table, with its `Depends on` column and example rows.
- `skills/scope/` has no `UPSTREAM.md`, because it is this repository's own skill. `skills/improve/UPSTREAM.md` lists local changes, and a change to the plan template must be added there.

## Scope

In scope: `skills/scope/SKILL.md`, `skills/improve/references/plan-template.md`, `skills/improve/UPSTREAM.md`.

Out of scope: every other file. Another executor is editing `skills/drive/`, `template/AGENTS.md`, `AGENTS.md`, tests, docs and the README at the same time. No new dependency.

## Git workflow

- Do not create or switch branches, and do not commit, stage, stash, reset or push. The author does that.
- Read-only git is fine.

## Steps

Keep the style of each file: `scope` uses short bulleted lines under upper-case headings, wrapped at about 76 characters. Write in plain English: full sentences, common words, no idioms.

### Step 1: An edge names what crosses it

- `scope`, DECIDE THE SHAPE, test 1: add that a chunk depends on another only when it reads that chunk's output. Name the output, or treat the chunks as independent. Steps written one after another are not dependent for that reason alone.
- Plan template, line 38: the field becomes `plans/NNN-*.md (reads <what>)`, or "none".
- Plan template, the index example: the `Depends on` cell of row 002 becomes `001 (reads <what>)`.

### Step 2: Return the unit, not the batch

In `scope`, ROUTE EACH CHUNK, after "Do not retry without new evidence...", add these points:

- A chunk that fails its check or its fresh review goes back alone, never with the chunks that passed.
- It carries four things: the verdict, the reason, the evidence, and the scope, meaning the files the fix may touch.
- The evidence is the check's failure lines, such as the runner's excerpt, not a summary.
- Chunks that passed are not redone.

### Step 3: Three failed rounds mean the plan is wrong

- `scope`: a chunk still failing after the third round goes back to the plan or brief that produced it, not to a fourth attempt.
- Plan template, line 153: add that the report says what in the plan may be wrong.

### Step 4: The learning edge

In `scope`, STAGE THE WORK, next to the brief contents: when a chunk is accepted or a cause is confirmed, add the rule it implies to the briefs of every chunk not yet started.

### Step 5: The code-node test

In `scope`, replace "Use scripts for mechanical work instead of model calls." with this rule. A step whose answer is fixed, such as merging, ranking, deduplicating, counting or comparing before and after, is a script from the first time, never a model call. If the step can be described without "judge", "decide", "assess" or "summarise", it is a script.

### Step 6: Record the plan-template changes

Add one line to the local-changes list in `skills/improve/UPSTREAM.md`. Dependencies name the output they read, and a step that fails three rounds reports what in the plan may be wrong.

**Verify after every step**: `node --test test/generic.test.mjs test/skill-commands.test.mjs` passes. Do not run the full `npm test` and fix what it reports. Another executor's unfinished work may fail it.

## Done criteria

- [ ] The five rules are in `skills/scope/SKILL.md`, in the sections named above.
- [ ] The plan template's `Depends on` field and example name what is read, and its three-round stop condition asks what in the plan may be wrong.
- [ ] `skills/improve/UPSTREAM.md` records the template change.
- [ ] `node --test test/generic.test.mjs test/skill-commands.test.mjs` passes.
- [ ] `git diff --stat` shows only the three files in scope among the files you changed.

## STOP conditions

- A drift check mismatch.
- A verification still fails after three rounds of fixes. Report what was tried, and what in this plan may be wrong.
- Any step needs a git command that changes state, a new dependency, or an edit outside scope.

## Report back

End with **Needs you**, **Changed**, **Found** and **Not verified**, under 250 words.
