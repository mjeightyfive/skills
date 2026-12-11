# Plan 043: Hand executor steps to Codex from Claude chat, and read the Plus limits

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat f46adeb -- skills/scope skills/preflight skills/drive test/fixtures/codex-usage test/codex-usage.test.mjs`
> This compares the plan's commit with the working tree, so it also shows uncommitted edits. The output must be empty.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex, started from Claude chat through the Codex plugin) · Opus 5.5 Medium (Claude Code, when Plus runs out) · review: Opus 5.5 High (Claude Code)
- **Estimate**: execute in Codex on Plus: unknown, no rows; this run gives the first ones. On Max 5x, if Plus is used up: 2 / 4 / 7 % of the 5-hour window on Opus 5.5 Medium (guess scaled by 0.98, measured), review included. Run time 0.5 to 6 min per executor run (the measured executor range), plus 20 to 40 min for the review and checks in the Claude session (guess scaled by 0.42, measured).
- **Risk**: LOW — one new script that only reads, one new reference, and two short edits to the scope skill. No change to the routing table or to `bin/`.
- **Depends on**: none for the files. To start this plan's executor from Claude chat, the author first installs the Codex CLI on the PATH and the Codex plugin for Claude Code.
- **Category**: dx
- **Planned at**: commit `f46adeb`, 2026-12-11

## Stage table

Before the run, the Codex 5-hour window read 0 % at 11:40 UTC on 2026-12-11. The weekly window
was not read. After the run, at 12:06 UTC, `codex-usage.mjs` read the 5-hour window at 6 % and
the weekly window at 1 %. The only other Codex run that day ended at 11:13 UTC, before the first
reading.

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Steps 1 to 7 | done 2026-12-11, 11:59:58 to 12:05:17 UTC. Step 6 failed inside the Codex sandbox and passed outside it, 386 of 386 tests | Done criteria pass | executor | gpt-6.2-sol Medium (Codex, Plus) | unknown | 6 | 0.5 to 6 min / 5 min | no Codex rows before this run, so no estimate. The actual is the 5-hour window, 0 % to 6 %, and may include use by ChatGPT's other agent features. The weekly window read 1 % after; its before reading is unknown. |
| Review fixes: reject a `--timeout` over 2147483 s, stop the child with SIGTERM, and add two tests and `fake-launcher.mjs` | done 2026-12-11, 12:17 to 12:28 UTC, 388 of 388 tests | 13 of 13 new tests pass, each new one seen to fail first; a fresh review finds nothing blocking | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 4 | unknown | 15 min / 11 min | guess scaled by 0.98 for usage and 0.42 for time, measured. The Max 5x window was not read before or after. |

## Goal

After this plan, a Claude Code session that reaches a step whose executor is a Codex model
starts that model from the chat itself. It uses the Codex plugin for Claude Code when the
plugin is installed, and `codex exec` when it is not. Before and after each run, the session
reads the current ChatGPT Plus limits at no token cost. "Once Plus runs out" becomes a measured
check, and every Codex run leaves a calibration row.

## Why this matters

The routing table already sends most executor steps to Codex on ChatGPT Plus: gpt-6.1-terra
Low for small steps, gpt-6.2-sol Medium for steps with several parts, and gpt-6-astra High for
a retry. But no skill says how to start Codex, and `/scope` tells a session to run each chunk on
the table's executor "in this tool". Claude Code cannot run a Codex model as its own subagent,
so every such step ran on Opus instead. On 2026-12-11, Plus showed 100% left on both its limits,
and every plan since 021 says "In Codex on Plus: unknown, no rows". The author pays for Plus to
take executor work off the Max 5x window, and wants to start that work from Claude chat. This
plan makes that happen and measurable.

## Current state

- `skills/scope/SKILL.md` — the `/scope` procedure. Two passages matter:
  - `skills/scope/SKILL.md:31-52`, the REFERENCES list. It ends with:
    ```
    - PROMPTS FOR OTHER SESSIONS, references/prompts.md: when work goes to
      other sessions, windows or tools.
    ```
  - `skills/scope/SKILL.md:172-175`, the start of ROUTE EACH CHUNK:
    ```
    ROUTE EACH CHUNK
    - Give each chunk the tier whose Work column in the effort table in
      references/estimates.md fits it, and run it on that row's executor,
      model and effort, in this tool. Search and reading are Mechanical work.
    ```
- `skills/scope/references/estimates.md` — estimate and usage-window rules. Its WINDOW section
  starts at line 123 with `WINDOW`. Its last bullet, at line 142, starts `- An unattended
  executor's run time is timed apart`. The tables between `<!-- skills:models:...:begin -->`
  and `...:end -->` markers are generated by `skills-setup models`. Never edit inside them.
