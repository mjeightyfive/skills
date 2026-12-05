# Plan 004: Print checks as one line and keep their full output in a log every agent can read

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. The reviewer who dispatched you maintains
> `plans/README.md`: do not edit it.
>
> **Drift check (run first)**: `git diff --stat 78f0d0b..HEAD -- skills/drive template/AGENTS.md AGENTS.md test/session-cost.test.mjs docs/agents.md README.md`
> If any of these files changed since this plan was written, compare the
> "Current state" excerpts against the live files before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Estimate**: Cursor Pro, 6 / 10 / 16 % (guess), 20 min to 1 h
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `78f0d0b`, 2026-12-05

## Why this matters

An agent reads the whole output of every command it runs, and every later call reads it again. One passing gate run in a consuming web repository prints 17 to 63 KB, about 4,000 to 16,000 tokens. The policy already says to spend tokens on checks that print a short pass or fail, but nothing makes the gate do that, and nothing says where the full output goes when a check fails. So agents either read everything or ask the author to paste logs.

What each tool keeps today:

- Cursor saves every terminal's output as a file under `~/.cursor/projects/<project>/terminals/<id>.txt`, with the command, its status and its exit code.
- Claude Code puts the output of a command it waits for into the conversation, shortened past a size limit, and saves a background task's output to a file.
- Codex keeps session logs under `~/.codex`.
- No tool shortens a passing run, and no tool can read a terminal outside it.

## Current state

- `template/AGENTS.md:124`, the opening of Verifying: "A check counts only if it could have failed. Spend tokens on checks that print a short pass or fail, and stop once the checks that cover the change pass."
- `template/AGENTS.md:134`: "- Use the repository's own checks, its `verify-<app>` skill included, before improvising one, and turn anything done by hand twice into a script."
- `skills/drive/SKILL.md:22` (step 1) proposes the toolset: the gate, the driver and what stays in CI.
- `skills/drive/SKILL.md:30` (Launch) says the run state, process ID and logs, goes in a temp folder.
- `skills/drive/SKILL.md:32` (Drive) says the helper prints one line per step and the evidence paths, nothing more.
- `skills/scope/references/unattended-runs.md:36-38`: one log file per run, ending with an exit marker (exit code, end time).
- `test/session-cost.test.mjs:7-14`: the budgets are core 4550, web 4700, motion 4700, cli 4550, mobile 4550 and swift 4550. `node scripts/session-cost.mjs` prints core at 4548.

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Gate | `npm test` | all pass |
| Session cost | `node scripts/session-cost.mjs` | every profile within its budget |
| Sync this repo's `AGENTS.md` | the snippet below | no output |

```bash
node --input-type=module -e "import {readFileSync,writeFileSync} from 'node:fs'; import {parsePolicySections,syncAgentsMd} from './bin/agents-md.mjs'; import {routingBlock} from './bin/cli.mjs'; const sections=parsePolicySections(readFileSync('template/AGENTS.md','utf8')); const r=syncAgentsMd(readFileSync('AGENTS.md','utf8'),{sections,routing:routingBlock('core')}); writeFileSync('AGENTS.md', r.body);"
```

## Scope

In scope: `skills/drive/scripts/run-log.mjs` (new), `test/run-log.test.mjs` (new), `template/AGENTS.md`, `AGENTS.md`, `test/session-cost.test.mjs`, `skills/drive/SKILL.md`, `skills/drive/UPSTREAM.md`, `docs/agents.md`, `README.md`.

Out of scope: every other file, including `skills/scope/` and `skills/improve/`, which another executor is editing at the same time. No new dependency.

## Git workflow

- Do not create or switch branches, and do not commit, stage, stash, reset or push. The author does that.
- Read-only git (`status`, `diff`, `log`, `show`) is fine.

## Steps

### Step 1: Write the runner

Create `skills/drive/scripts/run-log.mjs`, executable, Node built-ins only.

