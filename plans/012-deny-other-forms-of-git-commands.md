# Plan 012: Deny the other forms of never-run git commands

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- test/seed-template.test.mjs docs/agents.md template`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 2 / 4 / 7 on Max 5x (guess), 30 min to 1 h 30 min
- **Risk**: MED, because a wrong rule either leaves a gap or blocks a harmless command
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The seeded settings deny git commands that change state, such as `commit` and `push`, with
rules like `Bash(git status:*)`. A deny rule matches the text of the command, so the same
program run in a different form gets past it. A test on 2026-12-07 showed two real gaps. This
plan closes them with rules that are tested, and checks whether the sandbox gives a firmer
boundary than a text rule can.

## Current state

- `test/seed-template.test.mjs` — requires the deny rules that the seeded settings must hold.
- `template/` — holds the seeded settings file. Find the exact path in step 1.
- `docs/agents.md` — says how enforcement differs between tools.
- Results of tests run on 2026-12-07, with `git status` as the test command because it only reads, and deny rules match text the same way for every subcommand. The rule under test was `Bash(git status:*)`:
  - `git -C <repo> status` ran despite the rule. This gap is real.
  - Adding `Bash(git -C * status*)` denied it. That syntax works.
  - `env git status` and `env LANG=C git status` were both denied by Claude Code itself. `env` is not a gap, so this plan must NOT add an `env git` rule.
  - `command git status` was denied, as the permissions documentation says.
  - `git -c color.ui=never status` was NOT denied. The `-c` form is a second real gap.
  - Other global options, such as `--git-dir=` and `--work-tree=`, were not tested.
- The permissions documentation says a deny rule does not match the same program invoked in a different form. Claude Code strips only a fixed list of wrappers: `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command`, `builtin` and `noglob`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Find the deny list | `grep -rn "Bash(git" template test docs` | the seeded rules and their test |
| One test file | `node --test test/seed-template.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: the seeded settings file under `template/` (found in step 1), `test/seed-template.test.mjs`, `docs/agents.md`, and scratch files in the tool's scratchpad folder.

**Out of scope**: the author's own global settings, and any rule for `env`. Do not run any git command that changes state to test a rule. Use `git status`.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Find the current rules

Run the `grep` above. Note which file seeds the deny list, how it names each never-run command, and how the test reads it.

**Verify**: you can list the never-run commands and the file that holds their rules. If there is more than one source, STOP.

### Step 2: Test the untested global options

In the scratchpad, write a settings file with the rule `Bash(git status:*)`. In a child session on the cheapest model, run each of these with the Bash tool, one call each, and record ran or denied:

- `git --git-dir=<repo>/.git status`
- `git --work-tree=<repo> status`
- `git --no-pager status`
- `git -P status`
- `git --namespace=x status`

Use the same child-session method as in the earlier test: an empty environment, `-p`, the settings file, and `--allowedTools Bash`. Read the tool results in the stream, not the model's summary.

**Verify**: you have one ran-or-denied result for each form. Delete the scratch files afterwards.

### Step 3: Choose the rule shape

Two options. Decide from the step 2 results and say why.

- **Explicit forms**: `git -C * <cmd>*` and `git -c * <cmd>*`, plus one more per global option that step 2 shows is a gap. Pro: each rule denies only a never-run command. Con: a missing form stays a gap.
- **One broad form**: `git * <cmd>*`. Pro: it covers every global option. Con: it also denies read-only commands that merely contain the word, such as `git log --grep commit`.

Test the broad form with `git log --grep status` while the rule `Bash(git * status*)` is set. If it is denied, the broad form blocks real read-only work, and the explicit forms are the better choice.

**Verify**: the chosen shape is written down with its test result, and `git -C <repo> status` and `git -c color.ui=never status` are both denied under it, in a child session.

### Step 4: Check the sandbox

Read the sandbox section of the Claude Code settings documentation. Find out whether the sandbox can deny writes to `.git/`. Then test it with a harmless write to a file inside a scratch repository's `.git/` folder, never in a real repository.

If it can, a deny on writes to `.git/` is the real boundary, because it holds for every form of the command, and the text rules stay as the readable layer. Add it to the seeded settings and to its test. If it cannot, say so in `docs/agents.md`.

**Verify**: the scratch write is blocked with the sandbox rule and allowed without it, or the report states that the sandbox cannot do it.

### Step 5: Add the rules and the test

Add the chosen deny rules for every never-run command to the seeded settings. Do not add any `env git` rule. Extend `test/seed-template.test.mjs` so it fails when a never-run command lacks the `-C` form or the `-c` form, or has an `env` rule. See it fail on the old settings.

**Verify**: `node --test test/seed-template.test.mjs` passes, and fails when one new rule is removed.

### Step 6: Say what a rule is

In `docs/agents.md`, say in plain sentences that a deny rule matches command text and is not a security boundary. Name the two gaps found, say which form the rules now cover, and say what the sandbox adds, from step 4.

**Verify**: `node .agents/skills/plain-english/scripts/skim.mjs --flags docs/agents.md` exits 0, if the script exists. Then run the gate.

## Test plan

- `test/seed-template.test.mjs`, as in step 5, modelled on the test already there.
- A child-session check, step 3, that proves the new rules deny the two forms. It runs only `git status`.
- A fresh agent reviews the diff, because a security check changes. Its criteria: the rule shapes match the tested syntax, and no `env` rule exists.

## Done criteria

- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [ ] A child session denies `git -C <repo> status` and `git -c color.ui=never status` under the new rule shape
- [ ] `grep -rn "env git" template test` returns no matches
- [ ] `docs/agents.md` says a deny rule is not a boundary
- [ ] `plans/README.md` status row updated

## STOP conditions

- More than one file seeds the deny list.
- A child session cannot be started, or it cannot show the tool results.
- A tested command ran a git command that changes state. Stop at once and report.
- The rule syntax from the earlier test does not deny `git -C <repo> status` any more.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — one decision if both rule shapes work: explicit or broad, with the options and a recommendation.
- **Changed** — files touched.
- **Found** — the result for each global option, and the sandbox answer.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Claude Code may change its wrapper list. Re-run the step 3 check after a major update.
- Cursor and Codex have no deny list. The sandbox mode and the prose rule are all they have.
- A rule for `env` is not needed today, because the tool strips it. If that changes, a test here should fail first.

## Decision, 2026-12-08

- The author chose to keep the sandbox off in the template, as this plan recommended. The template ships only the `./.git` entry under `sandbox.filesystem.denyWrite`, which takes effect once a project turns the sandbox on.