- `skills/scope/references/prompts.md` — how to print prompts for the author to paste into
  other tools. It stays as it is. The new routes are for a session that starts Codex itself.
- `skills/scope/scripts/session-age.mjs` — the exemplar for the new script. It uses Node
  built-ins only and opens with a comment block that says what it reads and prints. It prints
  one line, or `... unknown: <why>` on any failure, and exits 0 either way. Match it.
- `test/session-age.test.mjs` — the exemplar for the new test. It spawns the script with
  `spawnSync`, controls the environment, and asserts the exact printed line. Match it.
- **The Codex plugin for Claude Code** (`openai/codex-plugin-cc`, Apache-2.0, published by
  OpenAI). Read from its source on 2026-12-11; it is not installed on this machine yet.
  - It adds the subagent `codex:codex-rescue` and the commands `/codex:rescue`,
    `/codex:status`, `/codex:result`, `/codex:cancel`, `/codex:review` and `/codex:setup`.
  - Another agent starts it with the Agent tool, `subagent_type: "codex:codex-rescue"`, and
    the request as the prompt. Flags travel as words in that prompt: `--model <name>` and
    `--effort <level>`. The subagent runs on Sonnet and makes one Bash call to the plugin's own
    script, so its Claude cost is small.
  - A rescue task runs Codex with `approvalPolicy: "never"`, in the workspace root of the
    Claude session's folder. Its sandbox is `workspace-write` only when the request carries
    `--write`, and `read-only` otherwise. The subagent adds `--write` by itself unless the request
    looks like review or research, so write it out.
  - For a long, multi-step request the subagent may start the job in the background and answer
    "started in the background as <job id>" before Codex ends. `--wait` in the request stops
    that choice.
  - A Codex run has ended only when its log has an `event_msg` line of type `task_complete`. It uses the signed-in ChatGPT account,
    and its use counts against the Plus limits.
  - It finds Codex as `codex` on the PATH only, and starts `codex app-server`.
  - Its Stop hook, the "review gate", is off unless `/codex:setup --enable-review-gate` turns
    it on. Leave it off: the plugin's own README warns that it drains the limits.
- **`codex exec`**, the fallback route. Checked on 2026-12-11 with codex-cli 0.174.0-alpha.17:
  `codex exec -m gpt-6.1-terra -c model_reasoning_effort=low -s read-only
  --skip-git-repo-check -o <file> "<prompt>"` wrote the final message to `<file>` and exited
  0. A trivial prompt used about 9,000 tokens, because Codex reads `AGENTS.md` first.
  `codex exec --help` lists `-m`, `-c`, `-s` (with `workspace-write`), `-C` and `-o`, and
  `approval_policy=never` is a valid value.
- **Reading the Plus limits at no token cost.** `codex app-server` speaks JSON-RPC, one JSON
  object per line, on stdin and stdout. Checked on 2026-12-11: after
  `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"clientInfo":{"name":"<name>","version":"1.0.0"}}}`
  and `{"jsonrpc":"2.0","method":"initialized"}`, the request
  `{"jsonrpc":"2.0","id":2,"method":"account/rateLimits/read"}` got an answer with `"id":2`
  whose `result` holds, among other fields (shortened here):
  ```json
  {"accountId":"...","rateLimits":{"limitId":"codex","primary":{"usedPercent":0,
   "windowDurationMins":300,"resetsAt":1797005613},"secondary":{"usedPercent":0,
   "windowDurationMins":10080,"resetsAt":1797592413},"planType":"plus",
   "rateLimitReachedType":null},"rateLimitsByLimitId":{"codex":{...the same...}}}
  ```
  `primary` is the 5-hour window, `secondary` the weekly one, and `resetsAt` is in Unix
  seconds. Codex's own logs also hold readings, but they are only as fresh as the last run, and
  some of their lines are `"limitId":"premium"` readings with both windows null. Do not read
  the logs.
- **Codex logs record what really ran.** Each run writes
  `~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<id>.jsonl`. Its `turn_context` line has
  `model`, `effort`, `sandbox_policy`, `approval_policy` and `cwd`. A model asked which model
  it is may name another one, so trust this line.
