# Plan 040: Measure the harness before and after plans 036 to 039

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. This plan runs twice: steps 1 to 4 in wave 0, and
> steps 5 to 8 in wave 3. It runs alone in each of those waves, so it may edit
> `plans/README.md`, but only the parts step 4 and step 8 name.
>
> **Drift check (run first)**: `git diff --stat 8477a63..HEAD -- AGENTS.md template/AGENTS.md skills/scope skills/explore skills/improve skills/correct skills/drive`
> In wave 0 the output must be empty: the baseline is the harness at the planned commit. In wave 3
> it shows the changes of plans 036 to 039, which is what this plan measures.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 High (Claude Code) · review: Haiku 5.5 (Claude Code)
- **Estimate**: 1 / 2 / 4 % of the Max 5x 5-hour window for each of the two audits, 2 / 4 / 8 in all, review and coordination included. Basis: a 2 / 4 / 7 guess per audit scaled by 0.6, the measured ratio of window points used to the likely guess over waves 1 to 4 of plans 026 to 035 (`plans/README.md:121-124`). The audits are a new kind of work with no sample, so the guess part is wide. `calibration advise` was not run while writing this plan, because it needed an approval this session could not get. Run time 5 to 20 min per audit (guess: no executor in the earlier waves ran an audit).
- **Risk**: LOW — this plan reads the harness and writes only its own file and the index.
- **Depends on**: none for steps 1 to 4. Steps 5 to 8 read the changes of plans 036, 037, 038 and 039, and start only when all four are DONE.
- **Category**: direction
- **Planned at**: commit `8477a63`, 2026-12-10

## Goal

Measure the harness once before plans 036, 037 and 039 change it, and once after plan 038. The
harness here means the rules and skills that shape every session in a project: `AGENTS.md` and the
five skills this repository writes itself, `/scope`, `/explore`, `/improve`, `/correct` and
`/drive`. Record what two audit commands find each time, compare the two, and turn each finding
that remains into a row in `plans/README.md`.

## Why this matters

An article on agent harnesses, published on 2026-12-08, advises measuring every change to the
harness, because a rule that seems careful can cost more than it returns. In its illustrative
support-desk test, the two audit commands it describes, harness-audit and prompt-audit in the
claude-api skill, cut the cost by about 23 %. Plans 036 to 039 change the always-loaded rules, the
handoff and `/improve`, based on usage signals and that article. Without a before and an after,
nobody can tell whether those changes helped, made no difference, or moved the cost elsewhere.

Two further changes are kept back until this plan has measured the first four:

- **A fresh review at every stage boundary in `/scope`.** Fresh reviews found blocking problems in
  7 of the 10 plans 026 to 035 after their own tests had passed (the wave results at
  `plans/README.md:85-127`), so one fresh review per unit of work stays. A review per stage would add
  the kind of cost the article measured for a reviewer on every tool call.
- **Goal-first plans for Opus executors.** Plans 036 to 040 already lead with the goal, the reason
  and the Done criteria. Whether the template itself should change waits for this plan's second
  audit.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [x] `grep -c "^## Baseline audit" plans/040-measure-the-harness.md` → `1` (2026-12-10)
- [ ] `grep -c "^## Second audit" plans/040-measure-the-harness.md` → `1`
- [ ] `grep -c "^## Comparison" plans/040-measure-the-harness.md` → `1`
- [x] `grep -c "^## Harness audit findings" plans/README.md` → `1` (2026-12-10)
- [ ] `grep -c "^| H" plans/README.md` → the number of open findings that the Comparison section reports
- [ ] `node --test test/generic.test.mjs` → `# fail 0`
- [ ] `head -1 "$TMPDIR/plan-040/review.txt"` → `BLOCKING: 0`
- [ ] `git status --short` → only `plans/040-measure-the-harness.md` and `plans/README.md` changed by this plan

## Baseline audit, 2026-12-10

Both audits found 19 problems: 12 in how the harness runs work, and 7 in how its text is written.
Eight are already covered by a planned step of plans 036 to 039, and seven became new steps in
those plans. The other four are cases where the audit does not fit this harness. No audited file was edited: each audit's proposed diff is the plan step named in the
Outcome column.

### How the audits ran

- **Invocation.** The claude-api skill offers both audits as sub-commands: `/claude-api
  harness-audit` and `/claude-api prompt-audit`. Each one reads its guide in the skill,
  `shared/harness-audit.md` or `shared/prompt-audit.md`, and follows its steps in order. Neither
  asks questions. Each takes its scope and target model from the request, states them at the top
  of its report, and ends with a report and a proposed diff.
