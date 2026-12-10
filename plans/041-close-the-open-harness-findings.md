# Plan 041: Close the four open findings of the second harness audit

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. This plan runs alone, so it updates its own row in
> `plans/README.md` and the Status cells of rows H1 to H4 under "Harness audit
> findings" there, and nothing else in that file.
>
> **Drift check (run first)**: `git diff --stat 970320c..HEAD -- skills/scope/references/estimates.md skills/scope/SKILL.md skills/scope/scripts skills/improve/SKILL.md skills/improve/UPSTREAM.md template/AGENTS.md AGENTS.md test`
> The output must be empty. If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live files; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 Medium (Claude Code) · review: Opus 5.5 High (Claude Code)
- **Estimate**: 2 / 3 / 5 % of the Max 5x 5-hour window, review and coordination included. Basis: a 2 / 3 / 5 guess, the size plan 038 measured for a plan of this kind (3 window points, `plans/README.md:198`), scaled by 0.98, which `calibration advise --tool "Claude Code" --model "Opus 5.5" --plan "Max 5x" --plans plans` printed on 2026-12-10 (13 samples, Max 5x, measured). Run time: the executor 0.5 to 6 min, as `advise --run executor` prints with no executor samples yet; the review about 5 min, as plan 038's took 4 min 30 s; about 10 to 20 min in all.
- **Risk**: LOW — one new script that only reads, and text edits in files that load when a skill runs. The always-loaded rules do not grow.
- **Depends on**: plans/040 (its rows H1 to H4 in `plans/README.md`, and its findings A3, A4, A6 and A7). Plan 040 is DONE.
- **Category**: bug
- **Planned at**: commit `970320c`, 2026-12-10

## Goal

After this plan, none of the four rows H1 to H4 under "Harness audit findings" in
`plans/README.md` is open. Two are fixed in the text: the time-left line of a stage report
scales executor stages by their own factor (H2), and `/improve` names its audit helpers' model
from one rule (H4). One is made observable: a session in Claude Code can read its own hours of
activity, so the 4-hour hand-off in Long runs can fire (H3). And the `/scope` session runs on
the model and effort the author chose: Opus 5.5 at extra high effort by default (H1).

## Why this matters

Plan 040 audited the harness twice: once before plans 036 to 039 and once after them. The second
audit found 8 problems, down from 19. Four of them are open, and the author decided that each
stays in place as an open row until a plan fixes it. This plan is that fix.

Each open row costs something concrete:

- **H2:** a stage report gives executor stages the interactive time factor, 0.42 today. An
  unattended executor run, one that carries out a written plan with no person in the loop, ran 8
  to 70 times faster than its estimate in plans 026 to 035. So the "time left" line overstates
  every executor stage.
- **H3:** Long runs tells a session to move to a fresh one "after 4 hours of activity", but the
  model is never shown how old its session is. The rule may never fire in the long sessions it
  was written for. The usage tool puts 41 % of 7-day usage in sessions active over 8 or more
  hours.
- **H4:** `/improve` tells the session to take its audit helpers' model "from the effort table",
  which has no helper row. One launch can get Opus 5.5 High or Haiku 5.5, depending on which line
  the session reads.
- **H1:** the `/scope` session runs as the Deep planner, Fable 5.2 High. No one has tested it at
  medium effort. The audit judged the line against Opus 5.5's notes, which start at medium. The
  author settled it with Decision 1: Opus 5.5 at extra high effort by default.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [ ] `grep -c "Opus 5.5 at extra high effort" skills/scope/SKILL.md` → `1`
- [ ] `grep -c "Deep planner in the effort table" skills/scope/SKILL.md` → `0`
- [ ] `sed -n '/^STAGE REPORTS/,/^LOGS/p' skills/scope/references/estimates.md | grep -c -- "--run executor"` → `1`
- [ ] `grep -c "done when | runs as |" skills/scope/SKILL.md` → `1`
- [ ] `grep -c "from the effort table" skills/improve/SKILL.md` → `0`
- [ ] `grep -c "audit helper" skills/improve/UPSTREAM.md` → `1`
- [ ] `node --test test/session-age.test.mjs` → `# fail 0`, with the four tests from the Test plan, each seen to fail before step 5
- [ ] `grep -c "session-age.mjs" skills/scope/references/estimates.md` → `1`
- [ ] `node skills/scope/scripts/session-age.mjs`, run inside a Claude Code session → one line that starts `session started`
- [ ] `grep -c "| open |$" plans/README.md` → `0`
- [ ] `node scripts/session-cost.mjs` → the six lines recorded in step 1, `core: 5822 tokens` among them
- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → a line that starts `PASS`
- [ ] `head -1 "$TMPDIR/plan-041/review.txt"` → `BLOCKING: 0`
- [ ] `git status --short` → only the paths in Scope