- `.agents/skills/drive/references/long-commands.md` — how a command runs in the background
  through `run-log.mjs --timeout <seconds> --name <name> -- <command>`.
- `.agents/skills/preflight/references/needs.md` — the `usage` key takes a list of windows,
  each with `name`, `estimateHigh`, `reserve`, `command` and `pattern`. `command` is one
  string, declared at `skills/preflight/scripts/preflight.mjs:582` and run in a shell.
  `--mode unattended` also needs a `run` key with `deadlineMinutes` and `idleExitMinutes`, and
  `--usage-used <percent>` replaces the reading of the first `usage` window. `pattern` is a regular
  expression with one group around the used percent. The `tools` key takes `name` and
  `install`.
- Writing style for skill files: plain text with section names in capitals, a first sentence
  under each that says what the section is for, sentences of about 20 words, and bullets. See
  `skills/scope/references/prompts.md`. The repository is name-free: no person, no project,
  and no absolute home path (`test/generic.test.mjs` checks). Write `~/.codex`, never a full
  `/Users/...` path, and never name a fixture folder `home`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| New tests | `node --test test/codex-usage.test.mjs` | exit 0; the summary reads `tests 13` and `fail 0` (Node 26 prints `ℹ fail 0`) |
| Links and names | `node --test test/skill-links.test.mjs test/generic.test.mjs` | exit 0, `fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |
| Live reading | `node skills/scope/scripts/codex-usage.mjs` | one line starting `codex usage plan plus:` |

## Scope

**In scope** (the only files you should modify):
- `skills/scope/scripts/codex-usage.mjs` (create)
- `test/codex-usage.test.mjs` (create)
- `test/fixtures/codex-usage/fake-app-server.mjs` (create)
- `test/fixtures/codex-usage/fake-launcher.mjs` (create, added by the review fixes)
- `skills/scope/references/executors.md` (create)
- `skills/scope/SKILL.md` (two edits)
- `skills/scope/references/estimates.md` (one bullet in WINDOW)
- `plans/README.md` (this plan's row)

**Out of scope** (do NOT touch, even though they look related):
- `data/models.json`, `bin/models.mjs` and every generated table — the routing is right; only
  the hand-off is missing.
- `skills/scope/references/prompts.md` — the paste route stays for tools a session cannot start.
- `skills/preflight/` — its `usage` and `tools` keys already cover Codex.
- `skills.json` — it records skills installed into projects. The Codex plugin is installed once
  per machine by the author, not by `skills-setup`.
- `~/.codex/config.toml`, `~/.ai/subscriptions.json` and the Claude Code plugin settings — the
  author's own settings.
- `AGENTS.md`, `template/AGENTS.md` and `skills/improve/` — other uncommitted work sits there.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When the plan is finished, print the branch, commit and pull request blocks
  that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`. Take the
  message style from `git log`.
- Do not push or open a PR.

## Steps

### Step 1: Write the fake app server

Create `test/fixtures/codex-usage/fake-app-server.mjs`, Node built-ins only. It stands in for
`codex app-server` in the tests. It takes one argument, the case name, and reads stdin line by
line with `node:readline`. Each line is a JSON object; skip a line that is not JSON.

- To a message with `"id":1`, it writes `{"jsonrpc":"2.0","id":1,"result":{}}` and a newline.
- To a message with `"id":2`, it writes `{"jsonrpc":"2.0","id":2,"result":<result>}` and a
  newline, where `<result>` depends on the case, as below.

Define two objects first:

```js
const CODEX = {
  limitId: 'codex',
  primary: { usedPercent: 12.5, windowDurationMins: 300, resetsAt: 1796929200 },
  secondary: { usedPercent: 3, windowDurationMins: 10080, resetsAt: 1797415200 },
  planType: 'plus',
  rateLimitReachedType: null,
};
const PREMIUM = { limitId: 'premium', primary: null, secondary: null, planType: 'plus', rateLimitReachedType: null };
```

The cases:

