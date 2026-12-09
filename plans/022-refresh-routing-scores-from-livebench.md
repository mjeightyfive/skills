# Plan 022: Refresh the routing scores from each LiveBench release with one command

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: this plan was written on top of plan 021 before 021 was committed.
> Find the commit that added plan 021 with
> `git log --format=%h -1 -- plans/021-route-planning-and-execution-by-subscription.md`, then run
> `git diff --stat <that SHA>..HEAD -- bin/models.mjs bin/cli.mjs data/models.json test/models.test.mjs docs/updating.md`.
> If the log prints nothing, plan 021 is not committed yet: STOP. If any in-scope file changed
> since that commit, compare the "Current state" excerpts against the live code; on a mismatch,
> STOP.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: plan: spent while writing this file. execute: 4 / 8 / 14 % of the Max 5x window on Opus 5.5 Medium (guess: no measured usage rows for this tool, model and plan); on gpt-6.2-sol in Codex, unknown, because no rows exist for Plus yet. Run time 40 min to 1 h 15 min (a 2 to 4 h guess scaled by 0.30, the measured time factor from 7 samples).
- **Risk**: LOW — the role table's text is pinned by a differential check in step 3
- **Depends on**: plans/021-route-planning-and-execution-by-subscription.md (reads its `routing` data, `roleRows` and `renderRoleTable`)
- **Category**: dx
- **Planned at**: commit `06f15b6` plus the uncommitted plan 021 change, 2026-12-09

## Why this matters

The role table in `skills/scope/references/estimates.md` ranks the planners and executors by
LiveBench scores and by the share of a week's allowance one task uses. Today a person recomputes
those numbers by hand for every LiveBench release, about every two weeks, and edits
`data/models.json`. After this plan, `node bin/cli.mjs models` downloads the newest LiveBench
release, recomputes every score and quota, prints what moved, and regenerates the tables. The
order of the models, their effort and their "use when" text stay human decisions.

## Current state

- `data/models.json` — the routing policy. `routing.planners[]` and `routing.executors[]` each
  hold `model`, `tool`, `effort`, `use`, and the hand-computed `score` and `quota`.
  `routing.comparison[]` holds `model`, `subscription`, `planner` and `executor` scores.
  `routing.tools` holds each tool's `subscription` and `weeklyApiDollars` (Claude Code 785,
  Codex 53). `routing.asOf` is `"2026-12-08"`; `routing.sources` is a list of three strings.
- `bin/models.mjs:217-226` — `roleRows` prints the stored numbers:
  ```js
  return `| ${role} | ${i + 1} | ${name} | ${tool} | ${entry.use} | ${entry.score.toFixed(1)} | ${entry.quota}% ${unit} |`;
  ```
- `bin/models.mjs:228-246` — `renderRoleTable` prints `Snapshot of ${routing.asOf}.` and the
  comparison line `${c.model} (${c.subscription}), planner ${c.planner.toFixed(1)}, executor ${c.executor.toFixed(1)}`.
- `bin/models.mjs:451` — `refreshModels({ root, fetchPage, fetcher, log })` fetches CursorBench,
  keeps the last snapshot on a fetch error and sets `failed`, then regenerates every region.
  `bin/cli.mjs:1028` calls it for `models`; `--offline` skips the fetch.
- The pattern to copy for a fetched snapshot: `fetchCursorBench(fetcher)` at `bin/models.mjs:369`,
  `snapshotFromPage`, `nextSnapshot`, `loadSnapshot` at `bin/models.mjs:36`, the committed
  snapshot `data/benchmarks.json`, and the fixture tests in `test/models.test.mjs:29-70`, which
  read `test/fixtures/benchmarks.json`, `cursorbench.md` and `cursorbench.html` through the
  `FIXTURES` constant.

### LiveBench's files

The release folder is `https://livebench.ai/data/<YYYYMMDD>/`; the newest on 2026-12-09 is
`20261106`. The site's page script, linked from `https://livebench.ai/` as
`./static/js/main.<hash>.js`, contains every release folder name as an eight-digit date.

