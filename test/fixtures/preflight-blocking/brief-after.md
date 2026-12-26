# Fix the report totals

You are a headless run. Nobody can answer a question or a permission prompt while you run.

## Rules for this run

- Never run `git commit` or `git push`. Print the push command in your report instead.
- Read your changes with `git -c core.fsmonitor=false diff`.
- Write scratch files only in `~/Dev/scratch/report-tool/totals/`.
- Delete only what this list names. Leave anything else, and list it in your report.
  - `~/Documents/reports/2025`, whose totals are wrong, only with `uv run report prune`. The author
    approved it before the run.
  - `~/Dev/scratch/report-tool/totals`, your own scratch folder, when the tests pass.

## Verify

```bash
uv run pytest --basetemp ~/Dev/scratch/report-tool/totals/pytest
```

## When done

```bash
uv run report prune --year 2025
rm -r ~/Dev/scratch/report-tool/totals
```