| Case | Behaviour |
|---|---|
| `plus` | result `{ accountId: 'fixture-account-id', rateLimits: { ...CODEX, limitId: 'top-level', primary: { ...CODEX.primary, usedPercent: 99 } }, rateLimitsByLimitId: { codex: CODEX, premium: PREMIUM } }` |
| `top-level-only` | result `{ accountId: 'fixture-account-id', rateLimits: CODEX }` |
| `reached` | result `{ rateLimits: { ...CODEX, primary: { ...CODEX.primary, usedPercent: 100 }, rateLimitReachedType: 'primary' } }` |
| `premium-only` | result `{ rateLimits: PREMIUM }` |
| `empty` | result absent: writes `{"jsonrpc":"2.0","id":2}` |
| `error` | instead of a result, writes `{"jsonrpc":"2.0","id":2,"error":{"code":-32000,"message":"not signed in"}}` |
| `silent` | answers id 1, never answers id 2, and stays running |
| `exits` | exits with code 0 at once, before reading anything |

**Verify**: `printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize"}' '{"jsonrpc":"2.0","id":2,"method":"account/rateLimits/read"}' | node test/fixtures/codex-usage/fake-app-server.mjs plus`
→ two lines; the second contains `"usedPercent":12.5`.

### Step 2: Write the tests first

Create `test/codex-usage.test.mjs`, modelled on `test/session-age.test.mjs`. A helper
`run(caseName, args = [])`:

1. Makes a temporary folder with `mkdtempSync(join(tmpdir(), 'codex-usage-'))`.
2. Unless `caseName` is `null`, writes an executable file `codex` there (mode `0o755`):
   ```sh
   #!/bin/sh
   exec "<process.execPath>" "<absolute path of test/fixtures/codex-usage/fake-app-server.mjs>" <caseName>
   ```
3. Runs `spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 10000, env: { PATH: <the temporary folder>, HOME: <the temporary folder>, TZ: 'Asia/Kolkata' } })`,
   where `SCRIPT` is `skills/scope/scripts/codex-usage.mjs` resolved from the test file's
   folder, as `session-age.test.mjs` does. The time zone has a half-hour offset, so a script
   that printed local times would fail.
4. Deletes the temporary folder, and returns the result.

The line the `plus` case must print, called `PLUS_LINE` below, is:
`codex usage plan plus: 5-hour window 12.5% used, resets 2026-12-10T19:00Z; weekly window 3% used, resets 2026-12-16T10:00Z\n`

Tests:

1. **Reads the Codex limits.** `run('plus')` → stdout is exactly `PLUS_LINE`, exit 0. The
   top-level `rateLimits` in this case is a different valid reading, 99% used, so this also
   proves the script takes `rateLimitsByLimitId.codex` first.
2. **Prints nothing else.** `run('plus')` → one line, which does not contain
   `fixture-account-id`.
3. **Falls back to the top-level reading.** `run('top-level-only')` → stdout is exactly
   `PLUS_LINE`.
4. **Limit reached.** `run('reached')` → stdout contains `5-hour window 100% used` and ends
   with `; limit reached: primary\n`.
5. **An error answer.** `run('error')` → `codex usage unknown: not signed in\n`, exit 0.
6. **No answer.** `run('silent', ['--timeout', '1'])` →
   `codex usage unknown: codex app-server did not answer within 1 s\n`, exit 0, and the run
   takes under 5 seconds.
7. **The server ends early.** `run('exits')` →
   `codex usage unknown: codex app-server ended without an answer\n`, exit 0.
8. **Codex is missing.** `run(null)` → `codex usage unknown: codex is not on the PATH\n`,
   exit 0.
9. **No Plus windows.** `run('premium-only')` and `run('empty')` → each prints
   `codex usage unknown: no Plus limits in the answer\n`.
10. **A bad timeout.** `run('plus', ['--timeout', 'soon'])` →
    `codex usage unknown: --timeout is not a number of seconds\n`, exit 0.
11. **Preflight can read it.** The stdout of `run('plus')` matches
    `/5-hour window ([0-9.]+)% used/` with group `12.5`, and `/weekly window ([0-9.]+)% used/`
    with group `3`. These are the patterns `executors.md` gives preflight.

**Verify**: `node --test test/codex-usage.test.mjs` → all 11 tests fail, because the script
does not exist yet. Record that.

### Step 3: Write the script

Create `skills/scope/scripts/codex-usage.mjs`, Node built-ins only, shaped like
`session-age.mjs`:

- Top comment: it prints one line with the current ChatGPT Plus limits, asked of
  `codex app-server` with `account/rateLimits/read`, which costs no tokens. It prints only the
  limit fields, never the account id or anything else in the answer. It prints
  `codex usage unknown: <why>` on any failure and exits 0 either way. Usage line:
  `node codex-usage.mjs [--timeout <seconds>]`, 20 seconds by default. A `--timeout` that is
  not a positive number prints `codex usage unknown: --timeout is not a number of seconds`
  without starting Codex.
