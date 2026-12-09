# Plan 029: Stop `/improve` re-auditing what is settled and re-reading what its subagents read

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/improve/SKILL.md skills/improve/references/plan-template.md skills/improve/references/audit-playbook.md skills/improve/UPSTREAM.md docs/improve.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Mechanical — plan: none, the plan is already written · execute: gpt-6.1-terra Low (Codex) · Haiku 5.5 (Claude Code)
- **Estimate**: execute 1 / 2 / 4 % of the Max 5x window on Haiku 5.5 (guess: no rows for Haiku). Run time 20 to 40 min (guess).
- **Risk**: LOW — text only; `/improve` is a fork, so every change is also listed in `UPSTREAM.md`.
- **Depends on**: plans/028 (edits `skills/improve/UPSTREAM.md` first; run after it, never in parallel)
- **Category**: perf
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`/improve` is the skill that audits a whole repository with several subagents, then writes plans.
Four rules make each run repeat work. The rejected-findings list, kept "so they aren't re-audited
next run", is read only after the audit, when writing plans. In a full audit the main agent reads
every category section of the playbook, about 3,100 tokens, although each subagent reads its own;
that text then stays in the main context for the whole session. The vetting rule says to open
every cited line, while the playbook forbids opening a line a secret scanner flagged. And
`plans/findings.md`, written so the selection "can happen in a later session", has no reader.

This compounds on every audit run: the subagents re-find settled findings, the main agent vets
them again, and the main context carries the playbook on every turn.

## Current state

- `skills/improve/SKILL.md:33` (Phase 1, Recon) reads "`README`, `CLAUDE.md`/`AGENTS.md`,
  `CONTRIBUTING`, root config files ... CI config, and the directory structure" — not
  `plans/README.md`.
- `SKILL.md:73` (Phase 3, Vet): "**Vet before presenting — subagents over-report.** For every
  finding that will make the table, open the cited code yourself and confirm it. ... record
  rejections in the index's "considered and rejected" section so they aren't re-audited next run."
- `SKILL.md:98` (Phase 4): "If `plans/` already exists from a previous run, **reconcile, don't
  duplicate**: read `plans/README.md`, keep numbering monotonic, skip findings already planned or
  listed as rejected, and mark superseded plans stale in the index. If `plans/` exists for some
  unrelated purpose, use `advisor-plans/` instead and say so."
- `SKILL.md:43` (Phase 2): "read its 'Finding format' and 'Prioritization rubric' sections now,
  and the section for each category in scope. A full audit reads them all." Line 47: each
  subagent prompt gets "the **absolute path** to this skill's `references/audit-playbook.md` plus
  the exact section headings to read".
- `skills/improve/references/audit-playbook.md` is 13,990 bytes. "## Finding format" (line 109)
  and "## Prioritization rubric" (line 124) to the end are 1,703 bytes; the nine category sections
  (lines 9-108) are about 11,870 bytes, about 3,100 tokens.
- `audit-playbook.md:30` (Security): "run the repository's secret scanner with redacted output,
  such as `gitleaks dir --redact .`, and report each hit by file, line and rule; never open a
  flagged line to confirm it." `SKILL.md:96`: "Before writing each plan, open every cited file
  yourself".
- `SKILL.md:71`: "Write the vetted findings to `plans/findings.md` before asking, so the selection
  can happen in a later session or another tool." Nothing in `skills/improve/` reads
  `plans/findings.md`: `grep -rn "findings.md" skills/improve` finds only line 71 and
  `UPSTREAM.md:18`.
- `SKILL.md:60`: "| Subagents | 0–1 (sweep directly when feasible) | ≤4 concurrent | ≤8 concurrent,
  one per category |", while line 43 lists nine categories.
- `SKILL.md:115`: "- `quick` / `deep` (anywhere in the invocation) → effort level for the audit"
  — `standard`, a level in the table at line 57, is missing.
- `skills/improve/references/plan-template.md:42`: "- **Issue**: <GitHub issue URL — only when
  published via `--issues`; omit otherwise>", while `skills/improve/UPSTREAM.md:12-13` records
  "`execute` and `--issues` removed".
- `skills/improve/UPSTREAM.md` lists every local change to the fork; `AGENTS.md` forbids editing a
  skill that has an `UPSTREAM.md` without adding the change there.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |
| Reader check | `grep -rn "findings.md" skills/improve` | see step 4 |

## Scope

**In scope**: `skills/improve/SKILL.md`, `skills/improve/references/plan-template.md`,
`skills/improve/UPSTREAM.md`.

