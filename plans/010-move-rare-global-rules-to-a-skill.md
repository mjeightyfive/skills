# Plan 010: Move rarely used personal rules out of the global instruction file

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: this plan edits files outside the repository, so there is no
> `git diff` to run. Instead, read the author's global instruction file and confirm that the
> rarely used section named in step 1 is still there and still unchanged.

## Status

- **Priority**: P3
- **Effort**: S
- **Tier and model**: Mechanical — Opus 5.5 Low · Cursor: Grok 4.7 Fast · Opus 5.5 Low · GPT-5.6 Sol Low · Codex: gpt-6.2-sol Low
- **Estimate**: 1 / 1 / 2 on Max 5x (guess), 10 to 25 min
- **Risk**: LOW
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The author's global instruction file is read on every request in every project. It holds a
section that applies only on rare occasions, such as a rule for one unusual task. About 550 tokens go to text that almost no request needs. A user-level skill
with a one-line description loads the full text only when the rare phrase appears. A memory
entry that repeats a rule already in the global file also costs tokens on every request.

## Current state

- The global instruction file, `~/.claude/CLAUDE.md`, holds some sections used in every project and at least one section used rarely, such as a rule for one unusual task.
- The memory index, `~/.claude/projects/<project>/memory/MEMORY.md`, lists one entry per memory file. At least one entry repeats a rule that the global file already states.
- This plan changes the author's own files, not this repository, so the author runs it. An agent must not edit them unasked.
- Measured figure: the rare section is about 550 tokens, from the review that led to these plans.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Size of a file | `wc -c ~/.claude/CLAUDE.md` | a smaller number after the move |
| List user-level skills | `ls ~/.claude/skills` | the new skill folder is listed |

## Scope

**In scope** (all outside this repository, edited by the author): `~/.claude/CLAUDE.md`, a new `~/.claude/skills/<name>/SKILL.md`, and one entry in the memory index and its file.

**Out of scope**: every file in this repository, and sections of the global file that apply in every project.

## Git workflow

- This plan touches no repository. No branch, commit or push.
- If the global file is itself tracked somewhere, print the commands for the author and run none.

## Steps

### Step 1: Pick the sections

Read the global file. List each section with the phrase that triggers it. Choose the sections that fire in under one task in twenty. Write the choice down before editing.

**Verify**: you can name each chosen section and its trigger phrase in one line each.

### Step 2: Write the skill

Create `~/.claude/skills/<name>/SKILL.md`. Its frontmatter holds a `description` of one line that names the trigger phrase, so the model loads the skill on the same words that fire the rule today. The body is the moved text, unchanged.

**Verify**: `head -5 ~/.claude/skills/<name>/SKILL.md` shows the frontmatter with a `name` and a one-line `description`.

### Step 3: Remove the section and the repeated memory entry

Delete the moved section from the global file. Leave one line only if the trigger needs a pointer. Delete the memory entry that repeats a global rule, and its file.

**Verify**: `wc -c ~/.claude/CLAUDE.md` is smaller by about 1,650 characters, which is 550 tokens at 3 characters per token.

### Step 4: Try the trigger

Start a fresh session and say the trigger phrase. Check that the skill loads and the task follows its text.

**Verify**: the skill's name appears in the session's skill list or tool calls. If it does not load, widen the description's wording and try again, up to three rounds.

## Test plan

There is no automated test. The check in step 4 can fail, because the skill may not load.

## Done criteria

- [x] The global file is smaller by about 550 tokens
- [ ] The new skill loads on its trigger phrase in a fresh session
- [x] The memory index has no entry that repeats a global rule
- [x] `plans/README.md` status row updated

## STOP conditions

- The section to move is not where step 1 says (the file has changed).
- The skill does not load on its trigger phrase after three rounds of wording changes.
- The move would take out a rule that applies in every project.

## Report back

- **Needs you** — the author runs this plan, so list the steps still waiting on them.
- **Changed** — files touched, outside the repository.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- A rule moved into a skill stops being in force when its description fails to match. Re-check after any wording change.
- Plan 013 and plan 012 do not depend on this plan.
