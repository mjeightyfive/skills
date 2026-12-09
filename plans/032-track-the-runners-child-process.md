# Plan 032: Keep a run's record while its command still runs, and fix the runner's examples

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/drive/scripts/run-log.mjs skills/drive/references/long-commands.md skills/drive/UPSTREAM.md test/run-log.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 2 / 3 / 6 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 25 min to 1 h (a 1 to 2 h 30 min guess scaled by 0.42, the measured time factor from plan 026).
- **Risk**: MED — every gate, test and long command in every consumer project runs through this script.
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`run-log.mjs` is the runner every agent uses for the gate and for long commands: it keeps the full
output in a log and a status file beside it. It starts each command in its own process group, so
when the host tool kills the runner, the command keeps running. The runner records the command's
process id as `childPid` but never reads it: `status`, `clean` and `prune` judge a run only by the
runner's own process. Checked on 2026-12-09 with a probe: after `SIGKILL` to the runner, the
`sleep 120` it started was still alive, and `status` called the run `STALLED`, while `clean` would
treat it as ended and delete its log, the only record of the live command.

This compounds on long tasks, where builds and test suites run in the background for many
minutes: a killed runner leaves a command that still writes files and holds ports, with no record
an agent can find. The examples in `long-commands.md` add a second, smaller cost: they use
`node scripts/run-log.mjs`, which fails from the project root, so each agent works out the path
again.

## Current state

- `skills/drive/scripts/run-log.mjs:622-623`:

  ```js
  child = spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  status.childPid = child.pid;
  ```

  `childPid` is written there and read nowhere (`grep -n "childPid" skills/drive/scripts/run-log.mjs`
  prints only line 623).
- `run-log.mjs:323-335`:

  ```js
  function processAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (err) {
      return err.code !== 'ESRCH';
    }
  }

  function hasEnded(status) {
    return Number.isInteger(status.exitCode) || !processAlive(status.pid);
  }
  ```

  `hasEnded` is called at line 214 (pruning), 411 and 429 (`cleanCommand`, line 395).
- The probe, run in a scratch folder on 2026-12-09: runner pid 98665 killed with `SIGKILL`; one
  second later `runner alive = false`, `childPid 98697 alive = true`; `run-log.mjs status` printed
  `STALLED orphan-probe no output for 4s <log path>`.
- `skills/drive/references/long-commands.md:46-47`: "While a command runs, `<log>.status.json`
  beside the log holds `pid`, `startedAt` and `lastOutputAt`." — `childPid` is not documented.
- `long-commands.md:17`, `:30` and `:55` show `node scripts/run-log.mjs ...`. Line 20 says
  "`scripts/run-log.mjs` is in this skill's folder". `AGENTS.md` runs the same script as
  `node .agents/skills/drive/scripts/run-log.mjs`.
- `run-log.mjs:50` and `test/run-log.test.mjs:23`: the refusal text "Refused: the runner does not
  run git or gh. Run a read-only git or gh command directly. Print a command that writes to a
  remote or a service, with one line on what it does, and run it only on the author's yes." It
  lets any command that writes to a remote run on a yes, with no exception for the commands that
  `AGENTS.md` Non-negotiable 2 says are only ever printed ("Never run a force push, the deletion
  of a remote branch, or a command the tool's settings block").
- `skills/drive/UPSTREAM.md` lists the fork's local changes; each change here gets a line there.
- `test/run-log.test.mjs:540-546`: the status-aware prune test writes `${ended}.status.json` but
  asserts only that the log is gone; `:825-826` (the `clean` test) asserts both.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Narrow test | `node --test test/run-log.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: `skills/drive/scripts/run-log.mjs`, `skills/drive/references/long-commands.md`,
`skills/drive/UPSTREAM.md`, `test/run-log.test.mjs`.

**Out of scope**: killing an orphaned command. The runner reports it and keeps its record; the
agent decides. `skills/drive/SKILL.md` and how a generated verify skill finds the runner.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Count a run as live while its command lives

In `run-log.mjs`, change `hasEnded` so a run has ended when `exitCode` is an integer, or when
neither `status.pid` nor `status.childPid` is alive:

```js
function hasEnded(status) {
  return Number.isInteger(status.exitCode) || (!processAlive(status.pid) && !processAlive(status.childPid));
}
```

Then in the code that prints `status` lines (find the `STALLED` text with
`grep -n "STALLED" skills/drive/scripts/run-log.mjs`), print `ORPHANED <name> command <childPid>
still running, runner gone <log path>` when the runner is dead and the child is alive.

Add a test to `test/run-log.test.mjs`, in the style of its status tests: write a status file whose
`pid` is a dead process id and whose `childPid` is a live one (spawn `sleep 30` and kill it at the
end), then assert that `status` prints `ORPHANED` and that `clean` keeps the log.

**Verify**: `node --test test/run-log.test.mjs` → `# fail 0`; the new test fails with the old
`hasEnded`.

### Step 2: Check that pruning removes the status files

In the status-aware prune test (`test/run-log.test.mjs:540-546`), add
`assert.equal(existsSync(`${ended}.status.json`), false);` after the log check. If it fails, make
`prune` delete the `.status.json` beside each log it deletes.

**Verify**: `node --test test/run-log.test.mjs` → `# fail 0`.

### Step 3: Document `childPid` and fix the examples

In `long-commands.md:46-47`, change "holds `pid`, `startedAt` and `lastOutputAt`" to "holds
`pid` (the runner), `childPid` (the command), `startedAt` and `lastOutputAt`", and add: "A run
whose runner is gone while its command still runs shows as `ORPHANED`; `clean` keeps it." In lines
17, 30 and 55, replace `node scripts/run-log.mjs` with
`node .agents/skills/drive/scripts/run-log.mjs`, and in line 20 add "(in a project that
`skills-setup` set up, `.agents/skills/drive/scripts/run-log.mjs`)".

**Verify**: `grep -c "node scripts/run-log.mjs" skills/drive/references/long-commands.md` → `0`.

### Step 4: Make the refusal match the never-run rules

Change the refusal text at `run-log.mjs:50` and the same constant at `test/run-log.test.mjs:23` to:
"Refused: the runner does not run git or gh. Run a read-only git or gh command directly. Print
every other git or gh command for the author, as Non-negotiable in AGENTS.md says." Name the test
constant change under Changed.

**Verify**: `node --test test/run-log.test.mjs` → `# fail 0`.

### Step 5: Record the changes and run the gate

Add one line per change to the local-changes list in `skills/drive/UPSTREAM.md`. Run the gate.
Give a fresh agent on the Standard tier the diff and these criteria: a run with a live command is
never deleted; a run with neither process alive still ends; the refusal never invites a force push.

**Verify**: `PASS npm-test`; the review lists nothing blocking.

## Test plan

- The orphan test (step 1), seen failing with the old `hasEnded`.
- The prune assertion (step 2), seen failing if `prune` leaves the status file.
- Pattern: the status and `clean` tests in `test/run-log.test.mjs` (around lines 500-830).

## Done criteria

- [ ] `grep -c "childPid" skills/drive/scripts/run-log.mjs` prints at least `3`
- [ ] `node --test test/run-log.test.mjs` exits 0 with the new tests
- [ ] `grep -c "node scripts/run-log.mjs" skills/drive/references/long-commands.md` prints `0`
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift).
- The orphan test leaves a process running after it ends.
- A change would kill a process the runner did not start.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- On Windows, process groups differ; `processAlive` on `childPid` was checked only on macOS.