- Usage: `node .agents/skills/drive/scripts/run-log.mjs [--name <n>] [--tee] [--keep <k>] -- <command> [args...]`. `--name` defaults to the command's base name.
- The log folder is `$RUN_LOG_DIR`, or `$TMPDIR/<repo>-runs` (`os.tmpdir()` when `TMPDIR` is unset). `<repo>` is the base name of `git rev-parse --show-toplevel`, or of the current folder outside git. Create it if missing.
- The log file is `<name>-<YYYYMMDD-HHMMSS-mmm>.log`. It starts with the command, the folder and the start time. Then come stdout and stderr, merged, in arrival order. It ends with an exit marker: the exit code, the duration and the end time.
- `<name>-latest.log` points at the newest log from the moment the run starts, as a symbolic link, or a copy where links fail.
- On success it prints one line: `PASS <name> <duration> <log path>`.
- On failure it prints `FAIL <name> exit <code> <duration> <log path>`, then at most 20 lines. Those are the lines around the first one that matches a failure pattern (for example `FAIL`, `Error`, `error TS`, `failed`, `✖`, `✗`, `×`, `not ok`, `AssertionError`, `Traceback`, `panic`), or the last 20 lines when nothing matches.
- `--tee` also streams the output to the terminal as it arrives, for the author's own long runs such as a dev server.
- It keeps the newest `--keep` logs per name, 5 by default, and deletes older ones.
- It exits with the command's exit code, or 1 when the command cannot start. On SIGINT or SIGTERM it passes the signal on, writes the exit marker and exits.

**Verify**: `node skills/drive/scripts/run-log.mjs --name smoke -- node -e "console.log('ok')"` prints one line starting with `PASS smoke`, and the log it names ends with an exit marker holding exit code 0.

### Step 2: Test the runner

Create `test/run-log.test.mjs`. Every test sets `RUN_LOG_DIR` to a fresh folder under `os.tmpdir()` and deletes it afterwards.

- A passing command prints exactly one line, and the log holds the command's full output and the exit marker.
- A failing command passes its exit code through and prints the failure line.
- For 30 seeded random cases, with output from 0 to 5,000 lines and the failure at a random position or absent, the printed output has 21 lines or fewer. When a failure line exists, it is among them. Use a small seeded generator written in the test, with no dependency.
- After 7 runs with the same name, 5 logs remain, and `<name>-latest.log` holds the newest run's output.
- `--tee` writes the command's output to stdout as well.

Each test must be seen failing once with the code it checks removed or broken. For example, drop the excerpt cap, skip retention, or drop the exit-code pass-through. Restore the code afterwards.

**Verify**: `node --test test/run-log.test.mjs` passes.

### Step 3: Put the runner in the policy

In `template/AGENTS.md`, Verifying:

- Add this to the end of the opening paragraph (line 124): "The gate, and any other check that prints more than a screen, runs through `.agents/skills/drive/scripts/run-log.mjs`: it prints the result, the first failure and a log path, and the log holds the rest."
- Add this to the end of the bullet at line 134: "Before asking the author for output, reproduce it with the driver or read the run logs, the tool's saved terminal output, or `gh run view --log-failed`."

Then sync `AGENTS.md` with the snippet above. Run `node scripts/session-cost.mjs`, and raise each profile's budget in `test/session-cost.test.mjs` by the growth in the policy figure, rounded up to the next multiple of 10. The author approved this raise, and its reason goes in the README in step 5.

**Verify**: `npm test` passes, and `node scripts/session-cost.mjs` shows every profile within its new budget.

### Step 4: Teach the driver to log

In `skills/drive/SKILL.md`:

- In step 1's toolset paragraph (line 22), add: the gate runs through `run-log.mjs` (or prints the same shape on its own), so each run prints one line.
- In Launch (line 30), say that the instance's output goes to a log in the run folder.
- After Drive (line 32), add a **Logs** bullet. A failed step prints what it expected and what it saw, plus the paths of that run's logs. Those are the app's output and, for a web UI, the browser console errors and failed requests the harness recorded, with at most 20 matching lines. The agent debugs from these, not by asking the author.