**Out of scope**:
- `skills/improve/references/audit-playbook.md`: its rule against opening flagged lines stays.
- `docs/improve.md`: its tables are generated; plan 027 owns them.
- `template/overwrites/improve/OVERWRITES.md`: its `Find:` texts must keep matching. Before each
  edit, check that the edited sentence is not a `Find:` text there (`grep -n` the sentence).

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Read the settled findings in Recon

In `SKILL.md`, Phase 1, add a bullet after line 33: "- If `plans/README.md` exists, read it now:
its plans and its "Findings considered and rejected" section are settled. Give that list to every
audit subagent as findings not to report again." In Phase 2's list of what each subagent prompt
must include (lines 47-53), add: "- the settled findings from Recon, if any."

**Verify**: `grep -c "settled" skills/improve/SKILL.md` → at least `2`.

### Step 2: Read only the playbook sections the main agent uses

In `SKILL.md:43`, replace "A full audit reads them all." with "When subagents audit the
categories, each reads its own sections; you read only those two and the sections of categories
you audit yourself."

**Verify**: `grep -c "A full audit reads them all" skills/improve/SKILL.md` → `0`.

### Step 3: Let vetting follow the playbook for secrets

In `SKILL.md:73`, after "open the cited code yourself and confirm it." add: "A secret-scanner hit
is the exception: vet it by its rule, file and line, and never open the line, as the playbook's
Security section says." In `SKILL.md:96`, after "open every cited file yourself" add "(except a
line a secret scanner flagged)".

**Verify**: `grep -c "never open the line" skills/improve/SKILL.md` → `1`.

### Step 4: Choose the folder first, and give `findings.md` a reader

1. Move the folder choice before the first write: at the start of Phase 3 (before line 71), add
   "Choose the folder now, as Phase 4 says: `plans/`, or `advisor-plans/` when `plans/` exists
   for an unrelated purpose. Every file below goes there." In line 71, change
   "`plans/findings.md`" to "`findings.md` in that folder, as the table below, followed by the
   verified build and test commands and the list of what was not audited".
2. Add a resume rule to Phase 1, after the bullet from step 1: "- If `findings.md` exists and no
   plan was written from it yet, offer to continue from the selection instead of auditing again."

**Verify**: `grep -c "findings.md" skills/improve/SKILL.md` → at least `2`, and one of the matches
is in Phase 1.

### Step 5: Fix three small leftovers

1. `SKILL.md:60`: change "≤8 concurrent, one per category" to "≤8 concurrent, one per category
   or cluster of related categories".
2. `SKILL.md:115`: change "`quick` / `deep`" to "`quick` / `standard` / `deep`".
3. `plan-template.md:42`: delete the line "- **Issue**: <GitHub issue URL — only when published via
   `--issues`; omit otherwise>".

**Verify**: `grep -c "\-\-issues" skills/improve/references/plan-template.md` → `0`;
`grep -c "quick\` / \`standard\` / \`deep" skills/improve/SKILL.md` → `1`.

### Step 6: Record the local changes

Add one line per step to the local-changes list in `skills/improve/UPSTREAM.md`, in its style:
Recon reads the settled findings; the main agent reads only its playbook sections; vetting skips
secret-scanner lines; the folder is chosen before `findings.md`, which a later run resumes from;
the three leftovers.

**Verify**: `git diff --stat -- skills/improve/UPSTREAM.md` shows added lines.

### Step 7: Gate and text review

Run the gate. Give a fresh agent on the Mechanical tier the diff and these criteria: no working
step of the audit was removed; every new sentence names a section or file that exists; no
overwrite `Find:` text in `template/overwrites/improve/OVERWRITES.md` stopped matching.

**Verify**: `PASS npm-test`; `node --test test/overwrites.test.mjs` → `# fail 0`; the review lists
nothing blocking.

## Test plan

No new test: the change is text. `test/overwrites.test.mjs` checks that every seeded `Find:` text
still appears once; `test/skill-links.test.mjs` checks the links.

## Done criteria

- [ ] Steps 1 to 5 checks print the expected counts
- [ ] `skills/improve/UPSTREAM.md` lists the changes
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift).
- An edited sentence is a `Find:` text in `template/overwrites/improve/OVERWRITES.md`.
- `node scripts/session-cost.mjs` shows a profile over its budget (the description must not grow).

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- An upstream update of `improve` must keep these changes; `UPSTREAM.md` is the list to re-apply.
- Seed-only files: none. Consumers get the skill on `update`.
