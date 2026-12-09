# Plan 025: Finish what plans 001 to 024 left open

## Status

- **Usage before discovery**, 2026-12-09: 5-hour window 37% used, resets 12:00 UTC. Weekly cap
  35%. Reserve 8% of the window. Usable budget 55%. Context 22% of 400k.
- **Tier**: Standard. Plan with Opus 5.5 High (Claude Code). Execute with gpt-6.2-sol Medium
  (Codex), or Opus 5.5 Medium (Claude Code) when Plus runs out.
- **Estimate**: whole task 9 / 16 / 27 % of the window on Max 5x (guess: `calibration advise`
  has 0 of 3 samples for Opus 5.5 on Max 5x). Time factor 0.30 (7 samples, measured).
- **State**: done, 2026-12-09. Stages 1 to 3 are done and verified, and the author ran stage 4.

## Why this matters

Every numbered plan is DONE, but five reports wrote down items they did not close. Nothing
tracks those items outside the plan that found them, so a later session would not see them.
This plan collects them in one place, with a decision or an owner for each.

## What each plan left open

| Source | Item | Kind |
|---|---|---|
| 004, 024 | `package.json` says Node `>=20`, but the tests need Node 22.15 or later and macOS `chflags`. Only Node 24 and 26 were run. | decision: stage 2 |
| 004 | The runner `run-log.mjs` has five known edge cases: a running run whose last line looks like the exit marker can be pruned; a folder named `<name>-latest.log` sends the log to the fallback folder; `git.exe` and `gh.exe` are not refused; every output line is held in memory; the copy-fallback test edits the runner's source text. | decision: stage 3 |
| 021 | `docs/improve.md` still pairs Opus with Sol for `/improve`. The plan says to align it only "if the split proves out", after a Fable-against-Opus planning test on three real tasks. | later: an `/explore` run |
| 019, 020 | No Snyk scan ran, because no token was set. The ZIP upload in the chat app was not tried. What skills.sh says after the push was to be checked. | author: stage 4 |
| 020, 024 | `update` was not run in a real consumer project, and `npx skills update` was not run, because both act outside this repository or need the network. | author: stage 4 |
| 001 | Trimming the largest skill bodies waits until invocation logs show they load often. | rejected for now, see README |

Plan 020's open done criterion, the root `overwrites/` folder, is closed: the folder is gone.

## Stages

| Stage | Status | Done when | Tier and effort | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|
| 1. Record the open items and the older plans' status | done and verified | This file exists, and `plans/README.md` has its row and the older plans' status | Opus 5.5 High | 1 / 2 / 3 | unknown | 10 min / 10 min | guess |
| 2. Make the Node range honest | done and verified | `engines` and the tests agree, and the gate passes | Opus 5.5 Medium | 1 / 2 / 4 | 2 to 3, shared with stage 3 | 15 min / 25 min, shared with stage 3 | guess |
| 3. Close the runner's edge cases | done and verified | Each chosen case has a test seen failing first, a fresh Opus review finds nothing blocking, and the gate passes | Opus 5.5 High, in this session; review Opus 5.5 High | 5 / 9 / 15 | shared with stage 2 | 1 h / shared with stage 2 | guess |
| 4. Author's checks outside this repository | done, by the author | Snyk, skills.sh and one consumer `update` have run, and any finding is a new plan | no model | — | — | — | — |

## Outcome, 2026-12-09

The author chose the recommended option for both decisions.

- **Stage 2**: `engines` stays `>=20`, so people on Node 20 can still run the CLI. A new
  `devEngines` block says that work in this repository needs Node 22.15 or later, as an error,
  and macOS, as a warning. In a scratch copy, npm refused `npm test` with `EBADDEVENGINES`
  when the range was raised above the installed Node.
- **Stage 3**: the first two edge cases are fixed in `skills/drive/scripts/run-log.mjs`.
  Prune now asks the status file whether a run has ended, and falls back to the exit marker
  only when there is no valid status record. A folder named `<name>-latest.log` no longer
  sends the log to the fallback folder, and `clean` leaves that folder alone. Three new tests
  in `test/run-log.test.mjs` each failed before their fix. `skills/drive/UPSTREAM.md` records
  the change.
- **Review**: a fresh Opus 5.5 High reviewer found that a status file such as `[]` or `{}`
  made an unfinished log count as finished. That is fixed with its own test. The
  reviewer's second pass found nothing blocking. It noted that a half-written status file now
  falls back to the marker. The runner writes that file to a temporary name and renames it,
  so the case should not happen, and `clean` treats it the same way.
- **Left open on purpose**: the other three runner cases (`git.exe` and `gh.exe`, holding
  every output line in memory, and the copy-fallback test editing the runner's source). The
  author did not pick them. The `docs/improve.md` routing waits on an `/explore` run, as above.
- **Not verified**: Node 20 is not installed here, so the CLI did not run on it. A reviewer's
  search of `bin/` and the skill scripts found no API newer than Node 20.

## Brief: stage 2, make the Node range honest

- **Objective**: `package.json` `engines` matches what the code and the tests need.
- **Files**: `package.json`, `test/run-log.test.mjs`, and any test that uses an API newer than
  the range allows.
- **Known**: plan 024 kept `isOwnSource` on `new URL` so that Node 20 works. The tests use
  `chflags`, which is macOS only.
- **Done when**: the author's chosen option holds, and `npm test` passes through the runner.
- **Stop**: when a runtime file, not a test, needs an API above Node 20.

## Brief: stage 3, close the runner's edge cases

- **Objective**: fix the cases the author picks from the table above in
  `skills/drive/scripts/run-log.mjs`.
- **Files**: that script, `test/run-log.test.mjs`, and
  `.agents/skills/drive/references/long-commands.md` when a behaviour it describes changes.
- **Known**: the cases were judged not blocking on 2026-12-05. The runner refuses `git` and
  `gh` by name only.
- **Done when**: each fixed case has a test seen failing with its fix undone, a fresh Opus 5.5
  High review finds nothing blocking, and `npm test` passes.
- **Stop**: after three rounds of fixes on one failing check, or when a fix changes what the
  runner prints on its one summary line.

## Brief: stage 4, the author's checks

Run these yourself. Each one acts outside this repository or needs a token.

1. A Snyk scan of the published skills, with your token set.
2. The skills.sh page for each published skill, after the next push.
3. `node <this repo>/bin/cli.mjs update` in one consumer project, then `git diff` there.
