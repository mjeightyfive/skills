# Plan 027: Route every chunk through the one effort table

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/scope/SKILL.md skills/scope/references/estimates.md data/models.json bin/models.mjs docs/models.md docs/agents.md docs/improve.md test/models.test.mjs test/livebench.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 3 / 6 / 10 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 50 min to 1 h 40 min (a 2 to 4 h guess scaled by 0.42, the time factor of 28 measured samples; see plan 026).
- **Risk**: MED — the tables are generated, and two tests assert their text.
- **Depends on**: none. Plan 026 touches `estimates.md` too: run the two one after the other, never in parallel.
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`/scope` routes each chunk of a large task to a model, and it does so with tier words that the
effort table never defines: "smallest tier", "mid-tier", "strongest tier". The effort table, which
`skills-setup models` generates, names the tiers Deep, Standard and Mechanical, each with exact
models. Around them, four more places name models by hand or from a second data set, and they
disagree: the Deep row executes on Opus 5.5 High while the role table lists Opus 5.5 only at
Medium; the docs route "Standard work" and "executing a written plan" through an older benchmark
pairing; and the planning prose names models outside the generated regions, with one reason that
the repository's own data contradicts.

This compounds on every staged task: each chunk and each subagent launch picks a model, and a
cheap executor reading two tables that disagree either guesses or takes the dearer one. The
dearest measured stage in `docs/diagrams/tokens.json` is "Building on the strongest tier": 15 to
27 % of the window per stage, median 19.

## Current state

- `skills/scope/SKILL.md:162-165` — how `/scope` routes chunks:

  ```
  ROUTE EACH CHUNK
  - Search and reading: smallest tier, low effort.
  - Mechanical or well-specified changes: mid-tier, medium effort.
  - Design decisions, subtle logic, integration: strongest tier, high effort.
  ```

- `skills/scope/references/estimates.md:41-47` — the generated effort table (between
  `<!-- skills:models:effort-table:begin -->` and `...:end -->`). Its rows:
  `| Deep | ... | Fable 5.2 High (Claude Code) · gpt-6.2-astra High (Codex, to review once) | Opus 5.5 High (Claude Code) · gpt-6-astra High (Codex, after two failed tries) |`,
  `| Standard | ... | Opus 5.5 High (Claude Code) | gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out) |`,
  `| Mechanical | Renames, file moves, config edits, executing an already-written plan | none: the plan is already written | gpt-6.1-terra Low (Codex) · Haiku 5.5 (Claude Code) |`.
- `estimates.md:54-69` — the generated role table. Its executors are gpt-6.1-terra Low,
  gpt-6.2-sol Medium, Opus 5.5 Medium ("Long or hard steps, and every step once Plus runs out"),
  Haiku 5.5 and gpt-6-astra High. Opus 5.5 High is not an executor there. Line 68 adds models on
  no subscription: "Not on these subscriptions, for comparison only: Gemini 4 Neon (Google AI Pro),
  planner 83.7, executor 84.3; ...".
- `data/models.json:217-221` — the source of the Deep executor:
  `"execute": [ { "model": "Opus 5.5", "effort": "high" }, ...`. The role table's executors are
  the list at `data/models.json:160` (`"executors": [`).
- `estimates.md:78-102`, PLANNING — hand-written, outside the generated regions, naming models:
  "Opus 5.5 runs every planning discussion and writes Standard plans. Fable 5.2 writes a Deep plan
  once, and gpt-6.2-astra may review that plan once". Line 98: "Never at max: LiveBench measured
  Fable lower at max than at xhigh." The LiveBench snapshot has one row per model and no effort
  levels; the only source with effort levels, `data/benchmarks.json:10,12`, gives Fable 5.2 Max
  61.3 (541,003 tokens per task) above Extra High 58.8 (194,918 tokens).
- `bin/models.mjs:325-334` — writes the CursorBench table in `docs/models.md`, which claims
  routing the effort table does not give:

  ```js
      'CursorBench feeds only the `/improve` pairing below. Refresh with `node bin/cli.mjs models`.',
  ...
      `| Medium | \`review-plan\`, \`reconcile\`, Standard work | ${picks.medium.join} |`,
      `| Mechanical | executing a written plan | ${picks.mechanical.join} |`,
  ```

  In `docs/models.md` those rows read "Opus 5.5 Medium · GPT-5.6 Sol Medium" and "Opus 5.5 Low ·
  Haiku 5.5 · GPT-5.6 Sol Low", against the Mechanical row above.
- `data/models.json:298-302` — the `/improve` entry `implement \`plans/NNN-*.md\``, role
  `mechanical`, which renders `docs/improve.md:28` as "Opus 5.5 Low · Haiku 5.5 · GPT-5.6 Sol Low".