- **Tree.** Commit `8477a63`. The drift check printed nothing; only plan files had changed since.
- **Scope.** `AGENTS.md` and its source `template/AGENTS.md`; the user-level rules file, read only;
  the `SKILL.md` of each skill in the `core` profile (`node bin/cli.mjs list`); and
  `skills/scope/references/estimates.md`, `handoff.md` and `prompts.md`.
- **Target model.** Opus 5.5, the model that ran both audits. The request named no model, and no
  audited skill pins its own. The Opus 5.5 section of the skill's migration guide builds on the
  Opus 5 behaviour notes, so those notes count too.
- **Not audited.** The `SKILL.md` of `karpathy/karpathy-guidelines` is not in this repository:
  `init` installs it from its source, and only its description size is kept here
  (`data/skill-descriptions.json:108-111`). Env, credential and key files, coding agents' settings
  files and MCP server entries were not audited, and any search match in them was discarded, so
  check any setting or model ID kept only there.
- **No git history.** Both guides allow only a fixed set of git commands, run with hooks turned
  off. This session could not get approval to run them, although the safety checks on `.git`
  passed. So the origin of each rule comes from the plan files and `plans/README.md`. Where they
  say nothing, the origin is "unknown", and the harness audit then rates the finding Low.
- **Not applicable.** Group 4 of the prompt audit covers the code that builds API requests. No
  audited file builds one.
- **Nothing was run.** This audit did not run your code or prompts, so it has not measured what any
  change does on your project. Test each change before you rely on it. The second audit after
  wave 2, and the usage tool, are that test here.

### Measured context

`node scripts/session-cost.mjs`, which counts 3 characters as one token:

```
core: 5828 tokens (5163 AGENTS.md, 310 routing, 355 descriptions; 7 skills, 3 listed)
web: 6504 tokens (5163 AGENTS.md, 450 routing, 891 descriptions; 22 skills, 11 listed)
motion: 6665 tokens (5163 AGENTS.md, 451 routing, 1051 descriptions; 35 skills, 12 listed)
cli: 5827 tokens (5163 AGENTS.md, 309 routing, 355 descriptions; 7 skills, 3 listed)
mobile: 6139 tokens (5163 AGENTS.md, 335 routing, 641 descriptions; 9 skills, 5 listed)
swift: 6018 tokens (5163 AGENTS.md, 335 routing, 520 descriptions; 8 skills, 4 listed)
```

Word counts (`wc -w`): `AGENTS.md` 2,921; `skills/scope/SKILL.md` 2,575; `estimates.md` 2,210;
`handoff.md` 362; `prompts.md` 392; `skills/explore/SKILL.md` 1,236; `skills/improve/SKILL.md`
2,388; `skills/correct/SKILL.md` 905; `skills/drive/SKILL.md` 1,396;
`skills/plain-english/SKILL.md` 986; 15,371 in all.

The usage tool's 7-day shares, read on 2026-12-10: 63 % of usage in sessions that should have
started fresh after a task switch; 40 % in sessions active over 8 or more hours; 25 % with a
consumer project's 10,000-token rules file; 24 % in general-purpose helper agents whose model
nobody chose. Fresh reviews found blocking problems in 7 of the 10 plans 026 to 035 after their
own tests had passed. Time estimates were 8 to 70 times too long for unattended executors.

### Harness audit findings

The harness audit asks of each rule: could the model now do this on its own? Its categories are
its own groups. H1 is a guard the model no longer needs, H2 a per-model setting, H3 a mechanic that
breaks on newer models, H4 a problem on any model, and "Worth adding" a missing piece. Confidence
is the audit's own rating. Severity is how much the problem costs this harness.

