# Implementation plans

Run the plans in the order below unless a dependency says otherwise. Each executor reads the
plan fully before starting, follows its STOP conditions, and updates its row when done.

## Execution order and status

| Plan | Title | Priority | Effort | Estimate, % of window | Depends on | Status |
|------|-------|----------|--------|-----------------------|------------|--------|
| 001 | [Cut the tokens the skill set costs before any work starts](001-cut-session-token-cost.md) | P1 | M | 5 / 9 / 15 (guess) | none | DONE |
| 002 | [Keep the data folder for calibration and config, and clean up working files](002-data-folder-for-calibration-and-config-only.md) | P1 | S | 3 / 5 / 9 (guess) | 001 | DONE |
| 003 | [Measure what the skill set saves per task](003-measure-skill-set-savings.md) | P2 | M | 6 / 11 / 18 (guess) | none | DONE |
| 004 | [Print checks as one line and keep their full output in a log every agent can read](004-short-check-output-and-run-logs.md) | P1 | M | Cursor 6 / 10 / 16 (guess) | none | DONE |
| 005 | [Name what each dependency reads, return only the failed unit, and turn fixed-answer steps into scripts](005-loops-and-graphs-lessons.md) | P2 | S | Cursor 2 / 4 / 7 (guess) | none | DONE |
| 006 | [Count what actually loads in the session cost measure](006-count-what-loads-in-session-cost.md) | P1 | M | 3 / 6 / 10 (guess) | none | DONE |
| 007 | [Load the estimate rules only when `/scope` runs](007-load-estimate-rules-only-in-scope.md) | P2 | L | 5 / 9 / 15 (guess) | 006 | DONE |
| 008 | [Match review cost to risk](008-match-review-cost-to-risk.md) | P2 | S | 1 / 2 / 4 (guess) | none | DONE |
| 009 | [Route only skills the model can invoke](009-route-only-invocable-skills.md) | P2 | S | 1 / 2 / 4 (guess) | 006 | DONE |
| 010 | [Move rarely used personal rules out of the global instruction file](010-move-rare-global-rules-to-a-skill.md) | P3 | S | 1 / 1 / 2 (guess) | none | DONE |
| 011 | [One prose skill instead of two](011-one-prose-skill.md) | P3 | M | 2 / 3 / 6 (guess) | 006, 009 | DONE |
| 012 | [Deny the other forms of never-run git commands](012-deny-other-forms-of-git-commands.md) | P1 | M | 2 / 4 / 7 (guess) | none | DONE |
| 013 | [Scan staged files for secrets before a commit](013-scan-staged-files-for-secrets.md) | P3 | S | 1 / 2 / 4 (guess) | none | DONE |
| 014 | [Trim `/drive` to what the built-in run skill lacks](014-trim-drive-to-what-run-lacks.md) | P3 | M | 3 / 5 / 9 (guess) | none | DONE |
| 015 | [Cut dead and repeated text from `/scope` and `/improve`](015-cut-dead-and-repeated-text-in-scope-and-improve.md) | P3 | L | 4 / 8 / 14 (guess) | 007 | DONE |
| 016 | [Load rarely needed upstream skills only when someone invokes them](016-load-rare-upstream-skills-on-demand.md) | P2 | M | 3 / 5 / 9 (guess) | none | DONE |
| 017 | [Add new template permission rules to a project's existing settings file](017-add-new-template-rules-to-existing-settings.md) | P1 | M | 3 / 5 / 9 (guess) | 012, 016 | DONE |
| 018 | [Close the gaps that the reports of plans 006 to 017 left open](018-close-gaps-left-by-plans-006-017.md) | P2 | M | 2 / 4 / 7 (guess) | none | DONE |
| 019 | [Publish skills that pass Snyk, and restore the flagged rules in each project through overwrites](019-clear-snyk-findings-with-per-project-overwrites.md) | P2 | L | 6 / 11 / 18 (guess) | none | DONE |
| 020 | [Keep overwrites in each project, and bundle overwritten skills for the chat app](020-overwrites-live-in-each-project.md) | P1 | M | 3 / 6 / 10 (guess) | 019 | DONE |
| 021 | [Route planning and execution to the best model on each subscription](021-route-planning-and-execution-by-subscription.md) | P2 | M | 3 / 6 / 10 (guess) | none | DONE |
| 022 | [Refresh the routing scores from each LiveBench release with one command](022-refresh-routing-scores-from-livebench.md) | P2 | M | 4 / 8 / 14 (guess) | 021 | DONE |
| 023 | [Agents ask the right first questions, report progress, and catch stalled runs](023-first-questions-progress-and-stalls.md) | P2 | M | 5 / 9 / 15 (guess) | 021 | DONE |
| 024 | [`update` says when an audit of the author's own skill is older than the skill](024-mark-stale-audits-on-own-skills.md) | P2 | M | 3 / 6 / 10 (guess) | none | DONE |
| 025 | [Finish what plans 001 to 024 left open](025-remaining-work-after-plan-024.md) | P3 | M | 9 / 16 / 27 (guess) | none | DONE |

Status values: `TODO` | `IN PROGRESS, steps 1–N verified` | `BLOCKED, <reason>` | `DONE` | `REJECTED, <reason>`.

## Older plans without a number

- [calibration-learning.md](calibration-learning.md) — DONE, 2026-12-02
- [explore-mode.md](explore-mode.md) — DONE, 2026-12-02

## Findings considered and rejected

- Rewriting the largest skill bodies, at 3,500 to 5,700 tokens each, is left out for now. They load only when a skill is invoked, and how often that happens is not measured yet. Plan 015 cuts only dead and repeated text from `/scope` and `/improve`, not their working steps.
- **Worktrees in `/explore`.** The skill uses clones on purpose. A worktree shares refs with the repository and skips ignored files and per-copy installs, and Cursor and Codex have no worktree option.