- `bin/models.mjs:266` `renderRoleTable(policy, livebench)` is called for `docs/models.md` (line
  340) and for the `role-table` region of `estimates.md` (line 463).
- CursorBench, `data/benchmarks.json:21,25`: Opus 5.5 High solves 54.5 % with 56,162 tokens per
  task; Opus 5.5 Medium solves 50.0 % with 39,736.

Known and left alone: `plans/025-remaining-work-after-plan-024.md:25` keeps the `/improve`
planning pairing (Opus against Sol) for a later `/explore` run. This plan changes only the
`implement` row of that table.

## Decision for the author

Record the answer here, with the date, before step 3.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. Deep steps run on Opus 5.5 High, and the role table says so.

1. **Which effort runs Deep steps?** Step 3 waits on this.
   - **Opus 5.5 High, and the role table says so (recommended)** — pro: keeps the choice recorded
     in `data/models.json:219-220` for work that is hard to undo, and CursorBench solves 54.5 %
     at high against 50.0 % at medium. Con: stays the dearest stage kind, 15 to 27 % of the window
     per stage, and 1.4 times the tokens per task of medium.
   - **Opus 5.5 Medium, as the role table's "Long or hard steps" row says** — pro: about 30 %
     fewer tokens per task by CursorBench (39,736 against 56,162). Con: lower success on the work
     where a failure costs most; not measured on this repository's own tasks.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Regenerate tables offline | `node bin/cli.mjs models --offline` | exit 0; rewrites the generated regions |
| Narrow tests | `node --test test/models.test.mjs test/livebench.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: `skills/scope/SKILL.md` (ROUTE EACH CHUNK only), `skills/scope/references/estimates.md`
(PLANNING prose; the generated regions only through `models --offline`), `data/models.json`,
`bin/models.mjs`, `docs/models.md`, `docs/agents.md`, `docs/improve.md` (generated regions only),
`test/models.test.mjs`, `test/livebench.test.mjs`.

**Out of scope**:
- The `/improve` planning pairing rows (`/improve`, `/improve deep`, and the others except
  `implement`): plan 025 leaves them to an `/explore` run.
- `docs/runbook.md`: it already matches the effort table (line 101: "Opus 5.5 at high effort takes
  the hard steps of Deep work"). If Decision 1 picks Medium, list line 101 under Found instead.
- LiveBench data files and any network refresh: use `--offline` only.
- `template/AGENTS.md`: it names no model.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Route chunks by the effort table's tier names

In `skills/scope/SKILL.md`, replace the three lines after `ROUTE EACH CHUNK` (lines 163-165) with:

```
- Give each chunk the tier whose Work column in the effort table in
  references/estimates.md fits it, and run it on that row's executor,
  model and effort, in this tool. Search and reading are Mechanical work.
```

**Verify**: `grep -n "mid-tier\|smallest tier" skills/scope/SKILL.md` → no output.

### Step 2: State the reason for "never at max" from the data

In `estimates.md`, replace "Never at max: LiveBench measured Fable lower at max than at xhigh."
(line 98) with "Never at max: CursorBench scores it 61.3 at max against 58.8 at extra high, for
2.8 times the tokens per task." The sentence names no model, so step 6's check still holds; the
figures belong to Fable 5.2 (`data/benchmarks.json:10,12`) and go stale if the Deep planner
changes.

**Verify**: `grep -c "LiveBench measured Fable" skills/scope/references/estimates.md` → `0`.

### Step 3: Make the role table list the Deep executor (Decision 1)

- **If Decision 1 is High**: in `data/models.json`, in the `"executors"` list at line 160, add
  after the Opus 5.5 Medium entry a new entry with the same keys, model `Opus 5.5`, effort `high`,
  and use-when text "Deep steps: work that is hard to undo". Change the Opus 5.5 Medium entry's
  use-when text from "Long or hard steps, and every step once Plus runs out" to "Long steps, and
  every step once Plus runs out".
- **If Decision 1 is Medium**: in `data/models.json:219-220`, change the Deep execute entry's
  `"effort": "high"` to `"effort": "medium"`.

Then run `node bin/cli.mjs models --offline`.

**Verify**: `grep -n "Opus 5.5" skills/scope/references/estimates.md` shows the Deep row's
executor and a role-table executor row with the same effort. `node --test test/models.test.mjs
test/livebench.test.mjs` → `# fail 0`. If a test fails only because it lists the role table's
rows, add the new row to its expected text and name that test under Changed; any other failure
is a STOP.