- `table.csv` — one row per model (47 rows), columns `model,long_agentic,reasoning,coding,browser,data_analysis,research,design`.
- `cost.csv` — per model, the dollars spent per category (`research`, `coding`, ...) and the
  number of questions (`nq_research`, `nq_coding`, ...).
- `breakdown.json` — `{ "<Category>": { parts: [...], models: { "<row>": { scores: { "<part>": n } } } } }`.
  The parts this plan reads are `Long Agentic` › `Delegated Operations`, `Long-Run Operations`,
  `Systems Engineering`, `Operations & Commerce Apps`; `Coding` › `Hard Fixes`; and
  `Browser` › `Sequential Planning`.

### The formulas, confirmed against every stored number on 2026-12-09

- **Planner score** = mean of `Delegated Operations`, `Long-Run Operations`, `table.reasoning`,
  `table.research`, and the model's BenchLM instruction-following score.
- **Executor score** = mean of `table.coding`, `Hard Fixes`, `Systems Engineering`,
  `Operations & Commerce Apps`, `Sequential Planning`, and the instruction-following score.
- A model with no instruction-following score averages its LiveBench parts only. Grok 4.7 is
  the one case today: 57.2 and 47.4 are the plain means.
- **Cost per success** in a category = `cost[cat] / cost[nq_cat] / (table[cat] / 100)`.
- **Quota** = cost per success / the tool's `weeklyApiDollars` × 100. Planners use `research`
  (a research brief stands in for a plan); executors use `coding` ("per coding step").
- Scores and quotas print rounded to one decimal.

With these, the 20261106 files reproduce every stored score and quota. The instruction-following
values below are the ones those scores imply, to one decimal:

| Model | LiveBench row | instructionFollowing |
|---|---|---|
| Opus 5.5 | `claude-opus-5.5` | 75.8 |
| Fable 5.2 | `claude-fable-5.2` | 87.7 |
| gpt-6.2-astra | `gpt-6.2-astra` | 82.6 |
| gpt-6.1-terra | `gpt-6.1-terra` | 73.2 |
| gpt-6.2-sol | `gpt-6.2-sol` | 76.7 |
| Haiku 5.5 | `claude-haiku-5.5` | 58.3 |
| gpt-6-astra | `gpt-6-astra` | 78.6 |
| Gemini 4 Neon | `gemini-4-neon` | 87.5 |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | 74.0 |
| Grok 4.7 | `grok-4.7` | none |

Gemini 4 Neon's planner score implies 87.7 and its executor score implies 87.4, because each
stored score is rounded to one decimal. 87.5 reproduces both stored scores, 83.7 and 84.3.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Model tests | `node --test test/models.test.mjs test/livebench.test.mjs` | all pass |
| Regenerate, no network | `node bin/cli.mjs models --offline` | `· model regions already current` on a second run |
| Refresh from LiveBench | `node bin/cli.mjs models` | a `LiveBench <release>` line, then the regions line |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS npm-test` line |

## Scope

**In scope** (the only files you should modify):
- `bin/livebench.mjs` (create) — parsing, scoring and fetching, no file writes
- `bin/models.mjs` — `roleRows`, `renderRoleTable`, `refreshModels`, and a `loadLiveBench`
- `bin/cli.mjs` — the `models` case: pass a `--release <YYYYMMDD>` value through
- `data/models.json` — `routing` only
- `data/livebench.json` (create) — the committed LiveBench snapshot
- `test/livebench.test.mjs` (create), `test/models.test.mjs`
- `test/fixtures/livebench-20261106/` (create) — the three files, whole
- `docs/updating.md`, `docs/models.md` (regenerated), `plans/021-route-planning-and-execution-by-subscription.md` (one maintenance line), `plans/README.md` (row 022)

**Out of scope** (do NOT touch, even though they look related):
- The order of planners and executors, their `effort`, `use` and `tool`, and `routing.tiers`. A
  new score never reorders the table; the command reports and the author decides.
- Fetching BenchLM or Wokey. Both are web pages, not data files; their numbers stay hand-entered.
- The CursorBench snapshot and the `/improve` pairing in `docs/improve.md`.
- `template/` and any consumer project.

## Git workflow

- Do not create or switch branches. Work on the current branch. If this work needs its own branch, print the `git switch -c` command and stop.
- Do not commit. When the plan is finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`. Take the message style from `git log`.
- Do not push or open a PR.

