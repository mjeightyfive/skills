# Plan 001: Cut the tokens the skill set costs before any work starts

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report. Do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 6aceb9b..HEAD -- template/AGENTS.md bin/cli.mjs skills.json skills/plain-english/SKILL.md skills/improve/SKILL.md skills/scope/SKILL.md test/`
> If any of these files changed since this plan was written, compare the
> "Current state" excerpts against the live files before going on. On a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Estimate**: 5 / 9 / 15 % of a 5-hour window on Max 5x, 1 h to 2 h of agent time (guess: no usage-log rows for this kind of work)
- **Risk**: MED. Steps 5 to 8 change policies that consumer repositories receive on `update`.
- **Depends on**: none. Commit the plain-english work that is uncommitted in this tree on 2026-12-03 (`skills/plain-english/`, `test/skim.test.mjs`, `docs/writing.md` and the files around it) before starting.
- **Category**: perf
- **Planned at**: commit `6aceb9b`, 2026-12-03

## Why this matters

Every session in a repository that uses this skill set starts with about 7,900 tokens of instructions. With the user-level `~/.claude/CLAUDE.md` it is about 8,600, all loaded before the agent reads any code. Part of that is for skills and work the session will never touch. Some rules also trigger extra cost on every task: a second agent for any change of more than a few lines, a model and estimate table whenever options are listed, and a full writing skill for routine replies.

The checks the policies exist for are worth their cost. The waste is instruction text loaded where it does not apply, and triggers that are broader than their purpose. After this plan, a test fails when the fixed cost of a profile grows. The fixed cost of the `cli` and `core` profiles falls by about a third. The fresh verifier follows what a change can break rather than its length, and the estimate table appears at set points instead of in every reply that lists options.

## Current state

Measured on 2026-12-03, at 1 token per 4 characters:

| What every session loads | Tokens |
|---|---|
| Policy sections of a consumer's `AGENTS.md`, from `template/AGENTS.md` | about 3,300 |
| Routing block, from `routingBlock()` in `bin/cli.mjs:140-160` | about 1,330, the same for every profile |
| Name and description of each installed skill, web profile (36 skills) | about 3,300 |
| `~/.claude/CLAUDE.md` (user level, outside this repo) | about 700, of which about 200 repeat the Writing policy |

The files involved:

- `template/AGENTS.md`: the policy sections copied into every consumer. Lines to know:
  - `:54` "Whenever work is proposed, handed to another session, or listed as an option, **name the model and the effort level..." (Proposing work: a table of tools, models and estimates for every proposal).
  - `:106` "Watch the window. Before a job of more than a few steps, compare its high estimate with what..." (Long runs: usage is read at each step boundary).
  - `:126` "A check counts only if it could have failed. Most of a task's tokens should go on checking the..."
  - `:137` "- A change longer than a few lines is checked by a fresh agent given the diff and the criteria..."
  - `:142` "- Design or visual work ... otherwise screenshotted at 375, 768 and 1280 px wide, light and dark..."
- `bin/cli.mjs:140-160`, `routingBlock(profileName)`: writes every rule in `MANIFEST.routing` (7 rules) and every entry in `MANIFEST.exclude` (the "Deliberately not installed" list, about 600 tokens) for every profile, whether or not the profile installs the skills named.
- `bin/cli.mjs:320-335`, `list()`: `skills-setup list` already prints the excluded skills with their reasons.
- `bin/cli.mjs:412`: `const profile = arg('--profile', 'web');`. A bare `init` installs the web profile: 36 skills, 13 of them for motion and animation. The `cli` profile has 8.
- `skills.json:49`, `profiles`: `core`, `web` (extends core), `cli`, `mobile`, `swift`.
- `skills/plain-english/SKILL.md:3`: the description ends "Use whenever drafting or reviewing prose". That includes routine replies and status updates, so the skill (about 1,320 tokens) can load for almost any reply. Its Review section (`:103`) also calls `writing-guidelines`, which fetches remote guidelines.
- `skills/improve/SKILL.md:43`: "Audit the codebase across the categories in [references/audit-playbook.md](references/audit-playbook.md) — read it now." The playbook is about 3,400 tokens. A focused audit, such as tests only, needs one category section (about 210 tokens), plus "Finding format" and "Prioritization rubric" (about 420).
- `skills/scope/SKILL.md:35`: "PLAN and CALIBRATION ROWS, references/estimates.md: before estimating, ..." The reference (about 1,070 tokens) is read again at each stage boundary.
- `test/agents-md.test.mjs:306`: "this repository's own AGENTS.md carries the template's policy sections unchanged". This repo's own `AGENTS.md` must be re-synced after any template change.

## Decisions before starting

Steps 5 to 7 change what consumers are told to do. The author answered all four decisions on 2026-12-03, and the steps below follow those answers.

1. **D1. What does a bare `init` install?** Answer: **core**, and it prints the profiles. A web repo passes `--profile web`.
2. **D2. Move the 13 motion skills out of `web` into an opt-in `motion` profile?** Answer: **yes**.
3. **D3. When does a fresh verifier agent check a change?** Answer: quality first, then efficiency.
   - Every change that alters behaviour, alters a check, or matches a `REVIEW.md` trigger gets the fresh agent, whatever its size. One changed line of logic counts. Today such a line can skip review because it is not "longer than a few lines".
   - A mechanical change skips the fresh agent only when a check that could fail covers it. Mechanical means a rename, a file move, formatting, generated output or a text edit. The report names the check that covered it.
   - When it is unclear which kind a change is, it gets the fresh agent.
4. **D4. When must a reply carry the model and estimate table?** Answer, from the author's list plus two additions marked "added":
   - at the start of a chat, before the first task of more than a few steps;
   - when the scope changes enough to move the estimate: the high estimate moves by a third or more, or the work no longer fits the window;
   - when what is left of the window reaches the handoff reserve;
   - when work moves to another session or tool;
   - added: when another tool or model is recommended because a usage limit is near;
   - when the author asks for an estimate or a plan;
   - added: in every plan file's Status, as today.

   Elsewhere, a recommendation names only its tier: Deep, Standard or Mechanical.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| The gate (every fast check) | `npm test` | exit 0, all tests pass |
| The new cost report | `node scripts/session-cost.mjs` | one line per profile with its token count |
| Routing for a profile | `node -e "import('./bin/cli.mjs').then(m => console.log(m.routingBlock('cli')))"` | the generated block |

Importing `bin/cli.mjs` must not run the CLI. If it does, read how `test/agents-md.test.mjs` imports `routingBlock` and copy that.

## Scope

**In scope:**
- `scripts/session-cost.mjs` (create), `test/session-cost.test.mjs` (create)
- `bin/cli.mjs` (`routingBlock`, and the default profile only if D1 says so)
- `skills.json` (profiles, only if D2 says so)
- `skills/plain-english/SKILL.md` (description only)
- `skills/improve/SKILL.md` (the read instruction at `:43`)
- `skills/scope/SKILL.md` (the estimates reference line)
- `template/AGENTS.md` (only the lines D3 and D4 name, plus `:106`, `:126` and `:142`) and this repo's own `AGENTS.md`, re-synced
- `test/agents-md.test.mjs` and other tests, only where an assertion names text this plan changes
- `docs/agents.md` and `README.md`, where they describe what changed

**Out of scope:**
- `~/.claude/CLAUDE.md` and any other user-level file. Report the repeated Writing text under Needs you.
- Any consumer repository. Consumers get the change through `update`, which the author runs.
- Skills with an `UPSTREAM.md`. If a step needs one changed, add the change to that file's local-changes list, or STOP.
- Removing any check, test or review rule. This plan narrows when rules trigger. It never deletes a check.

## Git workflow

- Do not create or switch branches.
- Do not commit. At the end, print one `git add` of the changed in-scope paths, explicit paths only, and one `git commit`. Take the message style from `git log`. Add no attribution of any kind.
- Do not push.

## Steps

### Step 1: Measure the fixed cost, and make it a check

Create `scripts/session-cost.mjs`. It exports `sessionCost(profile)`, which returns `{ policy, routing, descriptions, skills, total }` in tokens (characters / 4, rounded):
- `policy`: the policy sections that `parsePolicySections()` (from `bin/agents-md.mjs`) reads from `template/AGENTS.md`, joined.
- `routing`: `routingBlock(profile)`.
- `descriptions`: the `name` and `description` front matter of each skill in the profile that lives in this repo under `skills/`. Count third-party skills in `skills`, but do not try to measure them.
- `skills`: the number of skills the profile resolves to (`resolveProfile`).
Run as a script, it prints one line per profile.

Create `test/session-cost.test.mjs`, with one test per profile that asserts `total` is at or below a budget. Set each budget to today's measured value, rounded up to the next 50.

**Verify**: `node scripts/session-cost.mjs` prints all five profiles. Set one budget 100 below its value: `npm test` fails and names that profile. Put it back: `npm test` passes. Record the five totals in the report as the "before" numbers.

### Step 2: Route only what is installed

In `routingBlock()`:
- Write a routing rule only when the profile installs the skill that rule names as its owner. Find how a rule names its owner in `MANIFEST.routing` (`rule.owner` is a source; read the entries in `skills.json` to find the skill each rule is about). If a rule's skill cannot be told from the manifest, keep the rule and note it under Found.
- Replace the "Deliberately not installed" list with one line: "Skills left out on purpose, with the reason for each: run `skills-setup list`."

**Verify**: `npm test` passes after updating any assertion in `test/agents-md.test.mjs` that quotes the old block; name each one under Changed. The routing for `cli` names no skill the `cli` profile lacks. Leave the budgets at the step 1 values: steps 3 and 7 add wording the author asked for, so the budgets are tightened once, in step 9.

Steps 1 and 2 were verified on 2026-12-03, with these totals:

| Profile | Step 1 | After step 2 |
|---|---:|---:|
| core | 5,058 | 4,339 |
| web | 5,058 | 4,477 |
| cli | 5,057 | 4,339 |
| mobile | 5,058 | 4,340 |
| swift | 5,058 | 4,340 |

That first run lowered the budgets after step 2, which made step 3 fail. Before step 3, set every budget in `test/session-cost.test.mjs` back to 5,100, the step 1 value rounded up to the next 50. This restores the plan's baseline rather than loosening a committed check; name it under Changed.

### Step 3: Trigger plain-english for documents, not every reply

Change only the last sentence of the description in `skills/plain-english/SKILL.md:3`.

- Old: "Use whenever drafting or reviewing prose, or for /plain-english."
- New: "Use when drafting or reviewing a page, note, doc, README, plan or commit message, or for /plain-english. The Writing policy in AGENTS.md covers replies."

**Verify**: `grep -n 'Use whenever' skills/plain-english/SKILL.md` prints nothing. `npm test` passes.

### Step 4: Read only the audit and estimate text a run needs

- In `skills/improve/SKILL.md:43`, replace "read it now" with: "read its 'Finding format' and 'Prioritization rubric' sections now, and the section for each category in scope. A full audit reads them all."
- In `skills/scope/SKILL.md`, make the `references/estimates.md` line say to read it once per session, before the first estimate, and to use the output of `node bin/cli.mjs calibration` after that.

**Verify**: `grep -n 'read it now' skills/improve/SKILL.md` prints nothing. `npm test` passes.

### Step 5: Default profile (only if D1 is "core")

In `bin/cli.mjs:412`, change the default from `'web'` to `'core'`. When `init` runs without `--profile`, print one line that lists the profiles and their descriptions from `skills.json`. Update `README.md` and `docs/agents.md` where they say a bare `init` installs web.

**Verify**: `npm test` passes. In a temporary directory, `node <this repo>/bin/cli.mjs init` installs the core skills only and prints the profile line. Delete the temporary directory afterwards.

### Step 6: A motion profile (only if D2 is "Yes")

In `skills.json`, move the 13 motion and animation skills from `web` to a new profile `motion`. The new profile extends `web`, with the description "Web projects with animation and motion work." Keep every skill in some profile or in `exclude`. The drift check at `bin/cli.mjs:308` must still pass.

**Verify**: `npm test` passes. `node scripts/session-cost.mjs` shows `web` lower and `motion` about equal to the old `web`. Leave the budgets for step 9, and add a `motion` budget of 5,100.

### Step 7: Set the verifier trigger and the table points (D3 and D4)

Edit only the lines named, with this wording.

D3. In `template/AGENTS.md:137`, replace the first sentence, "A change longer than a few lines is checked by a fresh agent given the diff and the criteria, never the worker's conclusion.", with:

> A change that alters behaviour, alters a check, or matches a `REVIEW.md` trigger is checked by a fresh agent given the diff and the criteria, never the worker's conclusion, whatever its size: one changed line of logic counts. A mechanical change, such as a rename, a file move, formatting, generated output or a text edit, skips the fresh agent only when a check that could fail covers it, and the report names that check. When unsure, use the fresh agent.

Keep the rest of the bullet as it is.

D4. In the Proposing work section, replace the first paragraph (`:54-57`, from "Whenever work is proposed" to "not the exception.") and the line "More than one task means a table before the first prompt:" with:

> Name the model and the effort level in every tool, not just the one you are in, with an estimate, at these points:
>
> - at the start of a chat, before the first task of more than a few steps;
> - when the scope changes enough to move the estimate: the high estimate moves by a third or more, or the work no longer fits the window;
> - when what is left of the window reaches the handoff reserve;
> - when work moves to another session or tool, or another tool or model is recommended because a usage limit is near;
> - when the author asks for an estimate or a plan, and in every plan file's Status.
>
> Elsewhere, a recommendation names only its tier: Deep, Standard or Mechanical. When the table is due, it covers every tool, because work often moves between tools.
>
> More than one task means one row per task:

Keep the table, the tier table, the estimate rules and the single-task line as they are.

Then re-sync this repo's own `AGENTS.md`:

```bash
node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs';
import { parsePolicySections, syncAgentsMd } from './bin/agents-md.mjs';
import { routingBlock } from './bin/cli.mjs';
const sections = parsePolicySections(readFileSync('template/AGENTS.md', 'utf8'));
const prev = readFileSync('AGENTS.md', 'utf8');
const { body, notes, conflicts } = syncAgentsMd(prev, { sections, routing: routingBlock('core') });
if (conflicts.length) { console.error(conflicts); process.exit(1); }
writeFileSync('AGENTS.md', body); console.log(notes.join('\n'));
"
```

Check first which profile this repo's own routing block names, and pass that profile instead of `core` if it differs. If `routingBlock` is not exported, STOP.

**Verify**: `npm test` passes, including `test/agents-md.test.mjs:306`. `git diff AGENTS.md` shows only the policy lines and the routing block this plan changed.

### Step 8: Three wording fixes in the same policy sections

These keep every check and change only how much is spent around them:
- `:126`: replace "Most of a task's tokens should go on checking the work." with "Spend tokens on checks that print a short pass or fail, and stop once the checks that cover the change pass."
- `:106` (Long runs): read usage before starting a stage, before launching agents, and when near the reserve, instead of at every step boundary.
- `:142`: screenshot the widths and themes the change can affect: all three widths for a layout change, both themes at one width for a colour-only change.

Re-sync this repo's `AGENTS.md` as in step 7.

**Verify**: `npm test` passes. `grep -n "Most of a task's tokens" template/AGENTS.md AGENTS.md` prints nothing.

### Step 9: Tighten the budgets once

Run `node scripts/session-cost.mjs`. Set each budget in `test/session-cost.test.mjs` to that profile's new total, rounded up to the next 50.

**Verify**: every new budget is below 5,100. If a profile's total is above its step 1 value, STOP and report the numbers. `npm test` passes. Set one budget 100 below its total: `npm test` fails and names that profile. Put it back.

## Test plan

- `test/session-cost.test.mjs`: one budget test per profile. Each is seen to fail once, with its budget set below the measured value, before it is kept.
- A test in `test/agents-md.test.mjs` that `routingBlock('cli')` names no skill outside the `cli` profile. Run it once against the old `routingBlock` and record that it fails.
- Existing tests are changed only where they quote text this plan rewrites. Name each changed assertion under Changed with the reason.

## Done criteria

- [ ] `npm test` exits 0, with the new budget tests and the routing test.
- [ ] `node scripts/session-cost.mjs` totals are lower than the step 1 "before" numbers for every profile, and both sets of numbers are in the report.
- [ ] `grep -n 'Use whenever' skills/plain-english/SKILL.md` and `grep -n 'read it now' skills/improve/SKILL.md` print nothing.
- [ ] Steps 5 to 7 are done or skipped exactly as the Decisions section says.
- [ ] `git status` shows only in-scope paths changed by this plan; other dirty paths are untouched and listed.
- [ ] `plans/README.md` status row updated.

## STOP conditions

Stop and report if:

- An excerpt under "Current state" does not match the live file.
- A step's verification still fails after three rounds of fixes.
- A step seems to need a check, test or review rule removed rather than narrowed.
- A routing rule's skill cannot be told from `skills.json` for more than two rules.
- `syncAgentsMd` reports a conflict.
- A decision a step depends on is still empty.

## Report back

- **Needs you**: the user-level `~/.claude/CLAUDE.md` repeats about 200 tokens of the Writing policy; a shorter fallback there is the author's edit. Then `update` in each consumer, starting with the profile each one uses, and any decision left empty.
- **Changed**: files and what changed, with the before and after totals per profile.
- **Found**: anything learned, including rules whose owner skill could not be told.
- **Not verified**: what did not run, and why. How often each trigger fires in real sessions is not measured by this plan.

## Maintenance notes

- A new policy section or skill must fit the budgets in `test/session-cost.test.mjs`. Raising a budget is a decision for the author, never part of the change that needs it.
- The figures assume 4 characters per token. A tokenizer-based count would be more exact, but the budgets only need to move in one direction.
- Not in this plan: the size of the largest skill bodies (3,500 to 5,700 tokens). They load only when invoked. Trimming them is a follow-up if invocation logs show they load often.