| # | File:line | What is wrong | Category | Confidence | Severity | Outcome |
|---|---|---|---|---|---|---|
| B1 | `AGENTS.md:93` (`template/AGENTS.md:69`) | "Fan reading and searching out to fresh agents in parallel" tells every session to start helpers, and names no model. A helper left on the default runs on the session's own model: 24 % of usage. | H2 Delegation | High: the target's notes say the model delegates readily and that lines pushing delegation should go | High | (a) plan 036, step 2 |
| B2 | `skills/scope/references/prompts.md:13-16` | Every printed prompt starts its work inside a subagent, whatever the size of the work. | H2 Delegation | High | Medium | (a) plan 036, step 5 |
| B3 | `skills/improve/SKILL.md:47-56` | "For repos of any real size, fan out" is a standing order, while the table at `:58-66` gives the default `quick` level 0 to 1 subagents. The brief names no model or effort, so audit helpers run on the session's own model. | H2 Delegation | Medium | Medium | (b) plan 039, new step 4 |
| B4 | `skills/scope/references/handoff.md:43-44` | The handoff's second pass asks the same model what it left out, with no criterion to check against. | H2 Verification | High: the target's notes call self-check lines a trap | Medium | (a) plan 039, step 2 |
| B5 | `AGENTS.md:131` (`template/AGENTS.md:106`); `skills/improve/SKILL.md:125` | A fresh agent reviews every change that alters behaviour, and `review-plan` has a fresh subagent read a plan with no other context. The audit's reviewer row would remove a reviewer added for accuracy. | H1 Reviewer on every step | n/a | n/a | (d) |
| B6 | `AGENTS.md:93` (`template/AGENTS.md:69`) | A session moves to a fresh one past about 150k tokens or half the context window, and plan 036 adds an hours limit. The audit reads this as a guard against a model that gets worse as its context fills, and points to compaction instead. | H1 Context resets | Low: origin unknown | Low | (d) |
| B7 | `skills/scope/SKILL.md:248-249` | The `/scope` session always runs at the strongest tier and high effort, which is the Deep planner, Fable 5.2 High (`skills/scope/references/estimates.md:44`). No effort test for this role is recorded. The target's notes say to start at medium and keep higher levels for measured gains. | H3 Effort set once, a value to measure | Low: origin unknown | Medium | (b) plan 038, new step 6 |
| B8 | `skills/scope/references/estimates.md:136-139` | The time left is scaled by one factor that comes from interactive stages. Unattended executors ran 8 to 70 times faster than their estimates (`plans/README.md:85-125`). | H3 Limits sized for another kind of run | Medium | Medium | (a) plan 038, steps 4 and 5, by deferral: STAGE REPORTS takes its factor from `advise`, which plan 038 changes |
| B9 | `skills/scope/SKILL.md:36-41` | Unattended runs get two liveness checks, about one minute and a few minutes after launch. The audit reads fixed-time checks as polling where a completion notice would do. | H3 Fire, then poll (start a job, then check it at fixed times) | Low | Low | (d) |
| B10 | `template/AGENTS.md:142` (`AGENTS.md:168`) | Unattended executors have no place to report a rule that was unclear, clashed with another, or cost a step. | Worth adding: a way to report a broken task | Medium | Low | (a) plan 036, step 3 |
| B11 | `scripts/session-cost.mjs:17`, `:54` | The cost measure reads only the template and the skill descriptions. A consumer project's own rules, about 10,000 tokens in 25 % of usage, load on every request, and nothing measures them. | H1 Large context sent on every request | Medium | High | (a) plan 037, steps 2 to 4 |
| B12 | `skills/explore/SKILL.md:43-46` | Without a cap from the author, every exploration gets the same budget, a third of the usable budget. The audit asks for a budget sized from measured runs, not one default for every task. | H3 Budget shown to the model, a value to measure | Low: origin unknown | Low | (b) plan 038, new step 7 |

### Prompt audit findings

The prompt audit asks of each line: is it written for an older model, outgrown by the repository,
or in conflict with another line? Group 1a is pressure language, such as capitals and bold "Never",
and Group 2 covers instruction files: duplicates, conflicts and stale facts. "Re-baseline" means a
line that the target's own behaviour notes say to change.