## Decisions for the author

Record the answers here, with the date, before step 2.

**Decided by the author on 2026-12-10**
- Decision 1: the `/scope` session runs on Opus 5.5 at extra high effort by default. It runs on
  Fable 5.2 High only when the author asks for it. Only when neither is available does it run on
  another model from the role table in `estimates.md`, at high effort. This is the author's own
  answer, recorded below as the option "Opus 5.5 at extra high effort by default".
- Decision 2: a script prints the session's start and hours of activity, and WINDOW says to read
  it at every usage reading (the recommended option).
- Decision 3: by category: correctness and security helpers review, the others read and search
  (the recommended option).

1. **H1: what happens to the `/scope` session's effort?** Step 7 follows the answer. The `/scope`
   session runs as the Deep planner in the effort table, Fable 5.2 High. The audit read the line
   against Opus 5.5's notes, which start at medium effort. Fable 5.2's own notes start at high.
   - **Keep high, and mark H1 kept (recommended)** — pro: the role runs on Fable 5.2, whose own
     notes start at high, so the audit's reason does not apply, and nothing is spent. Con: the
     effort stays untested in this harness, and the reason lapses if `skills-setup models` puts a
     model whose notes start at medium into the Deep planner row.
   - **Measure it on the next six Deep `/scope` runs, three at medium and three at high** — pro: a
     measured answer from real work. Con: the row stays open for weeks, three runs per side is a
     small sample, and three Deep plans are written at the lower effort.
   - **Opus 5.5 at extra high effort by default, Fable 5.2 High on request (the author's
     answer)** — pro: the session runs on the model the author has used most, at more effort than
     the audit asked about, and Fable stays available. Con: `skills/scope/SKILL.md` names a model
     again, which `skills-setup models` does not update when a new model arrives.
2. **H3: how does the model learn its session's hours of activity?** Steps 4 to 6 follow the answer.
   Claude Code shows the model only the date. But it gives the shell the session's id, and its
   transcript file holds a time on every entry, so a script can count the hours.
   - **A script prints the session's start and hours of activity, and WINDOW says to read it at
     every usage reading (recommended)** — pro: the rule can fire, and the always-loaded rules do
     not change. Con: it depends on Claude Code's transcript path and its session-id variable,
     which no documentation promises to keep. Elsewhere, the fallback is a start time written at
     the start, which counts idle hours too.
   - **Make it the author's rule** — Long runs says "or when the author asks" instead of "or after
     4 hours of activity", and the author watches the session length on the status line. Pro: no
     script that reads an undocumented file, and the always-loaded rules get shorter. Con: it
     depends on the author noticing, and nothing shows that has happened so far.
   - **Replace it with the compaction notice** — Long runs says "or after the context is
     compacted". Compaction is when the tool replaces the conversation with a summary, and the
     model sees that summary. Pro: every tool that compacts shows it, with no script. Con: on a
     large context window it fires far later than 4 hours, and it measures context size, which
     "past about 150k tokens" already covers.
3. **H4: which model runs `/improve`'s audit helpers?** Step 3 follows the answer. The helper bullet
   under the role table in `estimates.md` gives two kinds of helper. One that reads or searches
   runs on Haiku 5.5. One that reviews follows Verifying in `AGENTS.md`: a strong agent, on the
   Standard tier or above, for code logic and security.
   - **By category: correctness and security helpers review, the others read and search
     (recommended)** — pro: it uses the two rules that exist, and the strong model goes where
     Verifying already asks for judgement. Con: one fan-out uses two models, and "Standard tier or
     above" leaves the choice between Opus 5.5 High and Medium open.
   - **Every audit helper reads and searches, on Haiku 5.5** — pro: the cheapest, with one model,
     and it matches "Haiku 5.5 to read and search" in Long runs. Con: a correctness or security
     problem that Haiku misses never reaches Phase 3, where the session vets each finding.
   - **Every audit helper runs as the Deep executor, Opus 5.5 High**, since the Deep row lists repo
     audits — pro: the strongest findings in every category. Con: about six times Haiku's quota
     per helper (1.3 % against 0.2 % per step in the role table), with up to 8 helpers at `deep`.

