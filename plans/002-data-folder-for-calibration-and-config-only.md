# Plan 002: Keep the data folder for calibration and config, and clean up working files

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report. Do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: plan 001 runs before this plan and edits `template/AGENTS.md`, `AGENTS.md`, `README.md` and the plan template. Compare each "Current state" excerpt with the live file and match it by its text, not by its line number. Any other mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Estimate**: 3 / 5 / 9 % of a 5-hour window on Max 5x, 30 min to 1 h of agent time (guess: no usage-log rows for this kind of work)
- **Risk**: LOW. The change moves where files are written; it removes no check.
- **Depends on**: plans/001-cut-session-token-cost.md, because both edit `template/AGENTS.md` and re-sync this repo's `AGENTS.md`
- **Category**: dx
- **Planned at**: commit `6aceb9b`, 2026-12-03

## Why this matters

The data folder, `$SKILLS_DATA_DIR` or `~/.ai`, is meant for calibration and config only. That means the usage log, the plan each tool runs on, and the list of consumer repositories. The policy and two skills tell agents to write working files there too: screenshots, review evidence, explore clones, patches, plans and scripts. Those files pile up outside any project, nobody deletes them, and they are hard to tie back to the task that made them.

After this plan, the data folder holds three files and nothing else. A working file goes in the project or in the tool's own temporary folder, and the agent deletes it when the task is done. A test fails if any skill, policy or doc points an agent at another path in the data folder.

## Current state

The data folder should hold only these three files:

- `usage-calibration.jsonl`: the usage log (`bin/calibration.mjs`, `skills/scope/references/estimates.md`).
- `subscriptions.json`: which plan each tool runs on (`template/AGENTS.md`, Proposing work).
- `skills-consumers`: one `path:profile` per line for `update` (`docs/updating.md:31`).

Text that sends working files there, found by `grep -rn -e '<data>/' -e '~/\.ai/' -e 'data folder' skills template docs README.md`:

- `template/AGENTS.md`, in Proposing work: "The data folder is `$SKILLS_DATA_DIR`, or `~/.ai` when that is unset. It holds the usage log, screenshots and other evidence: what the agent learns across repositories, never what one repository needs."
- `template/AGENTS.md`, in Verifying, the design bullet: "Screenshots go in the data folder's `screenshots/<task>/`, not the repository."
- `template/AGENTS.md`, in Reporting back, the example item 2: "Screenshots: `~/.ai/screenshots/product-grid/`."
- `skills/explore/SKILL.md:23`: the experiments log goes in `<data>/experiments/<folder name>.md` outside a git repository.
- `skills/explore/SKILL.md:28, :52, :66`: clones and patches in `<data>/explore/<task>/<n>`.
- `skills/explore/SKILL.md:94`: screenshots in `<data>/screenshots/<task>/`.
- `skills/scope/SKILL.md:117`: a plan file "otherwise in <data>/plans/".
- `skills/scope/references/unattended-runs.md:9`: "Write it on first need in <data>/, in a scripting ..."
- `skills/improve/references/plan-template.md`, UI section: screenshots "saved under the data folder's `screenshots/<plan slug>/`".
- `README.md:84`: "the usage log estimates learn from, screenshots and explore clones, shared by every repository".
- `docs/diagrams/gate-loop.svg:47`: the label "Evidence in the" data folder.

`plans/explore-mode.md` and `plans/calibration-learning.md` are older plans that record history. Leave them as they are.

## The rule this plan writes

This wording replaces the data folder paragraph in Proposing work in `template/AGENTS.md`:

> The data folder (`$SKILLS_DATA_DIR`, or `~/.ai`) holds only the usage log, `subscriptions.json` and `skills-consumers`. Working files go in the tool's temp folder, or `.work/<task>/` (`.gitignore`: `*`) if the author must see them. Delete them when done.

A longer first wording put every profile 106 to 145 tokens over the budgets from plan 001, so step 2 was rewritten to this short form. The skills carry the detail:

- `.work/<task>/` is in the project root, and its `.gitignore` contains `*`, so git never sees the folder.
- A clone, a snapshot or a scratch script goes in the tool's own temporary folder, or `$TMPDIR/<task>/` when the tool has none. Clones never go in `.work/`, because a project's own tools may scan every folder under the project root.
- A file that Needs you asks the author to look at stays until the author has seen it, and the report prints the command that deletes it.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| The gate | `npm test` | exit 0, all tests pass |
| What is left | `grep -rn -e '<data>/' -e '~/\.ai/' skills template docs README.md` | only the three allowed file names |

## Scope

**In scope:**
- `test/data-folder.test.mjs` (create)
- `template/AGENTS.md` (the three places above) and this repo's own `AGENTS.md`, re-synced
- `skills/explore/SKILL.md`, `skills/scope/SKILL.md`, `skills/scope/references/unattended-runs.md`, `skills/improve/references/plan-template.md`
- `skills/drive/SKILL.md` (the Evidence bullet, `:33`) and `skills/drive/UPSTREAM.md` (the local-changes entry that names the data folder), added after the first run found them
- `README.md`, `docs/diagrams/gate-loop.svg`, and any `docs/*.md` line the new test flags

