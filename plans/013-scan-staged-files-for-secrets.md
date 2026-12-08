# Plan 013: Scan staged files for secrets before a commit

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c2ff967..HEAD -- template/AGENTS.md AGENTS.md test/session-cost.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 1 / 2 / 4 on Max 5x (guess), 15 to 40 min
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `c2ff967`, 2026-12-07

## Why this matters

The commit block that a run prints stages explicit paths and commits them. Nothing in it looks
for a secret in what is staged. A key that reaches a commit is hard to remove once it is
pushed. One extra line, printed only when a scanner is installed, catches the common case for
about 30 tokens per request, with no hook.

## Current state

- `template/AGENTS.md`, Reporting back — holds the second bash block, which runs the gate, `git add <explicit paths>` and `git commit`. `AGENTS.md` here is the synced copy.
- The scanner is `gitleaks`. Its commands changed between versions, so the current one must be read from the installed tool, not from memory.
- This repository's rule, from the project memory: init must never seed git or agent hooks into consumers. So the scan is a printed line, not a hook.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Is it installed | `command -v gitleaks` | a path, or nothing |
| Its commands | `gitleaks --help` | lists the subcommands of this version |
| Policy sync | the snippet in plan 004, "Commands you will need" | no output |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `template/AGENTS.md`, `AGENTS.md` (by sync only), `test/session-cost.test.mjs` (budgets only), `docs/agents.md` if it describes the commit block.

**Out of scope**: any hook, any install of the scanner, and any change to the gate.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Read the scanner's current command

If `gitleaks` is installed, run `gitleaks --help` and find the command that scans staged changes only. If it is not installed, read the official documentation page for the latest release, and say in the report that the line is untested.

**Verify**: you can write the exact command in one line. If you cannot find a staged-only mode, STOP.

### Step 2: Add the line to the commit block

In `template/AGENTS.md`, Reporting back, add one line to the commit block, after the gate and before `git add`'s commit. The line runs only when the scanner exists, so the block still works without it. Shape: `command -v gitleaks >/dev/null && <staged scan command> || true`. Check the shape does not hide a real finding: a finding must stop the chain.

**Verify**: in a scratch repository, with a fake key-like string staged, the block's line exits non-zero and stops the chain. With nothing staged, it exits 0. Delete the scratch repository after.

### Step 3: Sync and measure

Run the policy sync and `node scripts/session-cost.mjs`. If a budget is exceeded, raise it by the growth rounded up to the next 10, and say so under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

## Test plan

- The scratch-repository check in step 2 can fail, and is run once with the scanner line removed to confirm the chain then passes.
- The existing tests cover the sync and budgets. No new unit test, because the line is prose in a printed block. State that.
- A fresh agent reviews the diff, because it changes a printed command that the author pastes.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] The scratch check stops the chain on a staged fake key and passes on an empty stage
- [x] The line is absent from nothing but the commit block: `grep -c "gitleaks" template/AGENTS.md` prints 1
- [x] `plans/README.md` status row updated

## STOP conditions

- The scanner has no staged-only mode.
- The only way to run it is as a hook.
- A step's verification still fails after three rounds of fixes.
- A test string looks like a real secret. Use an obvious fake and never a real one.

## Report back

- **Needs you** — decisions or actions only the author can take, such as installing the scanner, or "Nothing.".
- **Changed** — files touched.
- **Found** — the scanner version and the command checked.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- The scanner's subcommands may change again. The line is checked only when someone runs it.
- Template prose outside the policy markers is copied once, so existing projects get the line only if the commit block is in a marked section. Say which in the report.

## Outcome

- The line is `if command -v gitleaks >/dev/null; then gitleaks git --pre-commit --redact --staged --verbose; fi &&`, the command in the scanner's own pre-commit hook definition for v8.19 and later.
- Step 2's suggested shape, `command -v gitleaks >/dev/null && <scan> || true`, hides a finding: `|| true` turns a failed scan, and a failed gate before it, into success. The `if` form stops the chain on a finding and passes when the scanner is absent.
- The scanner was not installed here, so the scratch check used a stand-in script with the same arguments. The real scanner's output is untested.
- An older scanner without the `git` subcommand exits non-zero, so the chain stops rather than commits unscanned.
- Reporting back is a marked policy section, so `update` brings the line to existing projects.

## Decision, 2026-12-08

- The author chose to install the scanner. Homebrew installed gitleaks 8.30.1 on the author's Mac.
- `gitleaks git --help` on 8.30.1 lists `--pre-commit`, `--staged`, `--redact` and `--verbose`, so the printed line works unchanged.
- The line exits 0 with nothing staged. Scanning a scratch file with two fake AWS keys found both leaks and exited 1.
- The staged scan has not yet run on a real commit. The next printed commit block runs it.