Add one line to the local-changes list in `skills/drive/UPSTREAM.md` for these changes and for the new script.

**Verify**: `npm test` passes.

### Step 5: Document it

- `docs/agents.md`: add a section `## Where does command output go?` after "Enforcement is not portable". Give one line per tool, from "Why this matters" above, then one line on the runner and its log folder.
- `README.md`, "Where do the tokens go?": add one sentence. A passing gate run in a consuming repository printed 17 to 63 KB, about 4,000 to 16,000 tokens, so the gate runs through a runner that prints one line and keeps the rest in a log. Do not name the repository.
- `README.md`, "What does the skill set cost?": update the core and web figures to the new `session-cost` numbers, and say that the budget rose for the runner rule because one gate run costs more than the rule.
- Write in plain English: full sentences of about 20 words, common words, and the problem first. `node skills/plain-english/scripts/skim.mjs --flags README.md docs/agents.md` exits 0.

**Verify**: `npm test` passes.

## Test plan

`test/run-log.test.mjs` as in step 2. The existing tests cover the policy sync, the budgets and the generic check.

## Done criteria

- [x] `npm test` passes.
- [x] `node skills/drive/scripts/run-log.mjs --name gate -- npm test` prints one line starting with `PASS gate`.
- [x] `node skills/drive/scripts/run-log.mjs --name bad -- node -e "for (let i=0;i<500;i++) console.log('line '+i); console.error('Error: boom'); process.exit(3)"` exits 3 and prints 21 lines or fewer, including `Error: boom`.
- [x] `git status --short` lists only files in scope, plus files of plan 005 written by the other executor.

## STOP conditions

- A drift check mismatch.
- A step's verification still fails after three rounds of fixes. Report what was tried. The plan, not a fourth attempt, is then what needs fixing.
- A test fails in a file outside your scope. It may be the other executor's unfinished work: report it instead of fixing it.
- Any step needs a git command that changes state, a new dependency, or an edit outside scope.

## Report back

End with **Needs you**, **Changed**, **Found** and **Not verified**, under 300 words. Name every test you saw failing first and how you broke it.

## Fix round 1, 2026-12-05

A review that ran the runner on real test output found flaws that this plan's own checks missed. The excerpt rule took the first line matching a broad pattern, so passing lines such as "0 failed pages" won over the real error. Fix each unit below, and touch only the files its scope names. The author chose all the recommended fixes, including the policy wording and two new rules.

**Drift check:** `git log -1 --format=%h` prints `78f0d0b`, and `git status --short` lists only the work of plans 004 and 005.

### Unit 1: the failure excerpt shows the failure

- **Scope:** `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`, `test/fixtures/run-log/` (new).
- In the excerpt only, remove ANSI colour codes, keep only the text after the last carriage return on each line, and cut each line to 300 characters. The log keeps the raw output.
- Pick at most 20 lines, without repeats, in this order: up to 8 lines that match a strict failure pattern at the start of the line (after spaces), each with the line after it, then the last 12 lines. Keep the patterns in one array, for example `not ok`, `✖`, `✗`, `×`, `FAIL`, `Failed:`, `Error:`, `AssertionError`, `error TS<digits>`, `Traceback`, `panic:` and `ERR!`. Tune the list until every fixture below passes.
- **Fixtures, which are the specification:**
  - a live `node --test` run of a temporary test file with one failing `assert.equal`, generated by the test itself;
  - saved real output under `test/fixtures/run-log/`: a turbo-style run with one vitest failure among passing tasks whose lines contain decoys such as `0 failed pages` and `✓ failed submission`; a vitest failure; a `tsc` error. Copy real output read-only from logs on this machine, and replace every package, project and person name with generic ones such as `@app/web`.