| # | File:line | What is wrong | Category | Confidence | Severity | Outcome |
|---|---|---|---|---|---|---|
| B13 | `skills/improve/SKILL.md:3`, `:18`, `:19`, `:21`, `:49` | Capitals (WHOLE, FILES, ONLY, NOT) and a bold "Never" or "always" with no reason. Current models give such words more weight than the rule needs. | 1a Pressure language | Medium | Low | (a) plan 039, step 3 |
| B14 | `skills/scope/SKILL.md:3` | "Use ONLY" and "Do NOT use" in the description. The skill sets `disable-model-invocation: true` (`:4`), so the emphasis does not even help it get picked. | 1a Pressure language | Medium | Low | (b) plan 039, step 3, item 6 |
| B15 | `skills/explore/SKILL.md:3` | The same capitals, in a skill that also sets `disable-model-invocation: true` (`:4`). | 1a Pressure language | Medium | Low | (b) plan 039, new step 5 |
| B16 | `template/AGENTS.md:48` (`AGENTS.md:70`) | The search-order sentence repeats `skills/scope/references/estimates.md:113-115` in other words, and the two copies already differ. | 2 Duplicated information | Medium | Low | (a) plan 036, step 3 |
| B17 | `template/AGENTS.md:183` (`AGENTS.md:209`) | "A review lists only what would block the merge" is a severity filter. The target's notes say the model follows such a filter literally and finds fewer real problems, and advise reporting everything, then filtering. Fresh reviews are this harness's main check. | Re-baseline | Medium | Medium | (b) plan 036, step 3 |
| B18 | `skills/improve/SKILL.md:66` | The `quick` level presents only the top ~6 high-confidence findings: the same kind of filter. | Re-baseline | Low | Low | (d) |
| B19 | `AGENTS.md:93`; `skills/scope/SKILL.md:226-228` | Two sizes for the same move to a fresh session: about 150k tokens in Long runs, and half the context window in `/scope` when no usage reading exists. On a 1M window that is 150k against 500k, although `skills/scope/SKILL.md:148-150` follows Long runs. | 2 Instructions that contradict each other | Low: it may be a deliberate exception | Low | (b) plan 038, new step 8 and Decision 2 |

The user-level rules file has no finding. Its git and Writing rules repeat `AGENTS.md`, but the
copies agree, and the file defers to a stricter project file in its lines 3-4. The prompt audit
keeps agreeing copies. Whether they are worth about 400 tokens on every request was Decision 2 of
plan 036: the author keeps only a short pointer there.

### Counts by category

The second audit, after wave 2, compares against these counts.

| Audit | Category | Findings |
|---|---|---|
| Harness | H1 Guards the model no longer needs | 3 (B5, B6, B11) |
| Harness | H2 Delegation | 3 (B1, B2, B3) |
| Harness | H2 Verification | 1 (B4) |
| Harness | H3 Mechanics that break on newer models | 4 (B7, B8, B9, B12) |
| Harness | H4 Problems on any model | 0 |
| Harness | Worth adding | 1 (B10) |
| Prompt | 1a Pressure language | 3 (B13, B14, B15) |
| Prompt | 1b to 1g Scaffolds, over-specification, fossils | 0 |
| Prompt | 2 Instruction files | 2 (B16, B19) |
| Prompt | 3 Tool descriptions | 0 |
| Prompt | 4 Request settings | not applicable |
| Prompt | Re-baseline from the target's notes | 2 (B17, B18) |

Harness audit: 12. Prompt audit: 7. By outcome: (a) 8, (b) 7, (c) 0, (d) 4.

### Planned after the baseline

On 2026-12-10 the four findings that no plan held became steps. Each new step has a Done check
that prints a count, and the file joined that plan's In-scope list. Plans in one wave still share
no file: wave 1 is 036, 037 and 039, and wave 2 is 038.

- **B15, the capitals in `/explore`'s description:** plan 039, step 5, under its Decision 1, which
  settled the same question for `/improve` and `/scope`. It edits `skills/explore/SKILL.md:3`.
- **B7, the effort of the `/scope` session:** plan 038, step 6. It points
  `skills/scope/SKILL.md:248-249` at the effort table instead of a fixed "high effort". The
  measurement of high against medium effort stays for a later plan, as 038's Maintenance notes say.
- **B12, the default budget of `/explore`:** plan 038, step 7. It sizes the budget at
  `skills/explore/SKILL.md:43-46` from the log's measured costs, with a third of the usable budget
  as the fallback and the upper limit.
- **B19, the two sizes for a fresh session:** plan 038, step 8, with a new Decision 2 for the
  author. It goes to wave 2 because its two options edit files that two different wave 1 plans own:
  `skills/scope/SKILL.md` (039) and `template/AGENTS.md` (036).

### Where the audit does not fit this harness

- **B5.** The review runs once, on the finished change, against written criteria, which the audit
  keeps. It also has a measured gain: it found blocking problems in 7 of the 10 plans 026 to 035
  after their own tests had passed (`plans/README.md:165-167`).
- **B6.** The rule exists for cost, not because the model gets worse. A long context is re-read on
  every call (`AGENTS.md:93`), and a session that comes back after an idle gap longer than the
  prompt cache lasts (the store that makes re-read context cheap, for a few minutes) pays full price to read its whole context again. The usage tool's 63 % and 40 % shares are
  the measurement the audit asks for. Compaction belongs to the tool and is not set here.