**Out of scope:**
- The files already in anyone's data folder. Moving or deleting them is the author's call.
- `bin/calibration.mjs` and the usage log format.
- The older plans named above.
- A skill with an `UPSTREAM.md`: if one must change, add the change to that file's local-changes list, or STOP.

## Git workflow

- Do not create or switch branches.
- Do not commit. At the end, print one `git add` of the changed in-scope paths, explicit paths only, and one `git commit`. Take the message style from `git log`. Add no attribution of any kind.
- Do not push.

## Steps

### Step 1: A test that keeps the data folder to three files

Create `test/data-folder.test.mjs`. It reads every `*.md` file under `skills/` and `template/`, every `docs/*.md`, `README.md` and `docs/diagrams/*.svg`. In each, it finds paths into the data folder: `<data>/NAME`, `~/.ai/NAME`, `$SKILLS_DATA_DIR/NAME` and "data folder's `NAME`". It fails, listing `file:line` and the path, when NAME is not `usage-calibration.jsonl`, `subscriptions.json` or `skills-consumers`.

**Verify**: `npm test` fails now, and lists at least the explore, scope, plan-template and template paths above. That failure is the proof the test can fail. Keep it.

### Step 2: Write the rule into the policy

In `template/AGENTS.md`:
- Replace the data folder paragraph with the wording under "The rule this plan writes".
- In the Verifying design bullet, replace "Screenshots go in the data folder's `screenshots/<task>/`, not the repository." with "Screenshots go in the project's `.work/<task>/screenshots/`."
- In the Reporting back example, replace "Screenshots: `~/.ai/screenshots/product-grid/`." with "Screenshots: `.work/product-grid/screenshots/`."

Re-sync this repo's own `AGENTS.md` with the snippet in plan 001, step 7.

**Verify**: `npm test` still fails only on the skill and doc paths, not on `template/AGENTS.md` or `AGENTS.md`.

### Step 3: Point the skills at the new places

- `skills/explore/SKILL.md`:
  - clones and patches go in the tool's temporary folder, `$TMPDIR/explore/<task>/<n>` when the tool has none;
  - screenshots go in `.work/<task>/screenshots/`;
  - the experiments log outside a git repository goes in `.work/experiments/<folder name>.md` in the current folder;
  - when the chosen variant is applied, the skill deletes the clones and patches, and says so.
- `skills/scope/SKILL.md:117`: a plan outside a repository goes in `.work/plans/` in the current folder.
- `skills/scope/references/unattended-runs.md:9`: the script goes in the tool's temporary folder.
- `skills/improve/references/plan-template.md`, UI section: screenshots go in `.work/<plan slug>/screenshots/`. `skills/improve` has an `UPSTREAM.md`: add this change to its local-changes list.
- `skills/drive/SKILL.md:33`, the Evidence bullet: screenshots go in the project's `.work/<task>/screenshots/`. In `skills/drive/UPSTREAM.md`, change the local-changes entry "screenshots go in the data folder's `screenshots/<task>/`" to "screenshots go in the project's `.work/<task>/screenshots/`".

Keep the wording of everything else in these files.

**Verify**: `grep -rn -e '<data>/' -e '~/\.ai/' skills` prints only the three allowed file names.

### Step 4: Docs and the diagram

- `README.md:84`: the data folder holds "the usage log, the plan each tool runs on and the list of consumer repositories".
- `docs/diagrams/gate-loop.svg:47`: change the label so evidence is in `.work/`. Check the label still fits its box: the text must not be longer than the old text by more than two characters.
- Any `docs/*.md` line the test still flags.

**Verify**: `npm test` exits 0, with the new test passing.

## Done criteria

- [ ] `npm test` exits 0, including `test/data-folder.test.mjs`, which was seen to fail in step 1.
- [ ] `grep -rn -e '<data>/' -e '~/\.ai/' skills template docs README.md` shows only `usage-calibration.jsonl`, `subscriptions.json` and `skills-consumers`.
- [ ] `git status` shows only in-scope paths changed by this plan; other dirty paths are untouched and listed.
- [ ] `plans/README.md` status row updated.

## STOP conditions

Stop and report if:

- An excerpt under "Current state" cannot be found in the live file by its text.
- A step's verification still fails after three rounds of fixes.
- A change seems to need code in `bin/`, beyond the new test.
- `syncAgentsMd` reports a conflict.

## Report back

- **Needs you**: run `update` in each consumer so the new rule reaches them. Decide what to do with files already in the data folder other than the three allowed ones; list them by name.
- **Changed**: files and what changed.
- **Found**: any other place that writes working files outside a project.
- **Not verified**: what did not run, and why.

## Maintenance notes

- A new file in the data folder needs a decision and a change to the allowed list in `test/data-folder.test.mjs`. Working files never qualify.
- `.work/.gitignore` makes the folder ignore itself, so no consumer's own `.gitignore` needs a change.