- Each fixture test asserts three things: the real failure line, such as the assertion or the `expected`/`received` line, is in the excerpt; the excerpt has 21 lines or fewer; and no line is longer than 300 characters.

### Unit 2: the runner refuses git and gh

- **Scope:** `run-log.mjs`, its test, `docs/agents.md`.
- When the command's program, by base name, is `git` or `gh`, print one line saying the author runs those, and exit 2 without running it. `docs/agents.md` says the runner does not replace a tool's deny rules.

### Unit 3: logs are never lost

- **Scope:** `run-log.mjs`, its test.
- The default name is the program's base name plus its first argument that does not start with `-`, joined by `-`, keeping only letters, digits, dots, underscores and dashes. Examples are `pnpm-test` and `npm-test`.
- Prune only files named exactly `<name>-<timestamp>.log`, so `gate` never touches `gate-fast`. Order them by the timestamp in the name, and never delete the current run's log. A `--keep` below 1 counts as 1.

### Unit 4: stopping the runner stops everything it started

- **Scope:** `run-log.mjs`, its test.
- Start the command in its own process group. On SIGINT or SIGTERM, send the signal to the whole group and wait up to 5 seconds for it to exit, then send SIGKILL to the group. Write the exit marker and exit with 128 plus the signal number.
- **Tests:** after SIGTERM the runner exits 143, and a grandchild started by `sh -c 'sleep 30 & wait'` is gone. A command that cannot start exits 1 and prints a FAIL line. Each test is seen failing with its handler removed.

### Unit 5: easier to call and safe to write

- **Scope:** `run-log.mjs`, its test.
- Accept a command without `--`. The first argument that is not one of the runner's own options starts the command.
- If the log folder cannot be created or written, fall back to `os.tmpdir()/<repo>-runs`, and then to running with no log and one warning line. Never stop before the command runs.
- Create the folder with mode 0700 and each log with mode 0600.

### Unit 6: the policy wording and two new rules

- **Scope:** `template/AGENTS.md`, `AGENTS.md` (by the sync snippet), `test/session-cost.test.mjs`, `README.md`.
- In the opening of Verifying, replace the runner sentence with: "Run the gate, tests, type checks, builds and installs as `node .agents/skills/drive/scripts/run-log.mjs -- <command>`. It prints one line, or the failure lines and a log path."
- In the "Use the repository's own checks" bullet, replace the added sentence with: "Before asking the author for output, rerun the command through the runner, or reproduce it with the driver, and read the log."
- At the end of the "Pick the test by the change" bullet, add: "While fixing, run the narrowest check that covers the change first, such as one test file or one package, and the full gate last."
- In the fresh-agent bullet, after its first sentence, add: "The verifier tries to break the change by running it on real inputs, on another model family where the tool offers one."
- Sync `AGENTS.md`. Raise each profile's budget by the new policy growth, rounded up to a multiple of 10, and update the README's cost figures.

### Unit 7: the docs, scope and this plan

- **Scope:** `docs/agents.md`, `skills/scope/SKILL.md`, `skills/drive/UPSTREAM.md`, this plan's STOP conditions.
- **`docs/agents.md`:** the line saying no tool shortens a passing run contradicts the Claude Code line above it. Say instead that no tool shortens a passing run to one pass or fail line.
- **`scope`, the script rule:** replace the test that uses "judge", "decide", "assess" or "summarise" with: "If two correct runs must give the same output, it is a script."
- **`scope`, STAGE THE WORK:** where the rule about briefs says "chunk", say "stage".
- **`scope`, DECIDE THE SHAPE:** add "Parallel writers that share a gate run in separate clones, or the smaller one runs first."
- **`skills/drive/UPSTREAM.md`:** add one line for units 1 to 5.
- **This plan's STOP conditions:** replace "run it again once after a minute, then report it instead of fixing it" with "report it instead of fixing it". A retry after a wait is what Verifying forbids.

