# Fix the report totals

You are a headless run. Nobody can answer a question or a permission prompt while you run.

## Rules for this run

- Never run `git commit`.
- Read your changes with `git -c core.fsmonitor=false diff`.
- Write scratch files only in `$TMPDIR/report-fix/`.

## Verify

```bash
uv run pytest --basetemp "$TMPDIR/report-fix/pytest"
```

## When done

```bash
rm -r "$TMPDIR/report-fix/pytest"
git push origin HEAD
```
