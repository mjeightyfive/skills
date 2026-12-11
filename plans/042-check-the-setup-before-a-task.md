# Plan 042: Check tools, connections and permissions before a task starts

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 579df6f..HEAD -- skills.json skills/scope/SKILL.md template/AGENTS.md AGENTS.md README.md docs/scope.md test`
> The output must be empty. On any change, compare "Current state" with the live files first.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 Medium (Claude Code) · review: Opus 5.5 High (Claude Code)
- **Estimate**: 3 / 6 / 10 % of the Max 5x 5-hour window, review included (guess). Run time 30 min to 1 h 30 min (guess): one new script with tests, one new skill, and text edits.
- **Risk**: LOW — a new skill the model cannot start on its own, a probe that only reads, and one sentence in the always-loaded rules.
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `579df6f`, 2026-12-10

## Goal

After this plan, a task that needs tools, other machines, mounted drives, secrets or downloads
is checked before it starts. A new skill, `/preflight`, holds the procedure. Its probe script
reads a short list of what the task needs, runs one check per need from the context that will
do the work, and prints one line per check: pass, warn or fail, with the exact fix for each
failure. It exits non-zero when a failure would block the task.

## Why this matters

Unattended runs on 2026-12-10 kept stopping on setup problems that a check before the task
would have caught. Each one cost a failed run, or a pop-up the author had to answer halfway
through:

1. **Local Network permission.** Processes started by a desktop app got `No route to host` for
   `ssh` and `ping` to another Mac on the same network, while Terminal reached it. macOS grants
   Local Network access per app, and the app had not been granted it.
2. **Network volumes.** Reading an SMB drive from the app gave `Operation not permitted`
   (macOS privacy setting "Network Volumes"), while Finder and Terminal could read it. Only
   `stat` worked.
3. **Downloads blocked in headless runs.** A headless agent run could not download Python from
   GitHub, so `uv` could not install Python 3.12.
4. **A run that never exits.** A headless run stayed open after its final report, so the job
   runner waited for hours.
5. **A check that was already failing.** The gate failed on a test that failed before the task,
   so every chunk "failed" for a reason it did not cause.
6. **A busy remote file.** A database was open, or had a `-wal` file, so it could not be copied
   safely.
7. **Missing tools and refs.** `uv` was missing, a git ref had to be fetched, and Python
   versions differed between Macs.
8. **Usage.** One chunk used about 58 points of a 5-hour window in one hour; the run needed a
   usage guard and a handover to another account.

The lesson: **permissions belong to the process that does the work.** A check counts only if it
runs in the same context as the task: the same parent app or Terminal, the same account, the
same sandbox. Anything that may raise a macOS prompt must run while the author is present,
before the unattended part starts.

## Decision: the form

Decided in this plan, as the recommended option. The author can still change it; the report
lists it under Needs you.

- **A new skill plus a probe script (chosen).** `skills/preflight/SKILL.md` holds the generic
  procedure. `skills/preflight/scripts/preflight.mjs` runs the checks. Every macOS detail, the
  prompts, the settings panes and the commands that fix them, lives in
  `skills/preflight/references/macos.md` and in the script's fix texts. This keeps the
  procedure free of tool, OS and shell specifics, as the author's rule for orchestration text
  asks. The skill sets `disable-model-invocation: true`, as every other own skill does, so its
  description costs no tokens on every request.
- **One short sentence in Long runs, in `template/AGENTS.md`**: "No unattended run before
  `/preflight` passes." Without it, nothing tells an agent outside `/scope` to run the check.
  It costs about 15 always-loaded tokens. A longer sentence that named drives, secrets and
  downloads cost about 70 and broke the session cost budget in `test/session-cost.test.mjs`,
  which this plan does not raise. The skill's description carries the longer list instead.
- **One sentence in `/scope`'s UNATTENDED RUNS**: launch only after the probe exits 0 from the
  context the run will use.

Rejected:

- **A rule only.** A rule cannot run a check, and the checks need code: version comparison,
  reading a volume, file modes, process trees.
- **A step inside `/scope` only.** Most runs that hit these problems were not started through
  `/scope`, and `/scope` is already the largest own skill.

## Current state

- `skills/` holds six own skills: `correct`, `drive`, `explore`, `improve`, `plain-english`,
  `scope`. Each has `SKILL.md` with `name:` and `description:` frontmatter. Scripts are plain
  Node.js with no dependencies, such as `skills/scope/scripts/session-age.mjs`, tested by
  `test/session-age.test.mjs`, which spawns the script and asserts its printed line.
- `skills.json` profile `core` lists `mine/improve`, `mine/scope`, `mine/explore`,
  `mine/correct`, `mine/drive`, `mine/plain-english` and `karpathy/karpathy-guidelines`.
  `test/skills.test.mjs` checks that each own skill in a profile has a folder whose `SKILL.md`
  declares that name.
- `.agents/skills/<name>` links to `../../skills/<name>`, and `.claude/skills/<name>` links to
  `../../.agents/skills/<name>`, so this repository runs the skills it edits.
- `skills/scope/SKILL.md`, REFERENCES, UNATTENDED RUNS: "start anything that keeps going after
  the turn that started it only through this tool's own background feature."
- `template/AGENTS.md`, Long runs, ends with the run-log paragraph and the pairing line.
  `node scripts/sync-agents-md.mjs` copies policy sections and the routing block into this
  repository's `AGENTS.md`; `test/sync-agents-md.test.mjs` fails when they differ.
- `node scripts/session-cost.mjs` printed `core: 5822 tokens` at `579df6f`.
- The gate is `npm test`. It passed on the untouched tree in 28.6 s on 2026-12-10.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | a line that starts `PASS` |
| Probe tests | `node --test test/preflight.test.mjs` | `# fail 0` |
| Sync the rules | `node scripts/sync-agents-md.mjs` | exit 0 |
| Token count | `node scripts/session-cost.mjs` | `core:` at most 5,840 tokens |

