# Fix the report totals

You are a headless run. Nobody can answer a question or a permission prompt while you run.

## Rules for this run

- Never run `git commit` or `git push`. Print the push command in your report instead.
- Read your changes with `git -c core.fsmonitor=false diff`.
- Write scratch files only in `$TMPDIR/report-fix/`.
- Delete only what this list names. Leave anything else, and list it in your report.
  - `$TMPDIR/report-fix/pytest`, the test run's temp folder, when the tests pass. The author
    approved it before the run. Delete it only with the command below.

## Verify

```bash
uv run pytest --basetemp "$TMPDIR/report-fix/pytest"
```

## When done

```bash
node "$TMPDIR/report-fix/clear-pytest-folder.mjs"
```