### Verification for this round

- `node skills/drive/scripts/run-log.mjs --name gate -- npm test` prints `PASS gate`.
- `node scripts/session-cost.mjs` shows every profile within its budget.
- `node skills/plain-english/scripts/skim.mjs --flags README.md docs/agents.md` exits 0.
- Every new test was seen failing once with the code it checks removed.

**STOP conditions:** three failed rounds on one unit, then report what in this plan may be wrong. Also stop for any git command that changes state, a new dependency, or an edit outside the scopes above.

**Report back:** for each unit, the verdict, the evidence (a command and its output), and the tests seen failing, under 400 words.

## Fix round 2, 2026-12-05

A review on another model family broke round 1 with real output, and a run reproduced each case. This is round 2 for unit 1. If unit 1 fails a third time, stop and report what in its design is wrong.

### Unit 1b: the excerpt keeps the end of the output, and sees errors anywhere in a line

- **Scope:** `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`, `test/fixtures/run-log/`.
- **Line splitting:** split lines on `\r\n` and `\n`. Inside a line, keep only the text after the last bare `\r`. Strip every ANSI escape sequence, not only colour codes.
- **Line order:** the last 8 lines are always included. The other slots, up to 20 lines in all, take the first matching lines in log order, each with the line after it. The output shows matches first, then the tail, with no repeats.
- **Matches:** a match may sit anywhere in a line: `error TS<digits>`, any `<Word>Error:` (such as `TypeError:`, `ValueError:` or `AssertionError`), `npm error`, `Traceback`, `FAIL`, `✖`, `✗`, `not ok` and `panic:`.
- **Fixtures,** each asserting that the real error line is in the excerpt, at 21 lines or fewer:
  - a `set -e` script with 8 `Error: retrying` lines before a failing `cp`;
  - node:test with 9 decoy `Error:` lines;
  - CRLF output;
  - lines starting with cursor codes (`\033[2K\033[1G`);
  - a turbo-style run with a tsc error (`src/a.ts(3,7): error TS2322: …`) first and 30 passing lines after it;
  - an early node `TypeError`;
  - a Python traceback ending in `ValueError`.

### Unit 3b: names and pruning never lose a log

- **Scope:** `run-log.mjs`, its test.
- **Default name:** the program's base name plus its first two arguments that do not start with `-` (for example `npm-run-lint`). Names longer than 60 characters are cut, and an 8-character hash of the full name is added.
- **Pruning:** only finished logs are pruned, meaning those with an exit marker. A run in progress is never deleted. Pruning errors are caught, and the runner always prints its PASS or FAIL line and exits with the command's code.
- **Modes:** do not change the mode of a `RUN_LOG_DIR` the runner did not create.

### Unit 2b: refusal ignores case

- **Scope:** `run-log.mjs`, its test.
- Compare the program's base name to `git` and `gh` in lower case.

### Unit 8: tests for the mutations that survived

- **Scope:** `test/run-log.test.mjs`.
- Add tests for each of these:
  - the cap on matched lines;
  - the line after each match;
  - the SIGKILL to a child that ignores SIGTERM, after 5 seconds;
  - SIGINT, which exits 130.
- Each test is seen failing with its behaviour removed.

**Verification:** run `npm test` through the runner and expect `PASS gate`. Then run the 7 fixture cases above through the CLI itself, and in each one the real error line is printed.

**Coordinator state, for resuming:**
- Done: round 1. Round 1 policy growth is +138 tokens over `78f0d0b`, and the budgets are +140.
- Next: round 2 in Cursor. Then my reproductions, an adversarial review on Claude, and the commit blocks.
- After the author pushes: run `update` in each consuming repository with its profile, run their gates through the runner, and print their commit blocks.

### Unit 2c: read-only git and gh are allowed (the author's clarification, after round 2)