## Scope

**In scope:**
- `skills/preflight/SKILL.md`, `skills/preflight/scripts/preflight.mjs`,
  `skills/preflight/references/macos.md`, `skills/preflight/references/needs-example.json` (create)
- `.agents/skills/preflight`, `.claude/skills/preflight` (create, symlinks as for the other skills)
- `test/preflight.test.mjs` (create)
- `skills.json` (add `mine/preflight` to `core`)
- `skills/scope/SKILL.md` (one sentence in UNATTENDED RUNS)
- `template/AGENTS.md` and `AGENTS.md` (one sentence in Long runs, synced by the script)
- `README.md`, `docs/scope.md` (one line each that names the skill)
- `plans/README.md` (this plan's row)

**Out of scope:**
- The job runner that starts headless runs. It lives outside this repository; the skill states
  what a launch must do (a deadline, and an end a few minutes after the final report).
- Fixing any failure the probe finds on this machine. Permissions are the author's to grant.

## Steps

### Step 1: Write the probe

`skills/preflight/scripts/preflight.mjs` reads a needs file (JSON) and runs these checks:

| Need | Check | A failure's fix names |
|---|---|---|
| `tools` | on the PATH, version at least `min`; or a `command` that exits 0; on a `host` through SSH | the install command, run before the task |
| `ssh` | `ssh -o BatchMode=yes -o ConnectTimeout=5 <host> true` | Local Network, keys, or DNS, by the error |
| `urls` | an HTTP HEAD request with a 10 s limit | the network rule of the run's sandbox, or installing beforehand |
| `volumes` | list the folder and read the first bytes of one file | Network Volumes privacy, unix modes, or mounting |
| `secrets` | the file exists and no other user can read it, or the variable is set; never read | `chmod 600` |
| `disk` | free space at a path | free space |
| `files` | not open by any process, no `-wal` or `-journal` file beside it; local or on a host | close the app, or copy a snapshot |
| `git` | branch, refs resolve, optionally a clean tree | the `git fetch` to run |
| `gate` | the command passes on the untouched tree | fix it first, or record it as known and set `allowFail` |
| `usage` | used % plus the task's high estimate plus the reserve stays under 100 | wait for the reset, or hand over to another account |
| `run` | an unattended run has a deadline and an idle exit | set them in the launcher |
| `sleep` | the machine will not sleep during a long run | keep it awake for the run |

Checks that may raise a macOS prompt run first and print `[present]`: SSH and URLs to hosts on
the local network, and volumes or folders that macOS guards. A first line names the context:
the user and the app at the top of the process tree.

**Verify**: `node skills/preflight/scripts/preflight.mjs skills/preflight/references/needs-example.json --list` → one line per check, exit 0.

### Step 2: Tests

`test/preflight.test.mjs` spawns the script on needs files written to a temp folder and asserts
the printed lines and exit codes. Each test is run once against a broken copy of the script
and must fail.

**Verify**: `node --test test/preflight.test.mjs` → `# fail 0`.

### Step 3: The skill, the links and the manifest

Write `SKILL.md` (generic procedure), `references/macos.md`, `references/needs-example.json`,
the two symlinks, and add `mine/preflight` to `core` in `skills.json`.

**Verify**: `node --test test/skills.test.mjs test/skill-links.test.mjs test/skill-frontmatter.test.mjs test/generic.test.mjs` → `# fail 0`.

### Step 4: Point to it

One sentence in `template/AGENTS.md` Long runs, one in `/scope` UNATTENDED RUNS, one line in
`README.md` and `docs/scope.md`. Run `node scripts/sync-agents-md.mjs`.

**Verify**: `node scripts/session-cost.mjs` → `core:` at most 5,840 tokens, the budget in
`test/session-cost.test.mjs`.

### Step 5: Run the probe for real

Run the probe from this run's own context against the eight cases, with a needs file outside
the repository. The SSH check to the other Mac is expected to fail from a run that a desktop app
started, which shows that case 1 is caught.

**Verify**: the output has a `FAIL` line for the other Mac with the Local Network fix.

### Step 6: Gate and review

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`. A fresh
agent on the Standard tier reviews the diff and runs the probe on real inputs.

## Done criteria

- [x] `node --test test/preflight.test.mjs` → `# fail 0` (27 tests; each of 21 broken copies of
  the script makes at least one fail)
- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`
- [x] `grep -c "mine/preflight" skills.json` → `1`
- [x] `grep -c "preflight" skills/scope/SKILL.md` → at least `1`
- [x] the live probe printed a `FAIL` line for the other Mac with the Local Network fix
- [x] `plans/README.md` row updated

## Result

Done on 2026-12-10. Two review rounds found that a needs file of the wrong shape could crash
the probe or drop a check, that a host name starting with `-` reached `ssh` as an option, and
that the tests missed five deliberate breaks. The probe now refuses a wrong shape with exit 2,
and the tests catch every break tried. The rule line in Long runs became the shorter "No
unattended run before `/preflight` passes." to stay inside the session cost budget.

The live run from a desktop app's context failed the SSH check to the other Mac with
`No route to host` and the Local Network fix, and failed reading the network drive with
`Operation not permitted`. It also caught a `-wal` file, a missing ref and an unset variable.

## STOP conditions

- The gate fails on the untouched tree.
- The live probe would need an SSH command other than `ssh -o BatchMode=yes -o ConnectTimeout=5 <host> true`.
- Any step would need to read a secret's value.

## Maintenance notes

- A new kind of need adds one entry to the check table in `references/needs.md`, one function
  in the script, and one test.
- A new OS gets its own reference file next to `macos.md`; the procedure does not change.
- The probe trusts the needs file: it runs the `gate`, `usage` and `tools[].command` commands it
  names. Review a needs file as you would a script.