- **B9.** The checks exist to catch a stalled run, which never sends a completion notice, as
  plan 023 found. Two checks per run cost little.
- **B18.** `quick` is the cheap pass on purpose; `standard` and `deep` present the full table
  (`skills/improve/SKILL.md:58-66`). The author chooses how complete the audit is by choosing the
  level.

## Decision for the author

Record the answer here, with the date, before step 7.

**Decided by the author on 2026-12-10**
- Decision 1: a regression is recorded as an open finding row, and the change stays in place until a plan fixes it.

1. **What happens when the second audit finds something worse than the baseline?** "Worse" means a finding that the baseline did not have, in a file that plans 036 to 039
   changed.
   - **Record it as an open finding row, and leave the change in place until a plan fixes it
     (recommended)** — pro: keeps what the other changes gained, and the row makes the problem
     visible. Con: the regression stays live until someone plans the fix.
   - **Name the plan that caused it, for the author to undo before 040 closes** — pro: nothing worse
     than the baseline stays in place. Con: undoing a whole plan to fix one finding also drops what
     that plan gained.

## Current state

- The harness files to audit, each by path:
  - `AGENTS.md` (226 lines at the planned commit), which carries the policy sections from
    `template/AGENTS.md` (194 lines) and the routing block.
  - `skills/scope/SKILL.md` and `skills/scope/references/` (`estimates.md`, `handoff.md`,
    `prompts.md`).
  - `skills/explore/SKILL.md`, `skills/improve/SKILL.md`, `skills/correct/SKILL.md`,
    `skills/drive/SKILL.md`, each with its `references/` folder where it has one.
- `.agents/skills/` links to these working copies, so a skill run in this repository is the
  version being edited (`AGENTS.md:3-6`).
- `node scripts/session-cost.mjs` prints the always-loaded tokens of each profile, at 3 characters
  per token (`scripts/session-cost.mjs:11`). `test/session-cost.test.mjs:15-22` holds the budgets;
  `core` is 5,840.
- The audit commands: harness-audit and prompt-audit, which the claude-api skill offers in Claude
  Code. Their exact invocation was not checked when this plan was written: the skill could not be
  loaded in that session without an approval. Step 1 confirms it.
- `plans/README.md` holds the index. "Schedule for plans 036 to 040" sets the waves; "Older plans
  without a number" follows it. Step 4 adds a section between the two.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines |
| Word counts | `wc -w AGENTS.md skills/scope/SKILL.md skills/scope/references/*.md skills/explore/SKILL.md skills/improve/SKILL.md skills/correct/SKILL.md skills/drive/SKILL.md` | one line per file and a total |
| Name check | `node --test test/generic.test.mjs` | `# fail 0` |

## Suggested executor toolkit

- The claude-api skill, for its harness-audit and prompt-audit commands. Read the skill's own
  instructions for them before step 2, and use the invocation it gives.

## Scope

