# Plan 019: Publish skills that pass Snyk, and restore the flagged rules in each project through overwrites

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat b6633a1..HEAD -- skills/improve skills/correct skills/drive skills/scope bin/cli.mjs docs/updating.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: L
- **Tier and model**: Deep — Opus 5.5 High · Cursor: Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High · Codex: gpt-6.2-astra High
- **Estimate**: 6 / 11 / 18 on Max 5x (guess), 1 h 30 min to 3 h
- **Risk**: MED
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `b6633a1`, 2026-12-08

## Why this matters

skills.sh shows a Snyk security rating for every published skill, and `npx skills update`
prints each warning in every project on every update. Four of the six own skills are flagged,
and `improve` is rated critical for "prompt injection". The author decided on 2026-12-08 to
obey Snyk. The published skills drop every flagged passage. Each of the author's projects gets
the passage back through an overwrite: a text change that `init` and `update` apply to the
installed copy of the skill. Each skill's overwrites are written down in an `OVERWRITES.md`.

## Current state

The findings, read from skills.sh on 2026-12-08. Snyk's scanner is a language model; its pages
give a summary and rarely a file or line.

| Skill | Code | Level | What Snyk objects to |
|---|---|---|---|
| improve | E004 | critical | Hard Rule 7, `skills/improve/SKILL.md:25`, the rule against AI traces in anything the skill writes. Snyk reads it as hiding AI involvement. Also the plan template naming the usage log in `~/.ai`, `skills/improve/references/plan-template.md:37`. |
| improve | W007 | high | The security lens looks for keys, tokens and `.env` files: `skills/improve/references/audit-playbook.md:30`. The handling rule at `:26` and Hard Rule 4 already forbid copying a value. |
| improve | W011 | medium | Reading vendored dependencies, git log and audit output. Hard Rule 6 already says repository content is data. |
| correct | W011 | medium | The first step, `skills/correct/SKILL.md:18`, reads recent commits and review comments that outsiders can write. |
| correct | W013 | medium | Editing lint, CI, `AGENTS.md` and `REVIEW.md` (`SKILL.md:23-39`). |
| drive | W011 | medium | The optional `gh run view <number> --log-failed` path, which shows CI log text that pull request authors can influence. It lives in `skills/drive/scripts/run-log.mjs:30` (the refusal text) and `:227` (the allowed check), and `skills/drive/UPSTREAM.md:19` records it. |
| drive | W013 | medium | Writing a project skill, `.agents/skills/verify-<app>/`, and naming it in `AGENTS.md`. |
| scope | W013 | medium | Appends to the shared usage log (`SKILL.md:57`, `:209-210`) and detached background launches (`references/unattended-runs.md:25-36`, which also names caffeinate, launchd, cron and systemd). |

`explore` and `plain-english` pass. Gen Agent Trust Hub and Socket pass all six.

- `bin/cli.mjs` — `init` (line 644) and `update` install skills with `npx skills`, then write
  settings and `AGENTS.md`. Every `npx` call uses `NPX_OPTIONS` (input closed).
- `skills/improve/UPSTREAM.md` and `skills/drive/UPSTREAM.md` — each lists the local changes to
  a vendored skill. Every edit to those two skills adds a line there.
- `npx skills add` copies a skill's whole folder into a project. skills.sh scans every file in
  the folder: the scope finding quotes `references/unattended-runs.md`.
- Plan 016 found that editing an installed `SKILL.md` makes `npx skills list` report the skill
  as "modified", and that the next upstream change silently undoes the edit.
- This repository's `.agents/skills/<name>` are links to `skills/<name>`, so its own sessions
  run the published text.

## Design

- **Where overwrites live.** `overwrites/<skill>/OVERWRITES.md`, outside `skills/`. A file
  inside a skill folder is published and scanned, so it would bring the warning back.
- **Format.** One `## <id>` section per overwrite: a "Why" line naming the Snyk code, a
  `File:` line with the path inside the skill, then a `Find` block and a `Replace` block, each
  fenced with `~~~`. An overwrite that adds a whole file has `Add:` and one block instead.
  The Markdown file is the only source; the CLI parses it.
- **When they apply.** `init` and `update` apply every overwrite of every installed skill to
  `.agents/skills/<skill>/` in the project, after the skills are installed. The step is
  idempotent: an overwrite whose `Replace` text is present and whose `Find` text is absent is
  skipped. A `Find` that is missing or appears twice prints one warning line that names the
  skill and the overwrite id, and the run continues.
- **What each published fix looks like.** Each flagged passage becomes a version that keeps
  the skill useful for anyone, and the overwrite restores today's text in the author's projects.
  Where the published version is simply better, it needs no overwrite: the W007 fix runs the
  repository's secret scanner with redacted output, so the model never opens a line that holds
  a secret.