### Step 4: Keep the comparison line out of `estimates.md`

In `bin/models.mjs`, give `renderRoleTable` a third parameter, `{ comparison = true } = {}`, and
skip the "Not on these subscriptions, for comparison only" line when it is false. Pass
`{ comparison: false }` at line 463 (the `estimates.md` region) only. Run `node bin/cli.mjs models
--offline`.

**Verify**: `grep -c "for comparison only" skills/scope/references/estimates.md` → `0`;
`grep -c "for comparison only" docs/models.md` → `1`; narrow tests `# fail 0`.

### Step 5: Stop the CursorBench table from claiming tier routing

1. In `bin/models.mjs:333-334`, change the Used-for cells to `` `/improve review-plan`, `/improve
   reconcile` `` for Medium, and delete the Mechanical row.
2. In `data/models.json:298-302`, delete the `implement \`plans/NNN-*.md\`` entry.
3. Run `node bin/cli.mjs models --offline`. Then add one sentence after the generated table in
   `docs/improve.md`, outside its markers: "A written plan runs on the Mechanical row of the
   effort table in [agents.md](agents.md#model-and-effort)."

**Verify**: `grep -c "Standard work\|executing a written plan" docs/models.md` → `0` for the
pairing table (the effort table's Work column may still say "executing an already-written plan");
`grep -c "GPT-5.6 Sol Low" docs/improve.md` → `0`; narrow tests `# fail 0`.

### Step 6: Name roles, not models, in the PLANNING prose

In `estimates.md`, PLANNING (lines 78-102), replace each model name with its role from the role
table: "Opus 5.5" → "the Standard planner", "Fable 5.2" or "Fable" → "the Deep planner",
"gpt-6.2-astra" → "the plan reviewer". Keep every rule; change only the names. Add after the
PLANNING heading line one sentence: "The role table above names the model for each role."

**Verify**: `sed -n '/^PLANNING/,/^FIRST REPLY/p' skills/scope/references/estimates.md | grep -c "Opus\|Fable\|gpt-"` → `0`.

### Step 7: Gate and fresh review

Run the gate. Give a fresh agent on the Standard tier the diff and these criteria: every place
that names an executor for Deep, Standard or Mechanical work agrees with the effort table; no
generated region was edited by hand; `/scope`'s routing step names a table that exists.

**Verify**: `PASS npm-test`; the review finds nothing blocking.

## Test plan

- The generated regions are checked by the existing region tests in `test/models.test.mjs` and
  `test/livebench.test.mjs`; step 3 and step 4 change what they expect.
- Add to `test/models.test.mjs` one test that renders the effort table and the role table from
  `loadPolicy(ROOT)` and asserts that every executor model-and-effort pair in the Deep, Standard
  and Mechanical rows appears as an executor in the role table. Run it before step 3: it must
  fail on the old data (Opus 5.5 High is missing), then pass.

## Done criteria

- [ ] `grep -n "mid-tier\|smallest tier" skills/scope/SKILL.md` returns nothing
- [ ] The new consistency test exists, was seen failing before step 3, and passes
- [ ] `grep -c "for comparison only" skills/scope/references/estimates.md` prints `0`
- [ ] `grep -c "GPT-5.6 Sol Low" docs/improve.md` prints `0`
- [ ] The PLANNING prose names no model
- [ ] The gate prints `PASS npm-test`, and a fresh agent found nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The excerpts above do not match the files (drift).
- `node bin/cli.mjs models --offline` tries the network or rewrites a file outside Scope.
- A test fails for a reason other than the role-table rows this plan adds or removes.
- Decision 1 has no recorded answer when step 3 comes: do steps 4 to 6, then stop.
- A check still fails after three rounds of fixes.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- A new planner or executor goes into `data/models.json`; the consistency test then shows any
  tier row that names a model the role table lacks.
- Seed-only files: none here. The effort table reaches consumer projects through the published
  `scope` skill on their next `update`.