- Start `codex app-server` with `spawn('codex', ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] })`,
  so `codex` is found on the PATH. Write the three messages from Current state, each followed
  by a newline, with `clientInfo.name` `codex-usage`. Ignore an error from writing to the
  child's stdin, such as `EPIPE` when the child has already exited.
- Read stdout line by line. Skip a line that is not JSON, and every message whose `id` is not 2.
- Print exactly one line, then stop the child with `SIGKILL` and call `process.exit(0)`:
  - The child fails to start with `ENOENT` → `codex usage unknown: codex is not on the PATH`.
    Any other start error → `codex usage unknown: <error message>`.
  - The child exits before answering id 2 → `codex usage unknown: codex app-server ended without an answer`.
  - No answer within the timeout → `codex usage unknown: codex app-server did not answer within <seconds> s`.
  - An answer with `error` → `codex usage unknown: <error.message>`.
  - Any other answer to id 2 → pick the reading from its `result`, which may be missing: `result.rateLimitsByLimitId?.codex` when it
    has `primary` or `secondary` as an object, else `result.rateLimits` when it does, else
    print `codex usage unknown: no Plus limits in the answer`.
- Name each window by `windowDurationMins`: 300 → `5-hour window`, 10080 → `weekly window`,
  any other n → `<n>-minute window`. Print `primary` first, then `secondary`; leave out a
  window that is missing or null.
- A window prints `<name> <usedPercent>% used, resets <time>`, with the number as JavaScript
  prints it (12.5, 3, 100). Leave out `, resets <time>` when `resetsAt` is missing. Times print
  in UTC as `YYYY-MM-DDTHH:MMZ`, from `new Date(resetsAt * 1000).toISOString()`.
- The line is `codex usage plan <planType>: <window>; <window>`, then
  `; limit reached: <rateLimitReachedType>` when that field is a non-empty string. Leave out
  ` plan <planType>` when the field is missing.

**Verify**: `node --test test/codex-usage.test.mjs` → exit 0, `tests 13`, `fail 0`.

### Step 4: Write the hand-off reference

Create `skills/scope/references/executors.md` with exactly this text:

````
EXECUTORS IN OTHER TOOLS
This file says how a session starts an executor that runs in another tool,
such as a Codex model on ChatGPT Plus, and how it checks the work. Read it
before such a step. <scope> is this skill's folder: .agents/skills/scope in
a project that skills-setup set up. <drive> is the drive skill's folder.

WHEN
Hand a step over when the executor that fits it in the role table in
estimates.md runs in another tool.
- Never put a model of this tool in its place just because it is easier to
  start. Do that only when the other tool is missing, or its limits have run
  out as LIMITS says. Then take the next row that fits, and say so in one
  line.
- A step that needs the network, such as an install or a download, runs
  here: Codex runs with no network.

LIMITS
ChatGPT Plus has two windows, 5-hour and weekly, shared with ChatGPT's
other agent features.
- Read both with `node <scope>/scripts/codex-usage.mjs`. It asks Codex for
  the used share and reset time of each, and costs no tokens.
- Plus has run out when the line ends with "limit reached", or when a
  window's used share, plus the step's high estimate for that window, plus
  the reserve from WINDOW in estimates.md, reaches 100%.
- A Codex step's estimate is a share of the 5-hour window. Until three
  measured rows exist, it is a guess, as CALIBRATION ROWS in estimates.md says.

BEFORE THE RUN
Check the tool and the limits from this session, the context that will
start the run.
- Run preflight as UNATTENDED RUNS in SKILL.md says, with a needs file that
  lists, besides the step's own needs:
  ```json
  {
    "tools": [{ "name": "codex", "install": "npm install -g @openai/codex" }],
    "run": { "unattended": true, "deadlineMinutes": 30, "idleExitMinutes": 3 },
    "usage": [
      { "name": "Codex 5-hour window", "estimateHigh": 10,
        "command": "node <scope>/scripts/codex-usage.mjs",
        "pattern": "5-hour window ([0-9.]+)% used" },
      { "name": "Codex weekly window", "estimateHigh": 3,
        "command": "node <scope>/scripts/codex-usage.mjs",
        "pattern": "weekly window ([0-9.]+)% used" }
    ]
  }
  ```
  Put the step's own high estimate for each window in estimateHigh, and
  the run's time limit in deadlineMinutes. Keep the Codex 5-hour window
  first, so the --usage-used that UNATTENDED RUNS passes is the Codex
  5-hour reading you have just taken. A `codex` that the shell knows only
  as an alias fails the tools check.
