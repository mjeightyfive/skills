# Plan 031: Make `skills-setup` run through its installed link, and fail when a step fails

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- bin/cli.mjs bin/consumers.mjs bin/stale-audits.mjs docs/updating.md test/update-loop.test.mjs test/stale-audits.test.mjs test/overwrites.test.mjs test/update-all.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. Plan 030 changes the `list` case
> of `bin/cli.mjs` on purpose.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 3 / 6 / 10 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 50 min to 1 h 40 min (a 2 to 4 h guess scaled by 0.42, the measured time factor from plan 026).
- **Risk**: MED — exit codes change, and `update --all` judges every consumer project by them.
- **Depends on**: plans/030 (edits `bin/cli.mjs` first; run after it, never in parallel)
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`skills-setup` is the command that installs and updates the skills in every consumer project, and
`update --all` runs it across all of them. Five paths report success when nothing ran or a step
failed. Most serious: run through a symlink, which is how npm installs a package's command and
how `README.md:23` tells new users to start (`npx github:<repo> init --profile web`), the command
prints nothing and exits 0. Checked on 2026-12-09: `node bin/cli.mjs list` prints 30 lines;
the same file through a symlink prints 0 lines. The other four: a failed overwrite, a failed
upstream fetch in `audit`, a failed audit lookup in `update`, and a project with no skills
installed all end in exit 0 or `pass`.

This compounds across projects: `update --all` prints one `pass` per project, and each silent
failure is copied into every project it touches, such as a skill shipped without the author's
overwrite against AI traces.

## Current state

- `bin/cli.mjs:964-965`:

  ```js
  const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  if (invokedDirectly) {
  ```

  `resolve` does not follow symlinks; `import.meta.url` is the real file. `package.json:15`:
  `"bin": { "skills-setup": "bin/cli.mjs" }`. Present since commit `b414b92` (2026-09-20).
- `bin/cli.mjs:659-678`, overwrites:

  ```js
  function printOverwrites({ applied, present, skipped, warnings }, where) {
  ...
    for (const line of warnings) console.error(`${c.yellow('warn')} ${line}`);
  }

  function applyOverwritesStep() {
    let report;
    try {
  ...
      report = applyOverwrites();
    } catch (err) {
      console.error(`${c.yellow('warn')} overwrites were not applied: ${err.message}`);
      return;
    }
    printOverwrites(report, '.agents/skills');
  }
  ```

  Neither path sets `process.exitCode`. The other steps do: `writeAgents` (line 194),
  `applyTemplateSettings` (361), `applySkillOverrides` (424). The `bundle` case (lines 1116-1124)
  calls `printOverwrites(result.report, 'bundle')` and then prints the ZIP path with a check mark.
  `docs/updating.md:322-323` documents the current behaviour: "`update` prints one warning line
  that names the skill and the overwrite, applies the rest and exits 0."
- `bin/consumers.mjs:69`: `const ok = run.status === 0;` — `update --all` judges each project only
  by the exit status.
- `bin/cli.mjs`, `audit` (lines 846-887): the catch after `upstream = await
  upstreamSkills(meta.repo);` (line 855) prints `console.log(c.red(err.message));` (857) and
  continues; it counts nothing. If no other source drifts, line 881 prints "every upstream skill
  is either installed or excluded on purpose." and the exit code stays 0.
- `bin/stale-audits.mjs:196-208`: every failure becomes `[]` (`if (!isObject(summary)) return [];`,
  `})().catch(() => []);`, and a 10 s deadline that resolves `[]`). `bin/cli.mjs:1057-1068` prints
  audit lines only `if (auditReport.length > 0)`, so a failed lookup looks like "nothing to
  report". `update` installs the author's own skills with `--bypass-audit`, so this is the only
  audit signal for them.
- `docs/updating.md:94-95`: "It only updates. A project with no `skills-lock.json` has no skills
  installed yet, and it still shows `pass`."
- `docs/updating.md:75` says "A path may hold a colon, because the profile is what follows the
  last colon.", but its setup loop (lines 139-142) splits at the first colon and does not skip
  blank lines:

  ```bash
  while IFS=: read -r dir profile || [ -n "$dir" ]; do
    if [ -f "$dir/skills-lock.json" ]; then step=update; else step=init; fi
    (cd "$dir" && node ~/Dev/skills/bin/cli.mjs "$step" --profile "$profile")
  done < "${SKILLS_DATA_DIR:-$HOME/.ai}/skills-consumers"
  ```

- `test/update-loop.test.mjs:25-29` creates three empty project folders and never writes a
  `skills-lock.json`, so its copy of that loop (line 35) takes the `init` branch three times and
  never runs `update`.

## Decisions for the author

Record each answer here, with the date, before the step that waits on it.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. Yes: a failed overwrite makes `update` exit 1.
2. `update --all` shows `skip: no skills-lock.json, run init` and counts it as not passed.

1. **Should a failed overwrite fail `update`?** Step 2 waits on this.
   - **Yes: exit 1, so `update --all` shows the project as failed (recommended)** — pro: a skill
     without the project's overwrites never passes unseen. Con: one stale `Find:` text after an
     upstream change fails every project that seeded it, until the overwrite is fixed.
   - **No: keep exit 0 and the warning line** — pro: unchanged. Con: `update --all` keeps
     printing `pass` for those projects.