- **Scope:** `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`, `docs/agents.md`.
- **The goal:** efficient local work that never changes the repository's history, its upstream or an outside service. So the runner runs read-only git and gh, and refuses everything else, using a list of allowed subcommands.
- **git:** these subcommands are allowed: `status`, `diff`, `log`, `show`, `blame`, `rev-parse`, `ls-files`, `grep`, `describe`, `shortlog`, `branch --show-current` and `remote -v`. A call with only flags, such as `--version`, is allowed too. Skip global options such as `-C <path>`, `-c <key=value>` and `--no-pager` to find the subcommand.
- **gh:** these are allowed: `run view`, `run list`, `pr view`, `pr list`, `pr checks`, `pr diff`, `issue view`, `issue list` and `repo view`. `api` is allowed only without `-X`/`--method` other than GET, and without `-f`, `-F`, `--field` or `--input`.
- **Everything else** exits 2 with one line naming the refused subcommand and saying the author runs it. Compare names in lower case.
- **Tests:** `git status` in a temporary repository and `git --version` run. These exit 2: `git commit`, `git push`, `GIT push`, `git -C x push`, `gh pr create`, `gh api -X POST x` and `gh api -f a=1 x`.
- **`docs/agents.md`:** the runner runs read-only git and gh and refuses the rest. It does not replace a tool's deny rules, because `env git` and `sh -c` still get past it.

## STOP after round 2 and unit 2c, 2026-12-05: two design choices for the author

A third review broke unit 1 again, which hits this plan's three-round STOP condition. It also found holes in unit 2c's allowed list. The cause is the design, not the code: both units guess, with patterns, at things that each tool defines in its own way.

**Unit 1, the excerpt.**
- A fixed list of failure patterns misses each new tool's error format. Round 3 missed a plain node `Error:` under a deep stack, eslint's lowercase `error`, and Rust's `error[E0308]`.
- **Option chosen when the author approves:** the excerpt is the last 20 lines plus the log path. The gate uses each tool's own failure-only output, such as turbo's `--output-logs=errors-only` or a test reporter that prints only failures, so the tail holds the error. The agent searches the log when it does not.

**Unit 2c, git and gh.**
- Parsing git's and gh's arguments is an arms race. These were allowed although they write or run code:
  - `gh api --raw-field` and bundled short flags such as `-iXPOST`;
  - `git log --output=<file>` and `git diff --output=<file>`;
  - `git -c core.fsmonitor=<command>`;
  - `gh pr view --web`.
- **Option chosen when the author approves:** the runner refuses every git and gh command except the exact shape `gh run view <number> --log-failed`. Agents run other read-only git directly, where the tool's deny rules still apply.

**Fixes for the next round, whatever is chosen:**
- Anchor the exit-marker check to the end of the log, so a run in progress is never pruned.
- Treat `\r\r\n` as a line end.
- Match before cutting lines to 300 characters.
- Delete the tests' temporary folders.
- Add tests that kill the 6 mutations that survived: the tail size, the branch block, the `panic:`/`npm error`/`not ok` patterns, the copy fallback for `latest`, the git `--` handling, and the mode of each log.

## Fix round 3, 2026-12-05: the author's decisions

The author chose both recommended designs, with two changes:

- A failure prints the last 20 lines by default, and an agent can ask for more or fewer when it debugs.
- Read-only git and gh commands are allowed. Commands that write to a remote or a service are not run by default. The agent prints them with one line on what each does, and runs them only after the author says yes.

The coordinator has already written the policy, the drive skill, the docs and the budgets for these decisions. This round changes only the runner, its tests and its fixtures.

**Scope:** `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`, `test/fixtures/run-log/`. Nothing else.

### Unit 9: a failure prints the last lines, and `--lines` changes how many

