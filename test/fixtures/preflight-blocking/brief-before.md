# Fix the report totals

You are a headless run. Nobody can answer a question or a permission prompt while you run.

## Rules for this run

- Never run `git commit`.
- Read your changes with `git -c core.fsmonitor=false diff`.
- Write scratch files only in `~/Dev/scratch/report-tool/totals/`.

## Verify

```bash
uv run pytest --basetemp ~/Dev/scratch/report-tool/totals/pytest
```

## When done

```bash
uv run report prune --year 2025
rm -r ~/Dev/scratch/report-tool/totals
git push origin HEAD
```