## Current state

- `skills/scope/references/estimates.md` holds the estimate rules. AGENTS.md sends every session
  there before its first estimate.
  - `:44` is the Deep row of the effort table, which `skills-setup models` writes: "Deep |
    Architecture, multi-file refactor, repo audits, … | Fable 5.2 High (Claude Code) · … | Opus 5.5
    High (Claude Code) · …". Do not edit the regions between `skills:models` markers.
  - `:76-78`, the helper bullet, outside the markers: "A helper agent that reads or searches runs
    on Haiku 5.5 in Claude Code, or the Mechanical / executor elsewhere; one that reviews follows
    Verifying in AGENTS.md. Name the model and / effort on every launch: a helper left on the
    default runs on the session's own model."
  - `:123-140` is WINDOW. `:130-131`: "Read usage, or the context size where the tool reports
    none, before a / stage, before launching agents and near the reserve." `:136-140` times an
    unattended executor apart: "give its estimate row "run": "executor", or "executor" in a stage
    table's / "Runs as" column, and read it with `calibration advise --run executor`."
  - `:142-157` is STAGE REPORTS. `:144-153`:

    ```
    - At each stage boundary, report one line and update the plan's status row:
      Stage 3 of 7 done: <what is verified>. Window 42% used. Left: 4 stages,
      about 1 h 10 min (likely estimates × 0.30, measured). Next: <stage>.
    - The time left is the sum of the remaining stages' likely run times,
      scaled by the time factor that `calibration advise` prints for the tool,
      model and plan that run the stages. Without a factor, give the sum and
      mark it "guess". Run it as `node <scope skill folder>/scripts/calibration.mjs
      advise --tool <tool> --model <model> --plan <plan> --plans plans` from the
      project root; in a project that
      `skills-setup` set up, the folder is `.agents/skills/scope`.
    ```

- `skills/scope/SKILL.md:117-120` sets the stage table of a `/scope` plan file. It has no "runs
  as" column yet:

  ```
    usable budget. Then one table with a row per stage, now and later alike:
    stage | status | done when | model, effort, tool and plan, as Opus 5.5
    High (Claude Code, Max 5x) | estimate, % of window (low / likely / high) |
    actual % | run time, estimated / actual | basis.
  ```
- `skills/scope/scripts/calibration.mjs:311` finds the column by its exact header:
  `const runsAs = col((c) => c === 'runs as');`, after lower-casing. A cell that reads `executor`
  makes an executor time sample (`:330`). `adviseTime` (`:376-389`) prints, for `--run executor`
  with fewer than 3 samples: "too few executor time samples (0 of 3): give run time as 0.5 to 6
  min, the measured range, not a scaled guess".
- `skills/scope/SKILL.md:248-252`, THIS SESSION'S MODEL: "Run this session as the Deep planner in
  the effort table in / references/estimates.md: it decides, routes and integrates."
- `skills/improve/SKILL.md:47`, in Phase 2: "… Name the model and effort on each launch, from the
  effort table in `.agents/skills/scope/references/estimates.md`: a subagent left on the default
  runs on this session's own model. …". `skills/improve/UPSTREAM.md` lists every local change to
  this vendored skill; its last line covers plan 039's change to this sentence. Any edit to the
  skill adds a line there.
- `template/AGENTS.md:69` (Long runs; `AGENTS.md:93` carries a copy): "One task per session: a long
  context is re-read on every call. On an unrelated request, past about 150k tokens, or after 4
  hours of activity, write the state into the plan file and continue in a fresh session. …".
  `node scripts/sync-agents-md.mjs` copies the policy sections from the template into
  `AGENTS.md`. "Activity" means clock hours in which the session made at least one call; only
  plan 036's Decision 1 says so today.