- Write the 5-hour reading into the stage row as its before value, and note
  `git status --short` and `git rev-parse --short HEAD`.
- Write the prompt to prompt.md in the task's temp folder, as PROMPTS FOR
  OTHER SESSIONS says: the tier line, the plan file and the steps to run,
  the files it may touch, its done check, when to stop, and "Do not commit,
  stage, switch branches or push."

THE RUN
Start Codex from this chat, by the first route this session has. Take the
model from the table, and the effort in lower case: low, medium or high.
- The Codex plugin for Claude Code. When the agent list has
  codex:codex-rescue, start that agent with this prompt:
  `--write --wait --model gpt-6.2-sol --effort medium Read <temp>/prompt.md and follow it.`
  --write gives Codex write access in this repository; without it the run
  is read-only. --wait keeps the agent until Codex ends, so its answer is
  Codex's final report. If it answers that the job started in the
  background, wait as AFTER THE RUN says before checking anything. Leave the plugin's
  review gate off: it spends the Plus limits on every stop.
- The Codex CLI. Without the plugin, start Codex through the runner, with
  the tool's background feature:
  ```bash
  node <drive>/scripts/run-log.mjs --timeout 1800 --name codex-step-3 -- codex exec -m gpt-6.2-sol -c model_reasoning_effort=medium -c approval_policy=never -s workspace-write -C <repo> -o <temp>/codex-step-3.md "Read <temp>/prompt.md and follow it."
  ```
  Set --timeout to twice the likely run time, and to 1800 until the
  executor's run time is measured. Check on it as long-commands.md in the
  drive skill says. Codex's report is in the -o file.
- Never add --dangerously-bypass-approvals-and-sandbox, and never ask for a
  sandbox wider than workspace-write.

AFTER THE RUN
Check the work here as if a stranger wrote it.
- First make sure Codex has ended: the run's log, the newest file under
  ~/.codex/sessions, has an event_msg line of type task_complete. Until
  it has, Codex may still be editing files.
- The same log has a turn_context line naming the model, effort and sandbox_policy Codex
  really used. A run on any other model is reported, and its work is
  checked as that model's.
- `git rev-parse --short HEAD` is unchanged, and `git status --short` shows
  only the step's paths beside the ones dirty before the run.
- Run the gate, then the fresh review that Verifying in AGENTS.md asks for,
  on a model of another family than the executor's.
- Read the limits again. Fill in the stage row: actual % of the 5-hour
  window, run time, tool Codex, the model, plan Plus, runs as executor.
- A step that fails its check goes back once to the same executor, with the
  failure. After two failed tries it goes to the retry row of the role
  table.
````

**Verify**: `node --test test/skill-links.test.mjs test/generic.test.mjs` → exit 0, `fail 0`;
`grep -c "codex-usage.mjs" skills/scope/references/executors.md` → `3`;
`grep -cF '5-hour window ([0-9.]+)% used' skills/scope/references/executors.md` → `1`;
`grep -cF 'weekly window ([0-9.]+)% used' skills/scope/references/executors.md` → `1`.
These are the patterns test 11 checks; they must match it.

### Step 5: Point the scope skill at it

In `skills/scope/SKILL.md`:

1. After the PROMPTS FOR OTHER SESSIONS bullet in REFERENCES, add:
   ```
   - EXECUTORS IN OTHER TOOLS, references/executors.md: before a step whose
     executor runs in another tool, such as Codex.
   ```
2. In ROUTE EACH CHUNK, replace `model and effort, in this tool. Search and reading are
   Mechanical work.` with:
   ```
   model and effort: as a subagent when it runs in this tool, and as
   EXECUTORS IN OTHER TOOLS says when it runs in another, such as Codex.
   Search and reading are Mechanical work.
   ```
   Indent each of the three lines by two spaces, as the bullet lines around them are, and keep
   the line breaks near 76 characters.

In `skills/scope/references/estimates.md`, add this bullet at the end of the WINDOW section,
after the bullet that starts `- An unattended executor's run time is timed apart`:
```
- Codex on ChatGPT Plus has windows of its own, 5-hour and weekly. Read
  them as LIMITS in executors.md says, before and after each Codex run.
```