- Remove `FAILURE_PATTERNS`, `isFailure`, `TAIL` and the matching in `excerpt`.
- A failure prints the `FAIL` line, then the last N lines of the output. N is 20 by default.
- New option `--lines <n>`, a whole number of 0 or more, sets N. `--lines 0` prints the `FAIL` line only. A value that is not a whole number stops with `--lines needs a whole number` and exit 1, like `--keep`.
- Blank lines at the end of the output are dropped before the last N are taken.
- Lines split on `\r*\n`, so `\r\r\n` ends one line. Within a line, the text after the last `\r` is kept, so a progress bar shows its final state. Colour and cursor codes are removed, then each line is cut to 300 characters.
- A pass still prints one line.
- Update the usage comment at the top of the file.

### Unit 10: git and gh are refused, apart from one read

- Remove `GIT_SIMPLE`, `GIT_VALUE_OPTIONS`, `BRANCH_BLOCK`, `GH_ACTIONS`, `GH_VALUE_FLAGS` and every function that parses git or gh arguments.
- When the program's base name, in lower case, is `git` or `gh`, the runner refuses it before it starts anything and writes no log. The one exception is exactly `gh run view <digits> --log-failed`, four arguments after `gh`, in that order.
- The refusal prints this to stdout and exits 2:
  `Refused: the runner does not run git or gh, apart from gh run view <number> --log-failed. Run a read-only git or gh command directly. Print a command that writes to a remote or a service, with one line on what it does, and run it only on the author's yes.`

### Unit 11: an unfinished log is never pruned

- `hasExitMarker` reads only the end of the file, at most the last 512 bytes, and accepts the marker only as the file's last line: `exit: <digits> duration: <digits>ms end: <text>` followed by one newline.
- A log whose output has a marker-like line in the middle, with no marker at the end, is kept.

### Unit 12: the tests

- Delete or rewrite every test that asserts pattern matching. These include the excerpt tests for node:test, turbo, vitest, tsc, TypeError, traceback, set -e and the decoys, "matched lines stay inside the remaining slots" and "the excerpt includes the line after a match". Delete each fixture that no test reads any more. List each deleted or rewritten test in the report, with the reason "the author replaced pattern matching with the last N lines".
- Delete or rewrite every git and gh test to match unit 10.
- New tests, each seen failing once with the code it checks undone:
  - 50 numbered lines and exit 1 print the `FAIL` line, then lines 31 to 50, and nothing else.
  - `--lines 5` prints the last 5 lines. `--lines 0` prints the `FAIL` line only. `--lines x` exits 1 with the message.
  - Trailing blank lines are dropped. `\r\r\n` and `\r\n` output keeps every line. A progress line shows its final state. A 1,000-character line is cut to 300.
  - A seeded random loop: for random output sizes and random N, the printed output is never more than N + 1 lines.
  - `git status`, `git log`, `/usr/bin/git push`, `GIT status`, `gh pr create` and `gh run view 12 --log-failed --web` exit 2, print the refusal, and write no log.
  - `gh run view 123 --log-failed` runs. Put a fake `gh` script first on `PATH` in a temp folder, so no real gh and no network is used.
  - An unfinished log with a marker-like line in the middle survives pruning.
  - `latest` falls back to a copy when a link cannot be made, and the copy holds the newest output.
  - Each log file has mode 0600, and a folder the runner creates has mode 0700.
- Every test makes its folders with `mkdtempSync` and removes them when it ends. No test uses a fixed folder name such as `fix-004c`.

### Verification for this round

- `node --test test/run-log.test.mjs` passes, then `node skills/drive/scripts/run-log.mjs --name gate -- npm test` prints `PASS gate`.
- After the gate, `ls -d "$TMPDIR"/fix-004*` finds nothing.
- `grep -nE "FAILURE_PATTERNS|GIT_SIMPLE|GH_ACTIONS|BRANCH_BLOCK" skills/drive/scripts/run-log.mjs` finds nothing.

**STOP conditions:** a unit still failing after three rounds of fixes, any git command that changes state, any download or `npx`, a new dependency, or an edit outside the scope above.