**In scope**: `plans/040-measure-the-harness.md` (this file: the Baseline audit, Second audit and
Comparison sections, and the Decision record), `plans/README.md` (the new "Harness audit findings"
section and this plan's row only).

**Out of scope**:
- Every audited file. This plan measures; it fixes nothing. A finding becomes a row, and a later
  plan fixes it.
- Other rows of `plans/README.md`: the coordinating session, the one that starts each wave's executors and reviews their work, keeps them.
- The two kept-back changes named in Why this matters: they become plans only after the
  Comparison section is written.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with
  `plans/040-measure-the-harness.md` and `plans/README.md` in `git add`.

## Steps

### Step 1: Confirm the audit commands exist (wave 0) — done 2026-12-10

Load the claude-api skill and find harness-audit and prompt-audit in its instructions. Note the
exact invocation and what each takes as input.

**Verify**: both commands are named in the skill's instructions; write their invocation into the
Baseline audit section of this file.

### Step 2: Run the baseline audits (wave 0) — done 2026-12-10

Before plans 036, 037 and 039 start, and on the tree at commit `8477a63`:

1. Run `node scripts/session-cost.mjs` and the word-count command; keep both outputs.
2. Run harness-audit on `AGENTS.md` and the five skill folders listed in Current state.
3. Run prompt-audit on the same files.

**Verify**: the drift check prints nothing; each audit finished and printed its findings.

### Step 3: Record the baseline (wave 0) — done 2026-12-10

Done as "Baseline audit, 2026-12-10" above, placed before the decision section at the author's
request rather than at the end of this file.

Add a section `## Baseline audit` at the end of this file, with the date, the invocations, the
session-cost lines and the word counts. Then one table, one row per finding:

| # | Audit | File:line | Finding | Cost or risk the audit gives |
|---|---|---|---|---|

Number the findings B1, B2 and so on. Check each `File:line` yourself and correct it where the
audit was wrong; a finding with no line names the file.

**Verify**: `grep -c "^## Baseline audit" plans/040-measure-the-harness.md` → `1`.

### Step 4: Open the findings section, then stop (wave 0) — done 2026-12-10

In `plans/README.md`, add a section `## Harness audit findings` directly before "Older plans
without a number", with one sentence saying plan 040 keeps it, and this table, still empty:

| # | Finding | File:line | First seen | Status |
|---|---|---|---|---|

Set this plan's row to `IN PROGRESS, steps 1–4 verified`.

**STOP here.** Wave 0 ends. Resume at step 5 only when plans 036, 037, 038 and 039 are DONE.

**Verify**: `grep -c "^## Harness audit findings" plans/README.md` → `1`.

### Step 5: Run the second audits (wave 3)

Confirm `grep -cE "^\| 03[6-9] .*\| DONE \|$" plans/README.md` prints `4`. Then repeat step 2
items 1 to 3 on the current tree, with the same invocations.

**Verify**: each audit finished and printed its findings.

### Step 6: Record the second audit (wave 3)

Add `## Second audit` after the baseline section, in the same form, numbering findings A1, A2 and
so on.

**Verify**: `grep -c "^## Second audit" plans/040-measure-the-harness.md` → `1`.

### Step 7: Compare (wave 3)

Add `## Comparison` after it, with:

- The session-cost lines and word counts, before and after, with the change for each.
- One table that matches each baseline finding to a second-audit finding, or marks it gone, and
  lists each second-audit finding with no baseline match as new:
  `| Baseline | Second | Status: gone, still open, or new | Plan that changed it |`.
- For each kept-back change in Why this matters, one sentence: whether the second audit supports
  making it a plan now, and why.
- New findings in files that plans 036 to 039 changed: each is marked new and becomes an open row
  in step 8, and the change that caused it stays in place, as Decision 1 records.

**Verify**: `grep -c "^## Comparison" plans/040-measure-the-harness.md` → `1`.

### Step 8: Turn each open finding into a row (wave 3)

For every finding marked still open or new in the Comparison, add one row to the "Harness audit
findings" table in `plans/README.md`, numbered H1, H2 and so on, with status `open`. Set this
plan's row to `DONE`.

**Verify**: `grep -c "^| H" plans/README.md` equals the count of open and new findings in the
Comparison.

### Step 9: Fresh review

The coordinating session gives a fresh agent on Haiku 5.5 the diff of `plans/040-measure-the-harness.md`
and `plans/README.md` and these criteria, never the executor's report:

- Every `File:line` in the three sections points at the line it describes. The reviewer opens each.
- Every open or new finding in the Comparison has exactly one H row, and no H row lacks a finding.
- No consumer project, person or website is named (`node --test test/generic.test.mjs`).

The reviewer writes its verdict to `$TMPDIR/plan-040/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-040/review.txt"` → `BLOCKING: 0`.

## Test plan

No new test: this plan writes records, not code. The checks that could fail are the `grep` counts
in Done criteria, which fail if a section or a row is missing, and `test/generic.test.mjs`, which
fails if a record names a consumer project or a home path. The always-loaded budget is measured,
not changed: step 2 and step 5 run `node scripts/session-cost.mjs`, and
`node --test test/session-cost.test.mjs` must still print `# fail 0` after wave 3.

## STOP conditions

- Step 1 finds no harness-audit or prompt-audit in the claude-api skill. Report what the skill
  offers instead; do not improvise an audit.
- In wave 0, the drift check prints any change: the baseline would not be a baseline.
- In wave 3, fewer than four of plans 036 to 039 are DONE.
- An audit asks to change an audited file. This plan records; it does not fix.
- The named stop after step 4.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. After wave 3,
give the before and after session cost of the `core` profile, and the count of findings gone,
still open and new.

## Maintenance notes

- The two audits become the check for any later change to `AGENTS.md` or the five skills: run
  them before and after, as this plan does, and record the result in that plan.
- The kept-back changes, per-stage review in `/scope` and goal-first plans in the plan template,
  each become a plan only if the Comparison supports it.
- The H rows in `plans/README.md` are the backlog this plan leaves. `/improve` reads that index in
  Recon and treats listed findings as settled, so it will not report them again.