## Steps

### Step 1: Add the 20261106 files as a fixture

```bash
mkdir -p test/fixtures/livebench-20261106
```

```bash
curl -fsS https://livebench.ai/data/20261106/table.csv -o test/fixtures/livebench-20261106/table.csv
```

Repeat for `cost.csv` and `breakdown.json`. Together they are about 79 KB.

**Verify**: `wc -l < test/fixtures/livebench-20261106/table.csv` → `47`, and
`node -e "console.log(Object.keys(require('./test/fixtures/livebench-20261106/breakdown.json')))"`
→ the seven categories from "LiveBench's files".

### Step 2: Write the scoring in `bin/livebench.mjs`

Pure functions, no network and no file writes:

- `snapshotFromFiles({ tableCsv, costCsv, breakdown, release, fetchedAt })` returns
  `{ release, fetchedAt, models: { "<row>": { planner: [4 numbers], executor: [5 numbers], perSuccess: { research, coding } } } }`
  for every row of `table.csv`, in the formula order above. A part missing for a model is
  `null`.
- `roleScore(parts, instructionFollowing)` returns the mean of the parts plus the
  instruction-following value when it is a number. A `null` part throws an error that names the
  model and the part.
- `quota(perSuccessDollars, weeklyApiDollars)` returns the percentage.

**Verify**: `node --test test/livebench.test.mjs` → the step 2 tests in "Test plan" pass.

### Step 3: Compute the role table from the snapshot, with no change to its text

0. Before changing anything, record the generated files:
   `shasum skills/scope/references/estimates.md docs/agents.md > "$TMPDIR/plan-022-regions.sha"`.
1. Write `data/livebench.json` from the fixture with `snapshotFromFiles`, `release: "20261106"`
   and `fetchedAt: "2026-12-08"`. Use a throwaway command, not a committed script.
2. In `data/models.json`, add `routing.models`, one entry per model in the table above:
   `{ "Opus 5.5": { "livebench": "claude-opus-5.5", "instructionFollowing": 75.8 }, ... }`.
   Grok 4.7 gets `"instructionFollowing": null`.
3. Remove `score` and `quota` from every planner and executor, `planner` and `executor` from
   every comparison entry, and `routing.asOf`.
4. Add `loadLiveBench(root)` beside `loadSnapshot`. Change `roleRows` and `renderRoleTable` to take
   the snapshot and compute each score and quota with the formulas. The header becomes
   `Snapshot of ${snapshot.fetchedAt}.`. A model missing from `routing.models` or from the
   snapshot throws an error that names it.

**Verify**: `node bin/cli.mjs models --offline` → `· model regions already current`, and
`shasum -c "$TMPDIR/plan-022-regions.sha"` → `OK` for both files. This is the differential check:
the generated text is byte-identical to the hand-computed table.

### Step 4: Fetch the newest release inside `models`

1. In `bin/livebench.mjs`, add `fetchLiveBench(fetcher, release)`. Without `release`, it fetches
   `https://livebench.ai/`, finds the `main.<hash>.js` script, and takes the largest eight-digit
   date in it that starts with `20`. It then downloads the three files and returns
   `snapshotFromFiles(...)` with today's date as `fetchedAt`. Send the same `user-agent` header
   as `fetchCursorBench`.
2. In `refreshModels`, beside the CursorBench fetch, fetch LiveBench when `fetchPage` is true.
   Write `data/livebench.json` only when the release differs from the committed one. On an error,
   keep the committed snapshot, print the error and a hint to pass `--release <YYYYMMDD>`, and set
   `failed`, as the CursorBench branch does.
