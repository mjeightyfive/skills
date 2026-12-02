# Plan: make the usage log something agents can learn estimates from

> **Executor instructions**: Follow this plan step by step. Run every verification command and
> confirm the expected result before moving on. If a STOP condition occurs, stop and report. Do
> not improvise.
>
> **Drift check (run first)**: `git diff --stat f7c6f75..HEAD -- bin/ test/ skills/orchestrate/SKILL.md docs/updating.md`.
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts
> with the live files. On a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Estimate**: guess. The log has no usable calibration rows for any tool, model and plan
- **Tier**: Standard (Opus medium in Claude Code) for steps 2–5; Deep for step 1, because it
  rewrites a skill's rules
- **Depends on**: the decision below on who writes the log. Also, nothing else may be editing
  `skills/orchestrate/SKILL.md` at the same time
- **Planned at**: commit `f7c6f75`, 2026-12-02
- **State**: done (2026-12-02)

## Why this matters

`orchestrate` sizes work from `~/.ai/usage-calibration.jsonl`. That only helps if past rows pair
an estimate with what the work actually cost. On 2026-12-02 the log had 143 rows, and only 4 of
them ever paired a numeric estimate with a numeric actual, all from 2026-11-17. So every estimate
is still a guess, and saying in the plan file that an estimate is "scaled from calibration" means
nothing. The log was written to faithfully. The format just allowed every way of losing the
sample.

## Current state

What the real log showed (read-only analysis, 2026-12-02):

- **About 50 different key names for the same few fields.** For example: `est_pct_5h`,
  `estimate_window_pct`, `estimate_low_likely_high`, `estimate_likely`, `window_delta_points`,
  `actual_window_pct`. Each agent wrote JSON by hand and made up its own keys.
- **Actuals were free text.** For example: `"~3-4 (37->41 incl. discovery)"`,
  `"unknown (bundled)"`, `"unknown (parallel, bundled)"`, `"unknown (window not re-read)"`.
- **Parallel or back-to-back stages shared one reading.** No single stage could be measured, so
  each was marked unknown even when the combined change was known.
- **Readings are whole percents.** A stage under 1% reads as `"<1"` and can't be compared with an
  estimate.
- **Other sessions on the same account pollute readings.** For example:
  `"window jumped 27->45 while idle; another session likely"`.
- **The estimate is lost when the stage starts without one.** The two newest rows say "no
  estimate was written before this step, so not a calibration sample".
- **`plan` appears on only 2 rows.** So the percentages can't be converted between Pro and Max.

What exists already:

- `skills/orchestrate/SKILL.md`, section CALIBRATION ROWS, fixes one row per stage with these
  keys: `date, repo, task, stage, tool, model, effort, limit, plan, est_pct [low, likely, high],
  actual_pct, window_pct_before, window_pct_after, cap_pct_before, cap_pct_after, basis, note`.
  The agent writes it by hand at the stage boundary. The sections SIZE THE REQUEST, RESERVE,
  EXECUTE, HANDOFF and PROMPTS FOR OTHER SESSIONS all refer to it.
- `bin/calibration.mjs` and `node bin/cli.mjs calibration [--file]` check that format, read-only.
  Rows with `est_pct_5h`, `actual_pct_5h` or `weekly_pct_*`, or with no `plan`, count as legacy
  and never fail. A new-format row with missing keys or wrong types is an error with its line
  number. The command prints actual ÷ likely per tool, model and plan once there are two numeric
  samples. Tests are in `test/calibration.test.mjs`, with fixtures in
  `test/fixtures/calibration/`.
- The no-AI-traces rule stays prose-only, by the author's decision on 2026-12-02. This plan adds
  no hooks of any kind.

## Decision needed before step 2: who writes the log

1. **Recommended: agents append through the CLI**, using `calibration add estimate` and
   `calibration add result`. The CLI validates each row and refuses a bad one.
   - Pro: the format can't drift again, since keys and types are enforced at write time.
   - Con: the command is no longer read-only, and agents need the CLI on the machine (a local
     checkout or `npx`).