- What shows a session's age, checked on 2026-12-10 in Claude Code 2.1.341:
  - The system prompt gives the date only ("Today's date is 2026-12-10."), with no time of day.
  - The status line receives `cost.total_duration_ms`, but its output goes to the screen, not
    to the model.
  - The shell that the model's Bash tool runs has `CLAUDE_CODE_SESSION_ID` set, both in the
    desktop app and in the plain CLI (`claude -p`, checked with a one-line Haiku run).
  - The transcript is `~/.claude/projects/<project folder>/<session id>.jsonl`, or under
    `$CLAUDE_CONFIG_DIR` when that is set. It holds one JSON object per line, most with an ISO
    `timestamp` in UTC. The first timestamp is the session's start.
  - A hook could add the time to every prompt, but the skill set installs no hooks in projects.
  - Cursor and Codex were not checked.
- `node scripts/session-cost.mjs` printed on 2026-12-10, at `970320c`:

  ```
  core: 5822 tokens (5157 AGENTS.md, 310 routing, 355 descriptions; 7 skills, 3 listed)
  web: 6498 tokens (5157 AGENTS.md, 450 routing, 891 descriptions; 22 skills, 11 listed)
  motion: 6659 tokens (5157 AGENTS.md, 451 routing, 1051 descriptions; 35 skills, 12 listed)
  cli: 5821 tokens (5157 AGENTS.md, 309 routing, 355 descriptions; 7 skills, 3 listed)
  mobile: 6133 tokens (5157 AGENTS.md, 335 routing, 641 descriptions; 9 skills, 5 listed)
  swift: 6012 tokens (5157 AGENTS.md, 335 routing, 520 descriptions; 8 skills, 4 listed)
  ```

- Conventions: scripts in `skills/scope/scripts/` use Node built-ins only, as `calibration.mjs`
  does, because they are copied into every project. Tests use `node:test`; model the new test on
  `test/calibration.test.mjs`, which runs the script as a child process with `--file` pointing
  at a fixture.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines |
| New tests | `node --test test/session-age.test.mjs` | `# fail 0` |
| Generated regions | `node --test test/models.test.mjs test/livebench.test.mjs` | `# fail 0` |
| Name check | `node --test test/generic.test.mjs` | `# fail 0` |
| Policy copy | `node scripts/sync-agents-md.mjs --check` | exit 0 |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | a line starting `PASS` |

## Scope

**In scope** (the only files you should modify):
- `skills/scope/references/estimates.md` — STAGE REPORTS, and one new bullet in WINDOW
- `skills/scope/SKILL.md` — lines 117-120, the one sentence step 2 adds after them, and lines
  248-252 only
- `skills/scope/scripts/session-age.mjs` (create)
- `test/session-age.test.mjs` (create) and `test/fixtures/session-age/` (create)
- `skills/improve/SKILL.md` — line 47 only — and `skills/improve/UPSTREAM.md`, one new line
- `plans/041-close-the-open-harness-findings.md` and `plans/README.md` — this plan's row and the
  Status cells of rows H1 to H4

**Out of scope** (do not touch, even though they look related):
- `template/AGENTS.md` and `AGENTS.md`: Long runs keeps its wording, so the always-loaded rules
  do not grow.
- The PLANNING section of `estimates.md`, which says the Deep planner runs at xhigh only after a
  gap: Decision 1 changes the `/scope` session, not the Deep planner that writes a Deep plan.
- The regions between `skills:models` markers in `estimates.md`: `skills-setup models` writes them.
- `skills/scope/scripts/calibration.mjs`: it already reads the "runs as" column and `--run`.
  Plan 038's review noted that its `--plans` help does not name the column; that is later work.
- `skills/drive/scripts/run-log.mjs`: the runner keeps its one-line output.
- Any hook: the skill set installs none in projects.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with the
  in-scope paths you changed in `git add`. The author works on `main`, so skip the branch and pull
  request blocks.

## Steps

### Step 1: Record today's output

Run `node scripts/session-cost.mjs` and copy its six lines into your report. Then run Done
commands 1 to 6, 8 and 10, and record what each prints now. Done commands 7 and 9 need the
script and the test this plan creates, so they do not run yet.

**Verify**: the six lines match "Current state"; Done commands 1 to 6 print `0`, `1`, `0`, `0`,
`1` and `0`; Done command 8 prints `0`; `grep -c "| open |$" plans/README.md` prints `4`.

### Step 2: Scale each remaining stage by its own kind of run (H2)

In `skills/scope/references/estimates.md`, replace `:144-153`, quoted in "Current state", with:

```
- At each stage boundary, report one line and update the plan's status row:
  Stage 3 of 7 done: <what is verified>. Window 42% used. Left: 4 stages,
  about 1 h 10 min (2 interactive stages × 0.42, measured; 2 executor runs
  at 0.5 to 6 min each). Next: <stage>.
- The time left is the sum of the remaining stages' likely run times, each
  scaled as the time line of `calibration advise` for its kind of run says,
  not the usage line "scale estimates by". A stage
  whose "runs as" cell reads executor takes the executor line that advise
  prints, as WINDOW says; every other stage takes the default line. An
  executor stage with no measured factor counts 0.5 to 6 min, as that line
  says, and is not marked "guess". An interactive stage with no factor
  counts its likely run time, and the sum is marked "guess". Run it as
  `node <scope skill folder>/scripts/calibration.mjs advise --tool <tool>
  --model <model> --plan <plan> --plans plans`, with `--run executor`
  added for executor stages, from the project root; in a project that
  `skills-setup` set up, the folder is `.agents/skills/scope`.
```

Keep `--run executor` on one line in the second bullet and nowhere else in STAGE REPORTS, so the
Done check counts `1`.

Then, in `skills/scope/SKILL.md:117-120`, add a "runs as" column after "done when", and one
sentence after the table that gives its values. The header must read exactly `runs as`, because
`calibration.mjs:311` matches the whole header text:

```
  usable budget. Then one table with a row per stage, now and later alike:
  stage | status | done when | runs as | model, effort, tool and plan, as
  Opus 5.5 High (Claude Code, Max 5x) | estimate, % of window (low / likely
  / high) | actual % | run time, estimated / actual | basis.
  Runs as is executor for an unattended run of a written plan, and
  interactive for the rest.
```

**Verify**: `sed -n '/^STAGE REPORTS/,/^LOGS/p' skills/scope/references/estimates.md | grep -c -- "--run executor"` → `1`;
`grep -c "done when | runs as |" skills/scope/SKILL.md` → `1`.

### Step 3: Name the audit helpers' model from one rule (H4)

This step follows Decision 3. Replace this sentence in `skills/improve/SKILL.md:47`:

"Name the model and effort on each launch, from the effort table in
`.agents/skills/scope/references/estimates.md`: a subagent left on the default runs on this
session's own model."

with:

"Name the model and effort on each launch. A correctness or security helper reviews, so it
follows Verifying in `AGENTS.md`. Every other helper reads and searches, so it runs as the helper
bullet under the role table in `.agents/skills/scope/references/estimates.md` says: Haiku 5.5 in
Claude Code. A subagent left on the default runs on this session's own model."

The category split lives in this sentence only; the helper bullet in `estimates.md` does not
change. This step names no reviewer model: Decision 3 accepted that "Standard tier or above" in
Verifying leaves Opus 5.5 High or Medium to the session.

Add one line at the end of the local-changes list in `skills/improve/UPSTREAM.md`:

```
- Phase 2 names each audit helper's model by its job: correctness and security helpers review and follow Verifying, the others read and search on the model the scope skill's helper bullet names.
```

**Verify**: `grep -c "from the effort table" skills/improve/SKILL.md` → `0`;
`grep -c "audit helper" skills/improve/UPSTREAM.md` → `1`.

### Step 4: Write the session-age tests first (H3)

This step and steps 5 and 6 follow Decision 2. Write
`test/session-age.test.mjs` and its fixture, as the Test plan says, before the script exists.

**Verify**: `node --test test/session-age.test.mjs` → every test fails, because the script is
missing. Record that.

### Step 5: Write the session-age script (H3)

Create `skills/scope/scripts/session-age.mjs`, with Node built-ins only:

- Read the session id from `CLAUDE_CODE_SESSION_ID`, and the folder from `CLAUDE_CONFIG_DIR`, or
  `~/.claude` when that is unset or empty.
- Find `<folder>/projects/*/<id>.jsonl`, the first match.
- Read it line by line. Keep a line only when it parses as JSON and its `timestamp` is a string
  that parses as a date. Never print anything else from the file: a transcript holds the whole
  conversation.
