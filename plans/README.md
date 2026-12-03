# Implementation plans

Run the plans in the order below unless a dependency says otherwise. Each executor reads the
plan fully before starting, follows its STOP conditions, and updates its row when done.

## Execution order and status

| Plan | Title | Priority | Effort | Estimate, % of window | Depends on | Status |
|------|-------|----------|--------|-----------------------|------------|--------|
| 001 | [Cut the tokens the skill set costs before any work starts](001-cut-session-token-cost.md) | P1 | M | 5 / 9 / 15 (guess) | none | DONE |
| 002 | [Keep the data folder for calibration and config, and clean up working files](002-data-folder-for-calibration-and-config-only.md) | P1 | S | 3 / 5 / 9 (guess) | 001 | DONE |
| 003 | [Measure what the skill set saves per task](003-measure-skill-set-savings.md) | P2 | M | 6 / 11 / 18 (guess) | none | TODO |

Status values: `TODO` | `IN PROGRESS, steps 1–N verified` | `BLOCKED, <reason>` | `DONE` | `REJECTED, <reason>`.

## Older plans without a number

- [calibration-learning.md](calibration-learning.md)
- [explore-mode.md](explore-mode.md)

## Findings considered and rejected

- Trimming the largest skill bodies, at 3,500 to 5,700 tokens each, is left out for now. They load only when a skill is invoked, and how often that happens is not measured yet.