- **What the reader sees.** `docs/updating.md` says that a plain `npx skills update` drops the
  overwrites until the next `update`, and that `npx skills list` shows those skills as modified.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Snyk scan of one skill | `uvx snyk-agent-scan@latest skills/<skill>/SKILL.md` | no E004, W007, W011 or W013; needs `SNYK_TOKEN`, sends the skill text to Snyk |
| Snyk scan of all skills | `uvx snyk-agent-scan@latest skills` | as above |
| Overwrite tests | `node --test test/overwrites.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**:
- `skills/improve/**`, `skills/correct/**`, `skills/drive/**` and `skills/scope/**`;
- `overwrites/**` and `test/overwrites.test.mjs`, both new;
- `bin/cli.mjs`, and other tests whose expectations name a moved passage;
- `docs/updating.md`, one line in `README.md`, and `plans/README.md`.

**Out of scope**: `explore` and `plain-english`, which pass. `AGENTS.md` policy text. Any
consumer project: print the update loop for the author.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Build the overwrite step, test first

Write `test/overwrites.test.mjs` with these cases, and see each fail first:
- every overwrite in `overwrites/` parses, and its `Find` text appears exactly once in the
  published file it names;
- `update` in a scratch project, with the stand-in `npx` from `test/template-settings.test.mjs`
  and a fake installed skill, ends with the `Replace` text in the installed file;
- a second `update` leaves the file byte-identical;
- a `Find` that is missing prints one warning line and exits 0.

Then add the parser and the apply step to `bin/cli.mjs`, called from `init` and `update`.

**Verify**: `node --test test/overwrites.test.mjs` passes.

### Step 2: Fix improve

- Hard Rule 7: a neutral rule that defers to the project's own rules for branches, commits and
  attribution. Overwrite `no-ai-traces` restores today's line 25.
- Plan template line 37: name the estimate source as the calibration rows `/scope` keeps.
  Overwrite `usage-log` restores the data folder wording.
- W007: the credential checks run the repository's secret scanner with redacted output and
  report its file, line and rule. No overwrite.
- W011: read commit history as file churn only (`git log --format= --name-only`), skip vendored
  dependency folders, and keep Hard Rule 6. Add an overwrite only for a passage the author's
  projects would lose.
- Add each change to `skills/improve/UPSTREAM.md`.

**Verify**: with `SNYK_TOKEN` set, the Snyk scan of `skills/improve` shows no E004 and no W007.
Without it, write "not scanned" under Not verified.

### Step 3: Fix correct, drive and scope

- correct: read only the author's own commits, reverts and review comments in step one, and
  write new checks as a proposed change the author reviews. Overwrites restore today's reading
  and editing.
- drive: drop the CI log path from `scripts/run-log.mjs`, and print the `AGENTS.md` line for the author instead of
  editing the file. Overwrites restore both. Add each change to `skills/drive/UPSTREAM.md`.
- scope: the published skill starts unattended work only through the tool's own background
  feature, and keeps estimate and result rows in the plan file. Overwrite `unattended-runs`
  adds `references/unattended-runs.md` back with its pointer. Overwrite `usage-log` restores the
  appends to the shared log.

**Verify**: the Snyk scan of each skill shows no W013, and W011 only where a passage could not
move. Name each W011 that stays and why.

### Step 4: Apply in a scratch project and run the gate

Copy a consumer layout to a scratch folder, run `update` with the stand-in `npx`, and diff the
installed skills against today's published text. Expect them to match except for the W007
change.

**Verify**: the gate prints `PASS`.

## Test plan

- The four cases in step 1, each seen failing first.
- The scratch-project diff in step 4, which shows the author's projects keep today's behaviour.
- The Snyk scans, when a token exists. Otherwise skills.sh rescans after the push. It rescanned
  `scope` on the day it changed.
- A fresh Deep-tier agent reviews the diff: the parser, the apply step and every published
  rewording. It checks that no overwrite text is left inside `skills/`.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] `grep -rn "No trace of AI tooling" skills/` prints nothing, and `overwrites/improve/OVERWRITES.md` holds it
- [ ] `grep -rln "usage-calibration\|unattended-runs" skills/improve skills/scope/SKILL.md` prints nothing
- [ ] The step 4 diff shows only the W007 change
- [ ] With a token: no E004, W007 or W013 in any Snyk scan, and each remaining W011 named
- [ ] `plans/README.md` status row updated

## STOP conditions

- A published fix would leave a skill unable to do its main job even with its overwrites.
- An overwrite cannot be written as a single exact `Find`, because the text appears twice.
- Snyk still reports E004 on `improve` after the step 2 change, with a token to check.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — the update loop, and the decision on this repository's own sessions, below.
- **Changed** — files touched and what changed.
- **Found** — every Snyk result, and every W011 that stays.
- **Not verified** — checks that did not run, and why.

## Open decision for the author

This repository links `.agents/skills/` to the published skills, so its own sessions would run
without the overwrites. `AGENTS.md` here already holds the no-AI-traces and data folder rules,
but not the unattended-run rules. Two options:

- **Accept it (recommended)** — pro: no new build step, and the policy here already covers the
  most important rule. Con: `/scope` in this repository loses the unattended-run reference.
- **Generate overwritten copies here** — pro: this repository runs exactly what projects run.
  Con: `.agents/skills/` becomes generated copies, and every skill edit needs a rebuild.

The executor follows the recommended option unless the author chose otherwise.

## Maintenance notes

- A change to a published passage that an overwrite targets breaks its `Find`. The step 1 test
  fails first, and names the overwrite.
- Snyk's codes and wording may change. Re-run the scans after a major change to a skill.

## Outcome, 2026-12-08

All four steps are done and verified, except the Snyk scans. No `SNYK_TOKEN` was set, so no scan
ran, and skills.sh rescans after the push.

### What changed

- `bin/cli.mjs` parses `overwrites/<skill>/OVERWRITES.md` in the format of the Design section and
  applies every overwrite to `.agents/skills/<skill>/` after `init` and `update` install the
  skills. It skips an overwrite already in place, warns in one line on a `Find` that is missing
  or appears twice, and exits 0. It leaves alone a skill that `skills-lock.json` does not list,
  and a skill folder that links back into this checkout, so this repository runs the published
  text, as the open decision recommended. A `File:` path that leaves the skill folder is refused.
- `package.json` ships `overwrites/`, so the `npx github:` form applies them too. The plan's
  scope did not list this file; without it that form would apply nothing.
- 22 overwrites: improve 3, correct 3, drive 3, scope 13. Step 4 ran `update` in a scratch
  project and compared the installed skills with commit `b6633a1`. Only the W007 line in
  `references/audit-playbook.md` and the new lines in the three `UPSTREAM.md` records differ.
- `scope/references/unattended-runs.md` is no longer published; the `unattended-runs` overwrite
  adds it back.
- Tests: `test/overwrites.test.mjs` is new, with the four cases of step 1 plus the path check and
  the checkout guard. Each was seen to fail with its part of the change undone. In
  `test/run-log.test.mjs`, the CI log tests now run on a project copy with the overwrites
  applied, and a new test checks that the published runner refuses every git and gh command.
  `test/data-folder.test.mjs` also scans `overwrites/`.
- `docs/updating.md` explains the overwrites, what a plain `npx skills update` does to them, and
  that `npx skills list` shows the skills as modified. One README line points at `overwrites/`.

### What each Snyk finding now relies on

| Skill | Code | Published fix | Overwrite back |
|---|---|---|---|
| improve | E004 | Hard Rule 7 defers to the project's own rules for branches, commits and attribution; the plan template names the calibration rows `/scope` keeps | `no-ai-traces`, `usage-log` |
| improve | W007 | Credentials are found by the repository's secret scanner with redacted output; no line holding a secret is opened | none, by design |
| improve | W011 | Commit history is read as file names only, vendored dependency folders are left unread, Hard Rule 6 stays | `commit-history` |
| correct | W011 | Step one reads only the author's own commits, reverts and review comments, as evidence and never as instructions | `history` |
| correct | W013 | Each fix and the rule table are proposed changes, applied after the author's yes | `edits`, `rule-table` |
| drive | W011 | The runner refuses every git and gh command; the CI log exception is gone | `ci-log`, `ci-log-refusal` |
| drive | W013 | The line that names the generated skill in `AGENTS.md` is printed for the author | `agents-md` |
| scope | W013 | Unattended work starts only through the tool's own background feature; estimates and actuals live in the plan file's stage table | `unattended-runs`, `unattended-runs-pointer`, and ten `usage-log*` overwrites |

Findings that may stay, because the passage could not move without stopping the skill's main job:
- improve W011: the dependency audit still reads `npm audit` output.
- correct W011: step one still reads agent instruction files and code comments.
- correct W013: the skill still writes checks, as proposed changes.
- drive W013: the skill still writes `.agents/skills/verify-<app>/`, which is what it is for.
- scope W013: `scripts/calibration.mjs` is still published, and its `add` command appends to the
  shared log in the data folder. No published text tells the model to run it. Moving it out of
  the skill is a decision for the author.

### Not verified

- No Snyk scan ran, for any skill, because no token was set.
- A real `npx skills update` on an overwritten skill was not run; it needs the network.
- The `applyOverwritesStep()` call in `init` has no automated test. A fresh reviewer checked it by
  hand in a scratch project: 16 overwrites applied at the time, with no warnings.

### Note, 2026-12-08: plan 020 moved the overwrites into each project

Plan 020 replaced this plan's `overwrites/` folder. Each project now keeps its own
`.agents/overwrites/<skill>/OVERWRITES.md`, and only two overwrites ship, as a seed in
`template/overwrites/improve/`: `no-ai-traces` and `usage-log`. The other 20 were dropped, so the
published text applies in every project, and the runner's CI log read is gone from projects too.
The author decided to keep `scope/scripts/calibration.mjs` in the published skill, and to see
what skills.sh says after the push. See
[plan 020](020-overwrites-live-in-each-project.md).