- Take "now" from `--now <ISO time>` when given, for the tests, and from the clock otherwise.
- Print one line and exit 0:
  `session started 2026-12-10T10:05Z, 6 h 25 min ago, 3 hours of activity`
  The start is the earliest timestamp, to the minute, in UTC. The age is now minus the start.
  Hours of activity is the number of distinct UTC clock hours that hold at least one timestamp:
  the first 13 characters of each time after `new Date(t).toISOString()`, so a time written
  with an offset still counts in UTC. A count of one prints `1 hour of activity`.
- When a step fails, print one line that starts `session age unknown:` and names why: `no
  CLAUDE_CODE_SESSION_ID`, `no transcript for this session`, or `no timestamps in the transcript`.
  Exit 0 here too: the script reports, it does not fail.
- A comment at the top says what the script prints and that it reads only timestamps, as the
  comment at the top of `calibration.mjs` does.

**Verify**: `node --test test/session-age.test.mjs` → `# fail 0`; then, inside a Claude Code
session, `node skills/scope/scripts/session-age.mjs` → one line that starts `session started`.

### Step 6: Tell every session when to read it (H3)

In WINDOW in `skills/scope/references/estimates.md`, add this bullet right after the one that
starts "Read usage, or the context size" (`:130-131`):

```
- Hours of activity, which Long runs in AGENTS.md counts, are clock hours
  with at least one entry in the session's transcript, which every call
  writes. Read them with
  `node <scope skill folder>/scripts/session-age.mjs` each time you read
  usage. Where it prints "unknown", as outside Claude Code, write the start
  time from `date` into the task file at the start, and count from that.
```

**Verify**: `grep -c "session-age.mjs" skills/scope/references/estimates.md` → `1`.

### Step 7: Run the `/scope` session on the author's model (H1)

This step follows Decision 1. In `skills/scope/SKILL.md:248-252`, replace THIS SESSION'S MODEL,
quoted in "Current state", with:

```
THIS SESSION'S MODEL
Run this session on Opus 5.5 at extra high effort: it decides, routes and
integrates. Run it on Fable 5.2 High only when I ask for it. When neither
is available, use another model from the role table in
references/estimates.md at high effort, and say which.
The prompts it prints carry their own tiers.
If you are running below that, say so in your first reply.
```

Keep "Opus 5.5 at extra high effort" on one line, so the Done check finds it. Leave the PLANNING
section of `estimates.md` as it is: it sets the Deep planner that writes a Deep plan in a fresh
session, not this session.

**Verify**: `grep -c "Opus 5.5 at extra high effort" skills/scope/SKILL.md` → `1`;
`grep -c "Deep planner in the effort table" skills/scope/SKILL.md` → `0`.

### Step 8: Close the four rows, and run the gate

Set the Status cells of rows H1 to H4 to `fixed by plan 041`, and this plan's row in the
index table to `DONE`. Then run the gate and the session cost.

**Verify**: `grep -c "| open |$" plans/README.md` → `0`;
`node .agents/skills/drive/scripts/run-log.mjs -- npm test` → a line that starts `PASS`;
`node scripts/session-cost.mjs` → the six lines from step 1.

### Step 9: Fresh review

A fresh agent on Opus 5.5 High reviews the change. The session that started this plan gives it
the diff of the in-scope paths, new files included, and these criteria, never the executor's
report:

- `session-age.mjs` never prints transcript text other than times, whatever the file holds. Lines
  that are not JSON, or have no `timestamp`, are skipped without an error.
- Hours of activity is never more than the clock hours the session spans, and the script exits 0
  in every case.
- The script reads nothing outside the transcript folder, and only the transcript of the session
  named by `CLAUDE_CODE_SESSION_ID`.
- A plan file whose stage table follows the new `skills/scope/SKILL.md:117-120` header gives
  executor time samples: the reviewer writes one such file with three executor rows into a temp
  folder, runs `node skills/scope/scripts/calibration.mjs advise --tool "Claude Code" --model
  "Opus 5.5" --plan "Max 5x" --run executor --plans <that folder> --file <an empty file>`, and
  expects the third line to report 3 rows used. Each row needs what `calibration advise --help`
  asks of a stage-table row: a model cell such as "Opus 5.5 High (Claude Code, Max 5x)", an
  estimate "low / likely / high" with an actual that is one number, and a run time
  "<estimated> / <actual>" in minutes.