**Verify**: `grep -c "executors.md" skills/scope/SKILL.md` → `1`;
`grep -c "EXECUTORS IN OTHER TOOLS" skills/scope/SKILL.md` → `2`;
`grep -c "executors.md" skills/scope/references/estimates.md` → `1`;
`git diff --stat -- skills/scope/references/estimates.md` → `1 file changed, 2 insertions(+)`.

### Step 6: Run the gate

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → one `PASS` line.

### Step 7: Read the real limits

This needs `codex` on the PATH and the network. If `command -v codex` prints nothing, or
prints `alias`, skip this step. If the line starts `codex usage unknown`, as it does inside the
Codex sandbox, which has no network, record the line. Either way, put the step under Not
verified, so the Claude session that checks this run takes the reading.

**Verify**: `node skills/scope/scripts/codex-usage.mjs` → one line that starts
`codex usage plan plus:` and names `5-hour window` and `weekly window`.

## Test plan

- `test/codex-usage.test.mjs`, the eleven tests of step 2, modelled on
  `test/session-age.test.mjs`. They cover the happy path, the reading picked by limit id, the
  top-level fallback, a reached limit, an error answer, no answer, an early exit, a missing
  `codex`, an answer with no Plus windows, a bad timeout, the privacy rule and the preflight
  patterns. No test
  starts the real Codex or reads `~/.codex`.
- Each test is seen to fail before step 3, as step 2 records. A test that passes either way is
  deleted.
- `test/skill-links.test.mjs` checks that `references/executors.md` exists where `SKILL.md`
  names it. It does not check `<scope>/scripts/codex-usage.mjs`; every test in
  `test/codex-usage.test.mjs` fails when that script is missing.
- `executors.md` is text. Its review runs every command example it holds that the rules allow:
  `codex-usage.mjs`, and the needs snippet, saved to a file and checked with
  `node <scope>/../preflight/scripts/preflight.mjs <file> --list`.

## Done criteria

Check a box only after that command was run and its result recorded:

- [ ] `node --test test/codex-usage.test.mjs` → exit 0, `tests 13`, `fail 0`; each test seen to fail before step 3
- [ ] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`
- [ ] `grep -c "executors.md" skills/scope/SKILL.md` → `1`, and `grep -c "EXECUTORS IN OTHER TOOLS" skills/scope/SKILL.md` → `2`
- [ ] `grep -c "executors.md" skills/scope/references/estimates.md` → `1`
- [ ] `git diff --stat -- data bin skills/preflight skills/scope/references/prompts.md skills.json` → empty
- [ ] `git status --short` shows the in-scope paths, plus the files that were dirty before: `AGENTS.md`, `template/AGENTS.md`, `skills/improve/UPSTREAM.md`, `skills/improve/references/plan-template.md`, `plans/README.md` and this plan, with no new edits in the first four
- [ ] `plans/README.md` row 043 updated

## STOP conditions

Stop and report back (do not improvise) if:

- `codex app-server` on this machine answers `account/rateLimits/read` without `primary` or
  `secondary` holding `usedPercent`, `windowDurationMins` and `resetsAt`. The script would then
  read nothing real.
- A step's verification still fails after three rounds of fixes. Say what in the plan may be
  wrong.
- The fix seems to need a change to a generated table, `data/models.json`, `bin/` or
  `skills.json`.
- A test needs the real `codex` or the real `~/.codex` folder to pass.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
  Write out each decision in the report, not as a pointer to this plan file.
  Put it as one question in bold, plus what waits on it. List its options as
  bullets with bold names, recommended first, marked "(recommended)", each
  with one short pro and one short con. An action gives the exact step or
  command.
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- `codex-usage.mjs` depends on `account/rateLimits/read`, an app-server method that OpenAI
  marks experimental. When a Codex update changes it, the script prints `unknown`, and
  preflight then fails an unattended run instead of guessing.
- The plugin route depends on the agent name `codex:codex-rescue` and its `--model` and
  `--effort` words. When a plugin update renames them, a session falls back to `codex exec`.
- A reviewer should check that the script prints nothing from the answer but the limit fields,
  and that `executors.md` never offers a flag that widens the Codex sandbox.
- Deferred: Cursor's own CLI, `cursor-agent`. It bills Cursor's plan, not ChatGPT Plus, so it
  is no route to Plus.
