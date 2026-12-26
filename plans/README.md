# Implementation plans

Run the plans in the order below unless a dependency says otherwise. Each executor reads the
plan fully before starting, follows its STOP conditions, and updates its row when done.

## Execution order and status

| Plan | Title | Priority | Effort | Estimate, % of window | Depends on | Status |
|------|-------|----------|--------|-----------------------|------------|--------|
| 001 | [Cut the tokens the skill set costs before any work starts](001-cut-session-token-cost.md) | P1 | M | 5 / 9 / 15 (guess) | none | DONE |
| 002 | [Keep the data folder for calibration and config, and clean up working files](002-data-folder-for-calibration-and-config-only.md) | P1 | S | 3 / 5 / 9 (guess) | 001 | DONE |
| 003 | [Measure what the skill set saves per task](003-measure-skill-set-savings.md) | P2 | M | 6 / 11 / 18 (guess) | none | DONE |
| 004 | [Print checks as one line and keep their full output in a log every agent can read](004-short-check-output-and-run-logs.md) | P1 | M | Cursor 6 / 10 / 16 (guess) | none | DONE |
| 005 | [Name what each dependency reads, return only the failed unit, and turn fixed-answer steps into scripts](005-loops-and-graphs-lessons.md) | P2 | S | Cursor 2 / 4 / 7 (guess) | none | DONE |
| 006 | [Count what actually loads in the session cost measure](006-count-what-loads-in-session-cost.md) | P1 | M | 3 / 6 / 10 (guess) | none | DONE |
| 007 | [Load the estimate rules only when `/scope` runs](007-load-estimate-rules-only-in-scope.md) | P2 | L | 5 / 9 / 15 (guess) | 006 | DONE |
| 008 | [Match review cost to risk](008-match-review-cost-to-risk.md) | P2 | S | 1 / 2 / 4 (guess) | none | DONE |
| 009 | [Route only skills the model can invoke](009-route-only-invocable-skills.md) | P2 | S | 1 / 2 / 4 (guess) | 006 | DONE |
| 010 | [Move rarely used personal rules out of the global instruction file](010-move-rare-global-rules-to-a-skill.md) | P3 | S | 1 / 1 / 2 (guess) | none | DONE |
| 011 | [One prose skill instead of two](011-one-prose-skill.md) | P3 | M | 2 / 3 / 6 (guess) | 006, 009 | DONE |
| 012 | [Deny the other forms of never-run git commands](012-deny-other-forms-of-git-commands.md) | P1 | M | 2 / 4 / 7 (guess) | none | DONE |
| 013 | [Scan staged files for secrets before a commit](013-scan-staged-files-for-secrets.md) | P3 | S | 1 / 2 / 4 (guess) | none | DONE |
| 014 | [Trim `/drive` to what the built-in run skill lacks](014-trim-drive-to-what-run-lacks.md) | P3 | M | 3 / 5 / 9 (guess) | none | DONE |
| 015 | [Cut dead and repeated text from `/scope` and `/improve`](015-cut-dead-and-repeated-text-in-scope-and-improve.md) | P3 | L | 4 / 8 / 14 (guess) | 007 | DONE |
| 016 | [Load rarely needed upstream skills only when someone invokes them](016-load-rare-upstream-skills-on-demand.md) | P2 | M | 3 / 5 / 9 (guess) | none | DONE |
| 017 | [Add new template permission rules to a project's existing settings file](017-add-new-template-rules-to-existing-settings.md) | P1 | M | 3 / 5 / 9 (guess) | 012, 016 | DONE |
| 018 | [Close the gaps that the reports of plans 006 to 017 left open](018-close-gaps-left-by-plans-006-017.md) | P2 | M | 2 / 4 / 7 (guess) | none | DONE |
| 019 | [Publish skills that pass Snyk, and restore the flagged rules in each project through overwrites](019-clear-snyk-findings-with-per-project-overwrites.md) | P2 | L | 6 / 11 / 18 (guess) | none | DONE |
| 020 | [Keep overwrites in each project, and bundle overwritten skills for the chat app](020-overwrites-live-in-each-project.md) | P1 | M | 3 / 6 / 10 (guess) | 019 | DONE |
| 021 | [Route planning and execution to the best model on each subscription](021-route-planning-and-execution-by-subscription.md) | P2 | M | 3 / 6 / 10 (guess) | none | DONE |
| 022 | [Refresh the routing scores from each LiveBench release with one command](022-refresh-routing-scores-from-livebench.md) | P2 | M | 4 / 8 / 14 (guess) | 021 | DONE |
| 023 | [Agents ask the right first questions, report progress, and catch stalled runs](023-first-questions-progress-and-stalls.md) | P2 | M | 5 / 9 / 15 (guess) | 021 | DONE |
| 024 | [`update` says when an audit of the author's own skill is older than the skill](024-mark-stale-audits-on-own-skills.md) | P2 | M | 3 / 6 / 10 (guess) | none | DONE |
| 025 | [Finish what plans 001 to 024 left open](025-remaining-work-after-plan-024.md) | P3 | M | 9 / 16 / 27 (guess) | none | DONE |
| 026 | [Make the calibration log count the samples it holds, and keep it fed](026-make-calibration-count-its-samples.md) | P1 | M | 4 / 7 / 12 on Max 5x (guess) | none; two decisions inside | DONE |
| 027 | [Route every chunk through the one effort table](027-route-every-chunk-through-one-table.md) | P1 | M | 3 / 6 / 10 on Max 5x (guess) | runs after 026 (both edit `estimates.md`); one decision inside | DONE |
| 028 | [Put the handoff in one known place, and resume through `/scope`](028-carry-state-across-sessions.md) | P1 | S | 1 / 2 / 4 on Max 5x (guess) | 026, 027 (same files); one decision inside | DONE |
| 029 | [Stop `/improve` re-auditing what is settled and re-reading what its subagents read](029-stop-improve-repeating-work.md) | P2 | S | 1 / 2 / 4 on Max 5x (guess) | 028 (same `UPSTREAM.md`) | DONE |
| 030 | [State each always-loaded rule once, and make the two conflicting pairs agree](030-one-statement-per-rule-in-agents-md.md) | P2 | M | 2 / 4 / 7 on Max 5x (guess) | not in parallel with 028; one decision inside | DONE |
| 031 | [Make `skills-setup` run through its installed link, and fail when a step fails](031-make-the-cli-fail-loudly.md) | P1 | M | 3 / 6 / 10 on Max 5x (guess) | 030 (same `bin/cli.mjs`); two decisions inside | DONE |
| 032 | [Keep a run's record while its command still runs, and fix the runner's examples](032-track-the-runners-child-process.md) | P2 | S | 2 / 3 / 6 on Max 5x (guess) | none | DONE |
| 033 | [Let `/explore` apply its own skip rule, and keep variant output out of the patches](033-let-explore-apply-its-skip-rule.md) | P2 | S | 1 / 1 / 3 on Max 5x (guess) | 027 (tier names) | DONE |
| 034 | [Make seven checks able to fail, and keep the gate from waiting out real deadlines](034-make-the-checks-able-to-fail.md) | P2 | M | 3 / 6 / 10 on Max 5x (guess) | 027, 031 (same tests); one decision inside | DONE |
| 035 | [Pin the fetched writing rules, and let the skim check read tables and CRLF files](035-pin-the-writing-rules-and-skim-tables.md) | P3 | S | 1 / 3 / 5 on Max 5x (guess) | none | DONE |
| 036 | [Keep one task per session, name every helper's model, and set effort by tier](036-one-task-per-session-and-named-helpers.md) | P1 | M | 2 / 4 / 6 on Max 5x (scaled from waves 1 to 4) | 040's first audit; two decisions, recorded 2026-12-10 | DONE |
| 037 | [Warn when a project's own rules pass a token budget](037-budget-for-a-projects-own-rules.md) | P1 | M | 2 / 4 / 6 on Max 5x (scaled from waves 1 to 4) | 040's first audit; one decision, recorded 2026-12-10 | DONE |
| 038 | [Time unattended executor runs apart from interactive stages](038-time-unattended-executors-apart.md) | P2 | M | 2 / 3 / 5 on Max 5x (scaled from waves 1 to 4) | 036 (same `estimates.md`), 039 (same `skills/scope/SKILL.md` and `skills/explore/SKILL.md`); two decisions, recorded 2026-12-10 | DONE |
| 039 | [Replace the handoff's self-check pass with a path check, and the capital-letter rules in `/improve` with their reasons](039-remove-the-self-check-ritual-and-shouting.md) | P2 | S | 1 / 1 / 2 on Max 5x (scaled from waves 1 to 4) | 040's first audit; one decision, recorded 2026-12-10 | DONE |
| 040 | [Measure the harness before and after plans 036 to 039](040-measure-the-harness.md) | P1 | M | 2 / 4 / 8 on Max 5x, two audits (scaled from waves 1 to 4) | none for the first audit; 036 to 039 for the second; one decision, recorded 2026-12-10 | DONE |
| 041 | [Close the four open findings of the second harness audit](041-close-the-open-harness-findings.md) | P2 | M | 2 / 3 / 5 on Max 5x (guess scaled by 0.98, measured) | 040 (reads rows H1 to H4); three decisions inside | DONE |
| 042 | [Check tools, connections and permissions before a task starts](042-check-the-setup-before-a-task.md) | P1 | M | 3 / 6 / 10 on Max 5x (guess) | none; one decision, the form, open for the author | DONE |
| 043 | [Hand executor steps to Codex from Claude chat, and read the Plus limits](043-hand-executor-steps-to-codex.md) | P1 | M | Codex on Plus: unknown, no rows; 2 / 4 / 7 on Max 5x if Plus is used up (guess scaled by 0.98, measured) | none | DONE (2026-12-11) · run on Codex: 6 % of the Plus 5-hour window, 5 min; step 6 passed outside the Codex sandbox. Review fixes on Opus 5.5: `--timeout` capped at 2147483 s, child stopped with SIGTERM, two new tests; 388 of 388 |
| 044 | [Send a plan's executor steps to Codex outside /scope too](044-send-plan-steps-to-codex-outside-scope.md) | P1 | S | Codex on Plus: 1 / 3 / 6 of the 5-hour window (guess, 0 of 3 samples); 1 / 2 / 4 on Max 5x if Plus is used up (guess scaled by 0.98, measured) | 043; one decision for the author; a clean tree for `template/AGENTS.md` and `AGENTS.md` | DONE (2026-12-11) · Codex gpt-6.1-terra Low did steps 1 to 3 in two tries, 1 % of the Plus 5-hour window, 2 min. The sentence went over the session-cost budgets, so it was shortened and the section's opening trimmed; 4 to 9 tokens left per profile. 389 of 389 |
| 045 | [Free token room in the policy by moving the review how-to into a reference](045-free-policy-token-room.md) | P2 | S | Codex on Plus: 1 / 2 / 4 of the 5-hour window (guess, 1 of 3 samples); 1 / 2 / 4 on Max 5x if Plus is used up (guess scaled by 0.98, measured) | 044; a clean tree for its paths | DONE (2026-12-11) · Codex gpt-6.1-terra Low, one try, 1 % of the Plus 5-hour window, 2 min. How to pick and brief a reviewer moved from the Verifying bullet into `skills/drive/references/fresh-review.md`; budgets lowered by 140; 101 to 106 tokens of room per profile. The review's five problems in the moved text are fixed. 389 of 389 |
| 046 | [Route GPT-6.3 Astra before LiveBench scores it](046-route-gpt-6-3-astra.md) | P1 | S | 3 / 6 / 10 on Max 5x (guess scaled by 0.98, measured) | 021, 022 | DONE (2026-12-14) · GPT-6.3 Astra takes the Deep plan review, the several-part executor row and the retry row, scored from GPT-6.2 Astra's LiveBench row until its own arrives; Plus week kept at $53. `/improve` pairs Opus 5.5 with the newest GPT Astra instead of Sol |
| 047 | [Let GPT-6.3 Astra plan, on ChatGPT Pro](047-astra-plans-on-chatgpt-pro.md) | P1 | M | Codex on Pro: 1 / 3 / 6 of the weekly window (guess, no Pro rows); 2 / 4 / 7 on Max 5x for checks and review (guess scaled by 0.98, measured) | 043, 046; four decisions recorded 2026-12-14 | DONE (2026-12-14) · Codex gpt-6.3-astra Medium, one try, under 1 % of the Pro weekly window, 6 min; 462 of 462 after deleting a test that passed either way. All four consumer projects updated to `cd10e4e`, and the six open sessions told |
| 048 | [Choose models by quality per token](048-choose-models-by-quality-per-token.md) | P1 | L | Codex Pro 5x weekly 3 / 8 / 16 (guess), Claude Max 5x five-hour 2 / 4 / 7 (scaled guess) | 046, 047 | DONE (2026-12-14) · Planned by gpt-6.3-astra High in Codex, built by gpt-6.3-astra Medium in two runs. Models are ranked by quality per point of the weekly allowance, with a 90 % floor for Standard and Deep work; Claude planners take over without Codex. 492 of 492. Later the same day, Fable left automatic routing: it runs only when the author asks; 489 of 489. On 2026-12-15 preflight learned to accept a model named by the author; 497 of 497 |
| 049 | [Cut wasted work in the Codex handoff](049-cut-wasted-work-in-the-codex-handoff.md) | P1 | L | Codex Pro 5x weekly 1 / 2.25 / 5 (picker-based guess), Claude Max 5x five-hour 5 / 9 / 16 (scaled guess) | 032, 038, 043, 047, 048 | DONE (2026-12-15) · Planned by gpt-6.3-astra High in Codex, built by gpt-6.3-astra Medium in seven runs, 26 min 37 s in all, while the Pro week went from 5% to 6%. Handoff prompts reuse loaded rules; calibration reads seconds and `about`, giving an executor time factor of 0.83 from 6 samples; `check-executor.mjs` follows one thread and turn; the runner passes a file with `--stdin`; every handoff runs `codex exec --json` through the runner, with no plugin route; 20 offline handoff tests use a fake `codex`. Five fresh reviews on Opus 5.5, nothing blocking. 595 of 595 |
| 050 | [Route Opus 5.6, and Opus 5.5 only when clearly cheaper](050-route-opus-5-6.md) | P1 | S | none written before the work | 048 | DONE (2026-12-22) · Built by Opus 5.6 in Claude Code. An older version competes only when it costs at least 25% less at the same effort on both LiveBench and CursorBench. 679 of 679. Consumer projects wait for the push |
| 051 | [Stop routes at High effort and fit the work into $120 a month](051-cap-effort-and-fit-two-subscriptions.md) | P1 | S | about 2% of a Max 5x week (guess) | 048, 050 | IN PROGRESS · Steps 1 to 4 done 2026-12-23. Step 5, the move to ChatGPT Plus, waits for the renewal around 2027-01-14 |
| 052 | [One scratch folder, and no deletes outside it](052-one-scratch-folder-and-safe-deletes.md) | P1 | M | 3 / 6 / 10 (guess) | none | APPROVED 26 Dec 2026; the plan's last section says what is in force |

Status values: `TODO` | `IN PROGRESS, steps 1–N verified` | `BLOCKED, <reason>` | `DONE` | `REJECTED, <reason>`.

## Schedule for plans 026 to 035, decided 2026-12-09

The author chose the recommended option in every decision, and recorded each in its plan.
Every plan runs on Claude Code on the Max 5x plan, unattended, in this checkout, with no
worktree. Plans in one wave touch no file in common, so they may run at the same time.

| Wave | Plan | Executor | Reviewer of the diff | Estimate, % of the 5-hour window |
|---|---|---|---|---|
| 1 | 026 | Opus 5.5 Medium | Opus 5.5 High | 4 / 7 / 12 (guess) |
| 1 | 030 | Opus 5.5 Medium | Opus 5.5 High | 2 / 4 / 7 (guess) |
| 1 | 032 | Opus 5.5 High: signals and orphaned processes resist a first guess | Opus 5.5 High | 2 / 3 / 6 (guess) |
| 1 | 035 | Opus 5.5 Medium | Opus 5.5 High | 1 / 3 / 5 (guess) |
| 2 | 027 | Opus 5.5 Medium | Opus 5.5 High | 3 / 6 / 10 (guess) |
| 2 | 031 | Opus 5.5 Medium | Opus 5.5 High | 3 / 6 / 10 (guess) |
| 3 | 028 | Haiku 5.5 | Haiku 5.5 | 1 / 2 / 4 (guess) |
| 3 | 033 | Haiku 5.5 | Haiku 5.5 | 1 / 1 / 3 (guess) |
| 3 | 034 | Opus 5.5 Medium | Opus 5.5 High | 3 / 6 / 10 (guess) |
| 4 | 029 | Haiku 5.5 | Haiku 5.5 | 1 / 2 / 4 (guess) |

All waves: 21 / 40 / 71 % of one 5-hour window, before the reviewers. Waves 1 and 2 fit one
window with the 15 % reserve that parallel sessions need; waves 3 and 4 go in the next one.

- **Executors do not edit this index.** Several run at once, so the coordinating session
  updates each row after the run and its review.
- **Executors run only their plan's narrow tests.** A full `npm test` while another wave member
  is mid-edit can fail on that member's half-done change. The coordinating session runs the
  full gate once at the end of each wave.
- **Stop rule.** The coordinating session reads usage before each wave and between runs, and
  starts nothing that would pass 85 % of the 5-hour window. The weekly share per window is not
  measured on this plan yet: read `/usage` after wave 1 and scale the rest from it.
- **No commits by executors.** Each run prints its paths; the author commits after the review.

Wave 1, measured on 2026-12-09 from 22:27 to 22:40 (`/usage`, whole percentages): the 5-hour window
went from 2 % to 13 % and the week from 44 % to 45 %. That is about 0.09 weekly points per window
point, and anywhere from 0 to 0.2 because both readings are rounded. The 11 window points cover
the four executors, four Opus reviews with three re-review rounds, and the coordinating session, against the 9 / 17 / 30 guess
for the executors alone. The executors ran 4 min 8 s (026), 2 min 5 s (030), 2 min 47 s (032) and
53 s (035), far below their 20 min to 2 h 10 min guesses.

Wave 2, measured on 2026-12-09 from 22:43 to 22:55 (`/usage`, whole percentages): the 5-hour window
went from 14 % to 22 % and the week from 45 % to 46 %. The 8 window points cover the two
executors, two Opus reviews with one re-review round each, and the coordinating session, against
the 6 / 12 / 20 guess for the executors alone. The executors ran 2 min 29 s (027) and 5 min 58 s
(031), far below their 50 min to 1 h 40 min guesses. Each review found one blocking problem: in
027 the role table listed the Deep executor after a row that takes every step, and in 031 the new
setup loop broke the one-command-per-line check on shell examples.

Wave 3, measured on 2026-12-09 from 23:13 to 23:28 (`/usage`, whole percentages): the 5-hour window
went from 23 % to 28 % and the week stayed at 46 %. The 5 window points cover the three
executors, three Haiku review rounds for 028 and 033 together, one Opus review of 034, and the
coordinating session, against the 5 / 9 / 17 guess for the executors alone. The executors ran
40 s (028), 33 s (033) and 5 min 54 s (034), far below their 15 min to 1 h 40 min guesses. The
Haiku reviews found one blocking problem in each text change: in 028 `reconcile.md` still named a
second handoff file, and in 033 the rule for log rows without touched files contradicted the skip
rule. The Opus review of 034 found nothing blocking. The gate took 18.8 s against 18.7 s before:
`test/stale-audits.test.mjs` fell from 18 s to 3.7 s, but `test/run-log.test.mjs`, which plan 032
made 18.1 s long, now sets the gate's time.

Wave 4, measured on 2026-12-09 from 23:30 to 23:33 (`/usage`, whole percentages): the 5-hour window
stayed at 29 % and the week at 47 %. Less than one window point covers the executor, two Haiku
review rounds and the coordinating session, against the 1 / 2 / 4 guess for the executor alone.
The executor ran 66 s against a 20 to 40 min guess. The first review found two blocking problems:
Phase 1 read `plans/README.md` and `findings.md` without naming the folder, which may be
`advisor-plans/`, and an older line in `UPSTREAM.md` still said Phase 3 writes
`plans/findings.md`. Both were fixed, and the second round found nothing blocking. A third item,
that the secret-scanner rule points to a playbook section the main agent may not read, was
rejected: `SKILL.md` states that rule in full.

All four waves together used 24 points of the 5-hour window (11, 8, 5 and under 1), and 27 from
2 % to 29 % with the work between waves. That includes every review and the coordinating
sessions, against the 21 / 40 / 71 guess for the executors alone. The week went from 44 % to
47 %, 3 points, so one wave's weekly share is below what whole percentages can show. Every
executor finished in under 6 minutes, while the guesses ran from 15 minutes to over 2 hours.
The first Haiku review of each of the three Haiku-run plans, 028, 029 and 033, found at least
one blocking problem.

## Schedule for plans 036 to 040, planned 2026-12-10

Every plan runs on Claude Code on the Max 5x plan, unattended, in this checkout, with no
worktree. Plans in one wave touch no file in common, so they may run at the same time. Each plan
holds one or more decisions for the author; a wave starts only when the decisions of its plans
are recorded in those plans.

| Wave | Plan | Executor | Reviewer of the diff | Estimate, % of the 5-hour window |
|---|---|---|---|---|
| 0 | 040, steps 1 to 4: the baseline audit. DONE 2026-12-10 | Opus 5.5 High | none yet: one review after step 9 | 1 / 2 / 4 (scaled) |
| 1 | 036 | Opus 5.5 Medium | Opus 5.5 High | 2 / 4 / 6 (scaled) |
| 1 | 037 | Opus 5.5 Medium | Opus 5.5 High | 2 / 4 / 6 (scaled) |
| 1 | 039 | Haiku 5.5 | Haiku 5.5 | 1 / 1 / 2 (scaled) |
| 2 | 038 | Opus 5.5 Medium | Opus 5.5 High | 2 / 3 / 5 (scaled) |
| 3 | 040, steps 5 to 9: the second audit | Opus 5.5 High | Haiku 5.5 | 1 / 2 / 4 (scaled) |

All waves: 9 / 16 / 27 % of one 5-hour window. Unlike the schedule for plans 026 to 035, these
figures include the reviews and the coordinating session. Each is a guess scaled by 0.6: waves 1
to 4 of plans 026 to 035 used 24 window points, everything included, against a likely guess of
40 for the executors alone. The whole schedule fits one window with the 15 % reserve that
parallel sessions need, if the window is below 58 % when wave 0 starts. Run time: each executor
0.5 to 6 min, the range measured in those waves, and waves 1 and 2 about 3 to 15 min each with
their reviews, as those waves took. Waves 0 and 3 are the two audits, 5 to 20 min each, a guess
because no audit has a measured sample. About 15 min to 1 h 10 min in all.

- **Wave 0 runs first, alone.** Plan 040's baseline must read the harness before plans 036, 037
  and 039 change it. Wave 3 runs only after 038 is DONE.
- **Plan 038 runs in wave 2, after 036 and 039.** It edits `estimates.md` after 036, and
  `skills/scope/SKILL.md` and `skills/explore/SKILL.md` after 039. The author answered its
  Decision 2 after wave 1, as the wave 2 record below says.
- **Executors do not edit this index.** Several run at once, so the coordinating session updates
  each row after the run and its review. Plan 040 is the one exception: it runs alone in waves 0
  and 3, and edits only its own row and the "Harness audit findings" section it creates.
- **Executors run only their plan's narrow tests.** A full `npm test` while another wave member
  is mid-edit can fail on that member's half-done change. The coordinating session runs the full
  gate once at the end of each wave.
- **A wave starts on a clean tree.** `git status --short` prints nothing before a wave starts: the
  author commits the previous wave's paths after its review. Each plan's own `git status` check
  then shows only that wave's work.
- **One fresh review per plan stays.** Fresh reviews found blocking problems in 7 of the 10 plans
  026 to 035 after their own tests had passed. A review per stage is kept back until plan 040 has
  measured the rest.
- **Stop rule.** The coordinating session reads usage before each wave and between runs, and
  starts nothing that would pass 85 % of the 5-hour window.
- **No commits by executors.** Each run prints its paths; the author commits after the review.
- **Record each wave** as the schedule for plans 026 to 035 does: the window and weekly readings
  before and after, and each executor's run time. From wave 3 on, log executor estimates with
  `"run": "executor"`, which plan 038 adds.

Wave 0 ran on 2026-12-10. The baseline audit found 19 problems; plan 040 lists them under "Baseline
audit, 2026-12-10". Seven became new steps: B3, B14 and B15 in plan 039, B17 in plan 036, and
B7, B12 and B19 in plan 038. The window and weekly readings were not taken in that session. The
author answered every decision of plans 036, 037, 039 and 040, and decision 1 of plan 038, on
2026-12-10, each with the recommended option.

Wave 1, measured on 2026-12-10 from 11:26 to 11:36 (`/usage`, whole percentages): the 5-hour window
went from 7 % to 13 % and the week from 48 % to 49 %. The 6 window points cover the three
executors, two Opus reviews with one re-review round each, one Haiku review, and the coordinating
session, against the 5 / 9 / 14 guess for the wave. The executors ran 75 s (036), 156 s (037)
and 113 s (039), against guesses of 2 to 6 min and 0.5 to 2 min. The Opus review of 036 found
three blocking problems. The helper rule forbade the fresh reviews that Verifying requires. The
printed prompt line told parallel streams to write the plan file. And the window check had lost
"minus the handoff reserve". The fixes used both fallback cuts of its step 6. The Opus review of
037 found one: `update` crashed when `CLAUDE.md` linked to a folder. The Haiku review of 039
found none. The always-loaded count fell by 6 tokens in every profile, `core` from 5,828 to
5,822, all from `template/AGENTS.md`. The gate passed in 19.1 s.

Wave 2, measured on 2026-12-10 from 11:42 to 11:50 (`/usage`, whole percentages): the 5-hour window
went from 15 % to 18 % and the week from 49 % to 50 %. The 3 window points cover the executor, one
Opus review and the coordinating session, against the 2 / 3 / 5 guess for plan 038. Before the wave,
the author answered plan 038's decision 2: `/scope` follows Long runs, which plan 036 had cut to
"past about 150k tokens, or after 4 hours of activity". The executor ran 167 s against a guess of 1 to
6 min. The Opus review took 4 min 30 s and found no blocking problem. With the change undone, it saw
all three new tests fail. It ran the old and the new script on the same logs, which have no `run`
key, 732 runs in all, and found no difference.

The review left six notes for later work. A "Runs as" cell other than "executor" counts as
interactive without a warning, as step 3 asks, and the column is found only by the exact header
"Runs as". The `--plans` help, the `/scope` stage table and CALIBRATION ROWS in `estimates.md` do
not name the column yet. No test covers the new help text, three sentences could be plainer, and
usage samples still mix both kinds of run, as the plan's scope says. The always-loaded count did
not move, `core` 5,822. The gate passed in 19.0 s.

## Harness audit findings

Plan 040 keeps this table: one row per finding that its second audit still finds open or new.

| # | Finding | File:line | First seen | Status |
|---|---|---|---|---|
| H1 | The `/scope` session runs as the Deep planner, Fable 5.2 High, and no test of that role at medium is recorded. Fable 5.2's notes start at high; the Opus 5.5 notes the audit uses start at medium. Plan 040, A3. | `skills/scope/SKILL.md:249-251`; `skills/scope/references/estimates.md:44` | 2026-12-10, baseline B7 | fixed by plan 041: `grep -c "Opus 5.5 at extra high effort" skills/scope/SKILL.md` → 1 |
| H2 | STAGE REPORTS scales the time left of every remaining stage by one factor, from a command without `--run`, so executor stages get the interactive factor. Plan 040, A4. | `skills/scope/references/estimates.md:147-153` | 2026-12-10, baseline B8 | fixed by plan 041: its Done checks 3 and 4 print 1 (`--run executor` once in STAGE REPORTS, and the "runs as" column in the `/scope` stage table) |
| H3 | Long runs hands a session off "after 4 hours of activity", but nothing shows the model a session's age, and "activity" is defined only in plan 036. Plan 040, A6. | `AGENTS.md:93` (`template/AGENTS.md:69`) | 2026-12-10, second audit A6 | fixed by plan 041: `node --test test/session-age.test.mjs` → 4 pass, 0 fail, and `node skills/scope/scripts/session-age.mjs` in Claude Code prints a line that starts "session started" |
| H4 | `/improve` takes its audit helpers' model "from the effort table", which has no helper row. Its Deep row and the helper line below the role table give two different models. Plan 040, A7. | `skills/improve/SKILL.md:47`; `skills/scope/references/estimates.md:44`, `:76-78` | 2026-12-10, second audit A7 | fixed by plan 041: `grep -c "from the effort table" skills/improve/SKILL.md` → 0 |
| H5 | When a tool a task needs is missing, the agent sends the author to a setting it has not checked, by a menu path copied from a guide. The setting was already on; the tool was missing for another reason. Policy needs a rule: before asking the author to change anything, find the cause from the tool's own state (its server or connector list, the app's log, its config files); name only controls seen in the app or its manual; give every step down to the switch; and when the cause stays unknown, say what was checked instead of guessing a fix. A brief that hands a task to another session must not tell it to ask the author for a fix by name either. | `template/AGENTS.md` (Long runs, Verifying); the brief-writing references | 2026-12-11, a side session in another project | fixed by the Verifying rule on 2026-12-18: `grep -c "A step the author does by hand" template/AGENTS.md AGENTS.md` → 1 in each |

## Older plans without a number

- [calibration-learning.md](calibration-learning.md) — DONE, 2026-12-02
- [explore-mode.md](explore-mode.md) — DONE, 2026-12-02

## Findings considered and rejected

- Rewriting the largest skill bodies, at 3,500 to 5,700 tokens each, is left out for now. They load only when a skill is invoked, and how often that happens is not measured yet. Plan 015 cuts only dead and repeated text from `/scope` and `/improve`, not their working steps.
- **Worktrees in `/explore`.** The skill uses clones on purpose. A worktree shares refs with the repository and skips ignored files and per-copy installs, and Cursor and Codex have no worktree option.

From the 18-slice review of 2026-12-09. Plans 026 to 035 hold the rest. "Deferred" means confirmed but not planned in that run; the others were checked and dropped.

- Savings rows counted in `calibration advise` ratios: deferred. Latent: the log held 0 savings rows on 2026-12-09.
- A marker for handoff rows, so RESERVE can find "a measured handoff result": deferred until plan 026's choice of store.
- The estimate id in the runbook's prompts: deferred until plan 026's choice of store.
- `plain-english` installed both at user level and in `core`: dropped. No double listing could be shown; a session in this repository lists the skill once.
- `plain-english` Review both edits (steps 1-2) and reports (steps 3-4): dropped. Skim flags are fixed in place and rule findings are reported; the steps do not conflict.
- The Cursor rules file repeats Non-negotiable and has drifted: deferred. It is seed-only, so a change reaches no existing project; first check what Cursor loads.
- Plan 014 trimmed `/drive` launch advice that Cursor and Codex may lack: deferred. Needs a check of how those tools launch an app.
- `/drive` wires a project's gate to the runner inside the skill folder, which may be a plugin cache: deferred. Needs a decision on copying the runner into the generated verify skill. Plan 032 fixes only the examples.
- The `feature-map-example/` files do not key steps by sub-feature ID: deferred, low.
- The runbook writes `plans/NNN-slug.md` from plan mode, while `docs/improve.md` says plan mode blocks writes: deferred, low; not checked beyond the quoted lines.
- `docs/updating.md` says the wrapper does not update user-level skills, while `global` exists (`bin/cli.mjs:1112`): deferred; what `global` does was not read.
- `bin/agents-md.mjs` skip ranges hide the routing and policy markers from `nextBoundary`: deferred. It fails safe: on 2026-12-09 an unmarked Verifying section before the routing block gave a conflict and no write.
- `applyRouting` passes the block to `String.replace`, so `$` sequences would expand: deferred, latent.
- `arg()` takes the next flag as a missing value; `staleHandEntered` skips an unparsable date; `renderModelsDoc` hard-codes the LiveBench part names; `latestRelease` may pick a date from the bundle; `staleAuditReport` drops every line when one request ignores the abort: deferred, P3 each.
- Calibration's standalone parity test skips `savings`, `add result` and `--help`: dropped. The copy is the same file; the tested commands already catch a broken import path.
- The routing-block test checks only the `cli` profile: dropped. Every profile runs the same `routingBlock` code.
- Tests for a hashless edited policy section, `Add:` overwrite seeds, the tokens chart, nested `null` settings, and `gh pr create` sharing a block: deferred or latent, low each.
- `chflags` in `test/run-log.test.mjs` fails on Linux: dropped. Plan 025 already records it, and the repository has no CI.
- `session-cost.mjs` leaves third-party descriptions out: dropped. Fixed: on 2026-12-09 it counts every listed skill's description (web: 891 tokens, 11 listed).
- Plan 015 pointed `estimates.md` at a silent `node bin/calibration.mjs --help`: dropped. `estimates.md` names no such command.
- Plan 003's policy fingerprint needs `bin/agents-md.mjs` in consumers; zero-point readings left out of the savings study: dropped. History and study design; no savings rows exist.
- Mixed tools or models in one result's `covers`: dropped. `calibration.mjs:197-198` already refuses them.
- Result rows record `cap_pct_before` and `cap_pct_after`, which neither `advise` nor `savings` uses: dropped. They cost two numbers per row and are the only record of a stage's share of the weekly cap. `effort` and `limit`, named in the same finding, are used by `savings` (`calibration.mjs:334` and `:374`).
- A split-subscription estimate drops one subscription's cost: dropped. `estimates.md:167-170` already gives "plan:", "review:" and "execute:" figures, each on its own plan.
- The rules plan 023 added to `template/AGENTS.md` repeat its references: dropped beyond what plan 030 trims. Keeping them always loaded was that plan's choice.
- Text faults in finished plans (004, 005, 007, 008, 010, 011, 012, 014, 015, 016, 021, 022, 025, `calibration-learning.md`, `explore-mode.md`): dropped. They are history; each live effect is in plans 026 to 035.