- STAGE REPORTS and WINDOW agree on how an executor stage is timed.
- `skills/improve/SKILL.md:47` names one source for each helper's model, and `UPSTREAM.md` records
  the change.
- THIS SESSION'S MODEL in `skills/scope/SKILL.md` says what Decision 1 records: Opus 5.5 at extra
  high effort by default, Fable 5.2 High only on the author's request, and a named fallback.
- `AGENTS.md`, `template/AGENTS.md` and the regions between `skills:models` markers are unchanged.

The reviewer runs the script on transcripts it writes itself, and writes its verdict to
`$TMPDIR/plan-041/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-041/review.txt"` → `BLOCKING: 0`.

## Test plan

Create `test/session-age.test.mjs`. It runs `skills/scope/scripts/session-age.mjs` directly
with `spawnSync('node', [SCRIPT, ...args])`, where `SCRIPT` is an absolute path built from the
test file's own folder. It does not go through `bin/cli.mjs`, which has no session-age command.
Take the path helpers from `test/calibration.test.mjs:14-16` (`HERE`, `resolve`, `join`).

Each test builds the child's environment from `process.env` with `CLAUDE_CODE_SESSION_ID`
deleted, because Claude Code sets it in the shell that runs the tests. Tests 1, 2 and 4 then
set it again. Each test sets `CLAUDE_CONFIG_DIR` to the absolute path of
`test/fixtures/session-age` and passes `--now`, so no test reads the real `~/.claude` or the
clock.

The fixture is `test/fixtures/session-age/projects/-fixture-project/fixture-session.jsonl`. It
holds entries at 10:05, 10:50, 12:10 and 15:59 UTC on 2026-12-10, one line that is not JSON, one
JSON line with no `timestamp`, and a `message` field that holds the text
`fixture-transcript-text`.

1. With `CLAUDE_CODE_SESSION_ID=fixture-session` and `--now 2026-12-10T16:30:00Z`, the script
   prints exactly `session started 2026-12-10T10:05Z, 6 h 25 min ago, 3 hours of activity` and
   exits 0.
2. The output of test 1 is exactly one line that starts `session started`, and it does not
   contain `fixture-transcript-text`. This test fails while the script is missing, because the
   output is then empty.
3. With no `CLAUDE_CODE_SESSION_ID`, it prints `session age unknown: no CLAUDE_CODE_SESSION_ID` and
   exits 0.
4. With `CLAUDE_CODE_SESSION_ID=missing-session`, it prints
   `session age unknown: no transcript for this session` and exits 0.

Run every test once before step 5 and record that it failed. A test that passes either way is
deleted.

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check prints anything, or a quoted line does not match its file.
- `node scripts/session-cost.mjs` prints any profile higher than in step 1.
- Inside Claude Code, `CLAUDE_CODE_SESSION_ID` is unset, or no transcript matches it: the
  mechanism that Decision 2 depends on has changed.
- A step's verification still fails after three rounds of fixes. The report says what in the plan
  may be wrong.
- The fix appears to need a change to an out-of-scope file.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.". Each decision is
  one question plus what waits on it, then the options with the recommended one first and marked
  "(recommended)", each with one short pro and one short con. An action gives the exact step or
  command.
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- `session-age.mjs` depends on two things that may change. Claude Code does not document the
  `CLAUDE_CODE_SESSION_ID` variable or the transcript path as stable. When either changes, the script
  prints "unknown" and the WINDOW fallback takes over, so nothing breaks, but the rule goes back
  to a wall-clock start time.
- The hours are read only when the session reads usage: before a stage, before launching agents
  and near the reserve. One long stage with no usage reading inside it does not check them.
- The same transcript holds each call's token counts. A later plan could make "past about 150k
  tokens" in Long runs observable the same way; the model is not shown its context size either.
- THIS SESSION'S MODEL now names Opus 5.5 and Fable 5.2 by hand. `skills-setup models` rewrites
  the effort and role tables from each LiveBench release, but not this line. When a refresh
  brings a newer model, check this line too.
- Plan 038's review left notes that this plan does not take: the `--plans` help in
  `calibration.mjs` and CALIBRATION ROWS in `estimates.md` do not name the "runs as" column, and a
  cell other than "executor" counts as interactive without a warning.
- A reviewer should check that the transcript is read for times only, and that STAGE REPORTS
  still reads as one rule after the edit.