3. After a new release, print one line per routed model: `Opus 5.5 planner 69.7 → 71.2,
   quota 1.3% → 1.2%`. Then print each LiveBench model outside `routing.models` whose mean of its
   LiveBench parts beats the lowest-scoring routed model in a role, marked "without instruction
   following".
4. In `bin/cli.mjs`, pass `--release <YYYYMMDD>` through to `refreshModels`.

**Verify**: `node --test test/livebench.test.mjs` → the step 4 tests pass, using a fake
`fetcher` that serves the fixture.

### Step 5: Warn when the hand-entered numbers are old

Add `routing.handEntered`: `{ "BenchLM instruction following": "2026-12-08", "Wokey weekly quota": "2026-12-07" }`.
`refreshModels` prints a warning for each date more than 60 days before today, naming the source
URL from `routing.sources`.

**Verify**: a test with a fixed "today" of 2027-03-01 sees both warnings; one with 2026-12-20
sees none.

### Step 6: Update the runbook

In `docs/updating.md`, say that `models` now refreshes CursorBench and LiveBench, and that BenchLM
and Wokey numbers are re-entered by hand in `routing.models` and `routing.tools` when it warns.
Add one line to plan 021's Maintenance notes pointing to this plan.

**Verify**: `grep -n "LiveBench" docs/updating.md` → at least one match.

### Step 7: Refresh once from the live site

Only after every done criterion above the gate holds, run `node bin/cli.mjs models` once. If
LiveBench has published a newer release, keep the regenerated files and list under Found every
line it printed about a moved score or a new model.

**Verify**: the command prints a `LiveBench <release>` line, and the gate still passes.

## Test plan

New file `test/livebench.test.mjs`, modelled on the fixture tests in `test/models.test.mjs:29-70`:

- Step 2: Opus 5.5's planner parts from the fixture with 75.8 give 69.7; Grok 4.7's executor
  parts with `null` give 47.4; Terra's coding cost per success over $53 gives 2.7; a `null` part
  throws with the model's name.
- Step 3: the role table rendered from `data/livebench.json` equals the region text in
  `skills/scope/references/estimates.md`; removing `Haiku 5.5` from `routing.models` throws.
- Step 4: a fake `fetcher` serving a page script that names `20261025` and `20261106` picks
  `20261106`. A script with no date fails, and the error names `--release`. A fetch error keeps
  the committed snapshot and sets `failed`.
- Step 5: the two staleness cases above.

Update `test/models.test.mjs` fixtures that build a policy by hand to include `routing.models`.
Each new test is run once with its change undone and must fail; record that it did, and delete a
test that passes either way.

## Done criteria

- [ ] `node --test test/models.test.mjs test/livebench.test.mjs` passes, with the new tests listed in "Test plan"
- [ ] `node bin/cli.mjs models --offline` run twice prints `· model regions already current` the second time
- [ ] `shasum -c "$TMPDIR/plan-022-regions.sha"` prints `OK` for both files, run before step 7
- [ ] `node -e "const r=require('./data/models.json').routing; console.log(r.planners.some(p=>'score' in p), 'asOf' in r)"` prints `false false`
- [ ] The gate prints one `PASS npm-test` line
- [ ] `plans/README.md` row 022 updated

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 021 is not committed (the drift check's log prints nothing).
- Step 3 changes any generated text. Report the first differing line and which number moved; do
  not adjust a stored value or a formula to make it match.
- LiveBench's columns or part names differ from "LiveBench's files".
- The page script holds no eight-digit release date. Do not scrape further; `--release` is the
  way in.
- The network is blocked in your sandbox. Print the step 1 commands for the author and stop.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change, such as a model that moved more than three
  points or a new model that beats a routed one.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- A new routed model needs a `routing.models` entry with its LiveBench row and its BenchLM value.
  The renderer's error names a missing one.
- If LiveBench renames a part, the error from `roleScore` names the model and the part; fix the
  part list in `bin/livebench.mjs` and the "LiveBench's files" list here together.
- Deferred: reading BenchLM's board automatically. It has no data file today.