2. **Agents keep writing JSON by hand and run `calibration` afterwards.**
   - Pro: the CLI never writes to the log.
   - Con: a bad row is only caught when the check is run, and the drift so far happened under
     exactly this arrangement.

If option 2 is chosen, skip the `add` part of step 2 and make step 4 tell agents to run
`calibration` after every append.

## Design

### Two rows per sample, joined by `id`

An **estimate** row is appended before the stage starts. A **result** row is appended when its
reading is taken. That way the estimate exists before any work does, and a result with no
matching estimate is reported instead of disappearing silently.

```json
{"kind": "estimate", "id": "skills-20261202-calibration-1", "date": "2026-12-02",
 "repo": "skills", "task": "calibration learning", "stage": "step 2: add and pair",
 "tool": "Claude Code desktop", "model": "claude-opus-5-5", "effort": "medium",
 "limit": "5h window", "plan": "Max 5x", "est_pct": [2, 4, 7], "basis": "guess", "note": ""}
```

```json
{"kind": "result", "id": "skills-20261202-calibration-1", "covers": ["skills-20261202-calibration-1"],
 "date": "2026-12-02", "tool": "Claude Code desktop", "plan": "Max 5x", "limit": "5h window",
 "window_pct_before": 19, "window_pct_after": 23, "cap_pct_before": 41, "cap_pct_after": 42,
 "shared_account": false, "note": ""}
```

### Rules the checker enforces

- `kind` is `"estimate"` or `"result"`. Keys outside the fixed set are errors, except under
  `note`. This is what stops agents making up new keys.
- An estimate's `est_pct` is three numbers with low ≤ likely ≤ high. There is no `"unknown"`: an
  agent with no estimate writes no estimate row.
- `covers` lists one or more estimate ids. Stages that ran in parallel, or weren't re-read in
  between, get one result row covering all of them. That pair is one sample: the sum of their
  likely estimates against one measured change. Most of today's "bundled" rows would have been
  usable this way.
- The actual is **computed by the checker** as `window_pct_after − window_pct_before`. Agents
  never write `actual_pct`, so free-text actuals can't happen. A reading that wasn't taken is
  `"unknown"`, and that sample doesn't count.
- A change of 0 is recorded as below the reading's resolution. It counts as a sample but stays
  out of ratios. `after < before` means the window reset mid-stage. The row is valid, but it is
  not a sample.
- `shared_account: true` (another session was running) keeps the row valid but out of ratios.
- An estimate older than 7 days with no result covering it is reported as an orphan.
- Rows with no `kind` are legacy: counted, never failed, never used for ratios. Only 4 legacy
  rows could ever be recovered, so there is no migration.

### Reading back

`calibration advise --tool <t> --model <m> --plan <p>` prints one line, either:

- `scale estimates by 0.74 (5 samples, Max 5x, measured)`, or
- `too few samples (2 of 3): estimate as a guess and say so in basis`

A ratio needs three samples, which matches PLAN's "Once three measured rows exist for this tool,
model and plan". For a Claude plan with too few samples, it converts samples from other Claude
plans by the PLAN multiples (Pro 1, Max 5x 5, Max 20x 20) and marks the result "scaled". The
ratio is the summed actual divided by the summed likely estimate.

## Scope

**In scope**:

- `bin/calibration.mjs`, `bin/cli.mjs` (the `calibration` command and its usage text)
- `test/calibration.test.mjs`, `test/fixtures/calibration/*`
- `skills/orchestrate/SKILL.md`: CALIBRATION ROWS, plus the lines in SIZE THE REQUEST, RESERVE,
  EXECUTE, HANDOFF and PROMPTS FOR OTHER SESSIONS that refer to it
- `docs/updating.md`, section "Checking the usage log"

**Out of scope**:

- `~/.ai/usage-calibration.jsonl` itself. Tests never touch it, and nothing rewrites existing
  rows.
- Hooks of any kind (git or agent). The author ruled them out.
- `README.md`. Report the Commands-table rows for the author to add instead.

## Git workflow

Do not create or switch branches. Do not commit or push. When done, print one `git add` with
explicit paths and one `git commit -m`, with no attribution of any kind.

## Steps

### Step 1: rewrite CALIBRATION ROWS for the two-row format

Replace the single-row format in `skills/orchestrate/SKILL.md` with the Design above: the two
example rows, the `covers` rule, "never write actual_pct", `shared_account`, and "legacy rows have
no kind". In SIZE THE REQUEST, change "read ~/.ai/usage-calibration.jsonl" to "run `calibration
advise` for this tool, model and plan". Keep "creating it if it is missing". In EXECUTE and
HANDOFF, say that the estimate row is appended before the stage starts and the result row at the
boundary. In PROMPTS FOR OTHER SESSIONS, replace "the calibration row to append" with "the
estimate row, already appended, and its id".

**Verify**: `grep -n 'actual_pct' skills/orchestrate/SKILL.md` → it appears only in the sentence
saying agents never write it, and in the legacy note.

### Step 2: pairing, computed actuals and `add`

In `bin/calibration.mjs`, classify rows by `kind`. Enforce the closed key set, join results to
estimates through `covers`, compute actuals, and apply the resolution, reset, `shared_account`
and orphan rules. Change the summary to: rows, legacy, estimates, results, samples, samples in
ratios, orphans, errors. If option 1 was chosen, add `calibration add estimate --json '<row>'`,
which fills in `kind`, `id` (`<repo>-<yyyymmdd>-<slug>-<n>`, unique in the file) and `date`,
validates the row, appends one line, and prints the id. Add `calibration add result --json
'<row>'`, which requires every id in `covers` to exist. Appending is the only write. Never
rewrite or reorder the file.

**Verify**: `npm test` → all pass.

### Step 3: `advise`

Add `calibration advise` as specified under Reading back.

**Verify**: run it against the fixtures for a group with 3 samples, a group with 2, and a Pro
group used to scale a Max 5x group. The output matches the expected lines in the test.

### Step 4: docs

Update "Checking the usage log" in `docs/updating.md` to cover `add`, `advise` and the new
summary.

**Verify**: `grep -n 'calibration advise' docs/updating.md` → at least one line.

### Step 5: run against the real log

**Verify**: `node bin/cli.mjs calibration` → exit 0. All 143 existing rows count as legacy, with
no errors. Quote the output in the report.

## Test plan

In `test/calibration.test.mjs`, with new fixtures:

- an estimate and a result with one id
- one result covering two estimates
- an unknown key (error)
- `est_pct` out of order (error)
- a result whose `covers` names a missing id (error)
- a change of 0 (sample, kept out of ratios)
- `after < before` (not a sample)
- `shared_account: true` (kept out of ratios)
- an orphan estimate
- a legacy row
- `add` appending exactly one line to a temporary file, and refusing a bad row while leaving the
  file byte-identical
- `advise` with too few samples, with enough, and with Max scaled from Pro

Run each new test once with its rule removed. It must fail.

## STOP conditions

- Another session has uncommitted edits in `skills/orchestrate/SKILL.md` when step 1 starts.
- The PLAN section's conversion multiples, or its "three measured rows" rule, have changed since
  this plan was written.
- Making `advise` reachable from a consumer repo seems to need a change to `skills.json`,
  `template/` or the install flow.

## Done criteria

- [ ] `npm test` passes, including the new cases
- [ ] `node bin/cli.mjs calibration` on the real log exits 0, with every existing row counted as
      legacy
- [ ] `skills/orchestrate/SKILL.md` no longer asks agents to write `actual_pct`
- [ ] The report includes the README Commands-table rows for `calibration add` and
      `calibration advise`