2. **What should `update --all` show for a project with no `skills-lock.json`?** Step 5 waits.
   - **`skip: no skills-lock.json, run init`, counted as not passed (recommended)** — pro: an
     uninitialised project is visible. Con: the final exit is 1 until `init` runs there.
   - **`pass`, as documented** — pro: unchanged. Con: an empty project looks up to date.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Narrow tests | `node --test test/cli-entry.test.mjs test/overwrites.test.mjs test/stale-audits.test.mjs test/update-all.test.mjs test/update-loop.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: `bin/cli.mjs`, `bin/consumers.mjs`, `bin/stale-audits.mjs`, `docs/updating.md`,
`test/cli-entry.test.mjs` (create), `test/overwrites.test.mjs`, `test/stale-audits.test.mjs`,
`test/update-all.test.mjs`, `test/update-loop.test.mjs`.

**Out of scope**: the network. Every test uses the stand-ins the existing tests use; never run
`update`, `audit` or `models` against the real network or a real consumer project. `README.md`
stays as it is: its command works once step 1 lands.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Run the command through a symlink

Create `test/cli-entry.test.mjs`: make a temporary folder, create a symlink in it to
`bin/cli.mjs` (`fs.symlinkSync`), run `node <link> list` with `cwd` at the repository root, and
assert exit 0 and at least one line of output. Run it: it must fail (0 lines). Then in
`bin/cli.mjs:964`, compare real paths:

```js
const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
```

Import `realpathSync` from `node:fs` if it is not imported yet.

**Verify**: `node --test test/cli-entry.test.mjs` → `# fail 0`; `node --test test/agents-md.test.mjs`
→ `# fail 0` (it imports `bin/cli.mjs`, which must still not run its command on import).

### Step 2: Fail on a failed overwrite (Decision 1)

If Decision 1 is "No", skip this step. Otherwise: in `applyOverwritesStep`, set
`process.exitCode = 1` in the catch and when `report.warnings.length > 0` after `printOverwrites`.
In the `bundle` case, when `result.report.warnings.length > 0`, delete `result.zip`, print in red
that the ZIP was not written because an overwrite failed, and exit 1. Update
`docs/updating.md:322-323` to "prints one warning line that names the skill and the overwrite,
applies the rest and exits 1". Add tests to `test/overwrites.test.mjs`: `update` with a `Find:`
text that is missing exits 1; `bundle` with one leaves no ZIP and exits 1.

**Verify**: narrow tests `# fail 0`; both new tests fail with the change undone.

### Step 3: Make `audit` say when it could not read a source

In `audit`, count the sources whose fetch threw. When the count is above 0, print in red
"audit incomplete: N sources could not be read" instead of the all-clear line, and set
`process.exitCode = 1`. Add a test with a fetch stand-in that throws for one source, in the style
of the existing `audit` tests (find them with `grep -rn "audit" test/*.test.mjs`).

**Verify**: narrow tests `# fail 0`; the new test fails with the change undone.

### Step 4: Tell a failed audit lookup from an empty one

In `bin/stale-audits.mjs`, make `staleAuditReport` resolve `null` (not `[]`) when the summary
request fails, returns a non-object, or misses the deadline; keep `[]` for "no lines to show". In
`bin/cli.mjs:1067-1068`, change `.catch(() => [])` to `.catch(() => null)`, and when the result is
`null` print one yellow line: "the audits of your own skills could not be read; check skills.sh".
In `test/stale-audits.test.mjs`, change the expected `[]` to `null` only in the tests whose names
say the request failed or timed out, and name each changed test under Changed.

**Verify**: `node --test test/stale-audits.test.mjs` → `# fail 0`.

### Step 5: Show uninitialised projects in `update --all` (Decision 2)

If Decision 2 is "`pass`", skip this step. Otherwise, in `bin/consumers.mjs`, before running a
project, check for `skills-lock.json` in its folder; when it is missing, record
`skip: no skills-lock.json, run init` as a failed result without running anything. Update
`docs/updating.md:94-95` to match, and add a case to `test/update-all.test.mjs`.

**Verify**: `node --test test/update-all.test.mjs` → `# fail 0`; the new case fails with the
change undone.

### Step 6: Fix the setup loop and its test

In `docs/updating.md:139-142`, replace the loop with:

```bash
while IFS= read -r line || [ -n "$line" ]; do
  [ -z "$line" ] && continue
  dir=${line%:*}
  profile=${line##*:}
  if [ -f "$dir/skills-lock.json" ]; then step=update; else step=init; fi
  (cd "$dir" && node ~/Dev/skills/bin/cli.mjs "$step" --profile "$profile")
done < "${SKILLS_DATA_DIR:-$HOME/.ai}/skills-consumers"
```

In `test/update-loop.test.mjs`, copy the same loop into the script the test builds, write an
empty `skills-lock.json` into the `second` project before the loop runs, and add a blank line and
a folder whose path holds a colon to the list.

**Verify**: `node --test test/update-loop.test.mjs` → `# fail 0`; with the old loop pasted back,
the test fails.

### Step 7: Gate and fresh review

Run the gate. Give a fresh agent on the Standard tier the diff and these criteria: every changed
exit path is covered by a test seen failing first; nothing here reaches the network; importing
`bin/cli.mjs` still runs no command.

**Verify**: `PASS npm-test`; the review lists nothing blocking.

## Test plan

New tests: `test/cli-entry.test.mjs` (symlink), overwrite failure in `update` and `bundle`, `audit`
with a failing source, `update --all` with an uninitialised project, and the loop running `update`.
Each is seen failing with its change undone.

## Done criteria

- [ ] `node --test test/cli-entry.test.mjs` exits 0, and failed before step 1
- [ ] Steps 2 to 6 done or skipped by a recorded decision, each with its test
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift beyond plan 030's `list` change).
- A test needs the network or a real consumer project.
- A test outside this plan's scope fails after a change here.
- A decision has no recorded answer when its step comes: skip that step and say so.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says.

## Maintenance notes

- Any new step in `update` sets `process.exitCode = 1` on failure, as `writeAgents` does.
- `update --all` trusts exit codes; a step that warns and exits 0 is invisible there.