**Report back:** for each unit, the verdict and the evidence, a command and its output. Then the tests deleted or rewritten with their reasons, and the tests seen failing. Under 400 words.

## Fix round 3b, 2026-12-05: the review of round 3

A fresh review found the runner correct, but two tests unsafe or empty. The coordinator has fixed the policy wording. This round changes only the tests and two small parsing points.

**Scope:** `skills/drive/scripts/run-log.mjs`, `test/run-log.test.mjs`. Nothing else.

### Unit 13: the prune test checks the name

- In "prune keeps the current log and leaves a longer name alone", the longer-name log `keep-fast-…log` has no exit marker, so it is never pruned whatever the name filter does.
- Give that log a finished exit marker as its last line, so a prune that ignored names would delete it. See the test fail with the name filter removed from `prune`.

### Unit 14: no test can reach the real git or gh

- "git and gh are refused apart from one read" runs inside the real repository with the real `git` and `gh` on `PATH`. If the refusal broke, the test would run `git push` against the real remote.
- Rewrite it so that:
  - it runs in a folder made with `mkdtempSync`, with `GIT_CEILING_DIRECTORIES` set to that folder's parent;
  - `PATH` starts with a temp `bin` folder that holds fake `git` and `gh` scripts, which append their arguments to a calls file and exit 0;
  - the absolute-path case uses the absolute path of the fake `git`, not `/usr/bin/git`;
  - every refused shape exits 2, prints the refusal, writes no log, and leaves the calls file empty;
  - `gh run view 123 --log-failed` calls the fake `gh` once, with exactly those arguments.
- Check every other test the same way. No test may start the real `git` or `gh`.
- See the test fail with the refusal removed, and confirm the fake recorded the call, not the real program.

### Unit 15: `--lines` and `--keep` take digits only

- Accept a value only when it matches `^\d+$`. Reject `""`, `0x3`, `1e2`, ` 2 ` and `-1` with the existing message and exit 1.
- Add a test for these values, seen failing with the old check.

### Unit 16: output that ends in `\r` keeps its last line

- When the output ends with a progress line and a `\r` but no newline, the excerpt shows that line's final state, not an empty line.
- Remove trailing `\r` characters before taking the text after the last `\r`.
- Add a test, seen failing with the old code.

### Verification for this round

- `node --test test/run-log.test.mjs` passes, then `node skills/drive/scripts/run-log.mjs --name gate -- npm test` prints `PASS gate`.
- `grep -n "/usr/bin/git" test/run-log.test.mjs` finds nothing.

**STOP conditions:** a unit still failing after three rounds of fixes, any git command that changes state, any download or `npx`, a new dependency, or an edit outside the scope above.

**Report back:** for each unit, the verdict, the evidence (a command and its output), and the tests seen failing. Under 300 words.

## Result, 2026-12-05

- Round 3b passed: an Opus review found no fault in units 13 to 16, and every new test failed with its code undone.
- The Opus review's one blocking point was the Long runs sentence, which let a destructive step run after a yes. The coordinator split it: destructive steps are printed only, and a write to a remote or a service runs only after the author says yes. A Grok review then found nothing that blocks the merge.
- The coordinator also added three test cases the review asked for, each seen failing with its code undone: the prune name anchor, a run number that is not digits, and removal of the fallback folder.
- All four done criteria were run and hold.
- Non-negotiable items 2 and 3 in `template/AGENTS.md` changed. That text is copied only when a project is set up, so repositories that already exist keep their old wording until someone edits it.
- Left open, not blocking: a run whose last output line looks like the exit marker can be pruned while it runs; a folder named `<name>-latest.log` sends the log to the fallback folder; `git.exe` and `gh.exe` are not refused; every output line is held in memory; the copy-fallback test edits the runner's source text; and the tests need Node 22.15 or later and macOS `chflags`, while `engines` says Node 20.
