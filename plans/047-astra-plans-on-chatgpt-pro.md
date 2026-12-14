# Plan 047: Let GPT-6.3 Astra plan, on ChatGPT Pro

> **Executor instructions**: Read this whole plan before the first edit. Run every step in
> order. Stop and report at any STOP line. Do not commit, stage, switch branches or push.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard. Plan: written by Opus 5.5 High (Claude Code, Max 5x) from a
  discussion the author settled on 2026-12-14, before the route in this plan existed. Execute:
  gpt-6.3-astra Medium (Codex, ChatGPT Pro 5x), started from Claude Code as `executors.md` says.
  Review and checks: Opus 5.5 Medium (Claude Code, Max 5x), a model of another family.
- **Estimate**: execute in Codex on Pro: 1 / 3 / 6 % of the weekly window (guess: no Pro rows).
  Review, checks and consumer updates in Claude Code: 2 / 4 / 7 % of the Max 5x 5-hour window
  (guess scaled by 0.98, measured). Run time: 5 to 30 min for the executor (guess, larger than
  the measured 0.5 to 6 min range), 15 to 30 min interactive (guess scaled by 0.42, measured).
- **Risk**: MEDIUM. Every later plan is written by the new planner route, so a gap in it shows
  up in every project that runs `update`.
- **Depends on**: plans 043 and 046
- **Category**: direction
- **Planned at**: commit `d04c17c`, 2026-12-14

## Stage table

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Steps 1 to 7 | done and verified (2026-12-14T19:36Z to 19:42Z; weekly window 0 % used before and after; 461 of 463 tests passed in Codex, the 2 failures were `pgrep` blocked by the sandbox) | the gate passes in Codex, or only sandbox-blocked tests fail | executor | gpt-6.3-astra Medium (Codex, ChatGPT Pro 5x) | 1 / 3 / 6 of the weekly window | 0 (under 0.5, the reading rounds to whole numbers) | 5 to 30 min / 5 min 40 s | guess, no Pro rows |
| Checks and review | done and verified (gate 463 of 463 here; fresh review on Opus 5.5 found nothing blocking, four minor points in the session report) | the gate passes here and a fresh review finds nothing blocking | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 4 | unknown (no Claude reading taken) | 10 to 20 min / 5 min | guess scaled by 0.98 and 0.42, measured |
| Steps 8 and 9 | done 2026-12-14: after the push of `cd10e4e`, `update --all` passed in all four consumer projects, the two with open sessions and, on the author's yes, the other two; each has the Astra planner rows. The note reached all six sessions | both projects updated and the six sessions told | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | 1 / 2 / 3 | unknown (no Claude reading taken) | 5 to 10 min / about 5 min | guess scaled by 0.98 and 0.42, measured |

## Why this matters

On 2026-12-14 the author moved Codex from ChatGPT Plus to ChatGPT Pro at $100 a month. Codex
reports the plan as `prolite`. The author also plans to move Claude Code from Max 5x down to
Claude Pro later. After both moves, Codex holds the larger allowance, and GPT-6.3 Astra beats
every Claude model on CursorBench at a fraction of the cost. The routing still plans with Opus
5.5 and Fable 5.2 in Claude Code, and every Codex rule assumes a 5-hour window that Pro does not
have.

## What was read on 2026-12-14

- **The plan Codex reports.** `codex app-server`, `account/read`: plan type `prolite`.
  `account/rateLimits/read`: one window, weekly, 0 % used, resets 2026-12-21. No 5-hour window.
- **OpenAI's Codex pricing page.** Pro plans at $100, $200 or $500 a month. "Pro plans
  currently have no five-hour limit." Weekly limits may apply. The page gives no per-model
  message counts for Pro. (https://learn.chatgpt.com/docs/pricing)
- **The $100 tier.** Announced 2026-04-09 with 5 times the Codex usage of Plus; the $200 tier
  gives 20 times. A launch offer of 10 times ended on 2026-05-31.
  (https://venturebeat.com/orchestration/openai-introduces-chatgpt-pro-usd100-tier-with-5x-usage-limits-for-codex,
  https://www.macrumors.com/2026/04/09/openai-pro-subscription-tiers/)
- **Weekly allowance in API dollars, Wokey, week to 2026-12-14.** Plus $137 (rechecking), Pro
  $200 tier $919 (rechecking), no row for the $100 tier. Claude Pro $205, Max 5x $785 (week to
  2026-12-07), Max 20x $1,974. (https://wokey.ai/coding-plan-comparison)
- **CursorBench, `data/benchmarks.json`.** Score and cost per task:

  | Model and effort | Score | Cost |
  |---|---|---|
  | GPT-6.3 Astra Max | 67.7 | $11.36 |
  | GPT-6.3 Astra Extra High | 64.4 | $6.49 |
  | GPT-6.3 Astra High | 62.1 | $4.27 |
  | Fable 5.2 Extra High | 58.8 | $17.84 |
  | GPT-6.3 Astra Medium | 56.5 | $1.86 |
  | Fable 5.2 High | 56.5 | $10.51 |
  | Opus 5.5 High | 54.5 | $3.87 |
  | Opus 5.5 Medium | 50.0 | $2.85 |

## Decisions the author made on 2026-12-14

1. **GPT models run from the Claude Code desktop app, through the Codex command-line tool,** as
   plans 043 and 044 set up. The author never switches to the Codex app to plan.
2. **GPT-6.3 Astra plans at High, and at Extra High for Deep plans.** Max stays for
   `/improve deep` and for when the author asks.
3. **New Claude sessions start on Opus 5.5 at Medium effort** from now. This was set in
   `~/.claude/settings.json` on 2026-12-14, outside this repository.
4. **Update both consumer projects and tell the six open sessions.** The author chose "Update
   both, notify all six": run `update` in the two consumer projects that had open sessions, then
   send each open session one line. That answer is the author's yes for steps 8 and 9. The
   brief that starts the run names the two projects and the six sessions.

Recorded without a question, as the default the plan's author chose:

- **The planning flow: Astra drafts, Claude relays.** The Claude session starts Astra in Codex.
  Astra writes a draft plan and at most four open questions, each with a recommended default.
  The Claude session asks the author in one round, sends the answers back to the same Codex
  thread, and Astra writes the plan file. The Claude session then checks the file.
- **The Pro week is 5 times the Plus week: $265.** That is 5 × $53, the Plus week plan 046 kept.
  Wokey has no row for the $100 tier, and its Plus figure of $137 is still being rechecked.
- **Deep steps stay on Opus 5.5 High in Claude Code.** The reason from plan 021 still holds:
  work that is hard to undo stays where Claude Code's deny rules apply.
- **Fable 5.2 leaves the order** but stays in `routing.models`. GPT-6.3 Astra Extra High scores
  64.4 at $6.49 against Fable 5.2 High at 56.5 and $10.51. Claude Pro may not include Fable.
- **Opus 5.5 High reviews a Deep plan once,** in a fresh Claude Code helper agent. It replaces
  the GPT-6.3 Astra review, so the reviewer is still of another family than the planner.

## The new order

Planners:

1. gpt-6.3-astra High (Codex): Standard plans, and every planning discussion.
2. gpt-6.3-astra Extra High (Codex): Deep plans, which include any plan that is hard to undo or
   that an executor follows without judgement.
3. Opus 5.5 High (Claude Code): a review, once, of a Deep plan Astra wrote: at most five problems.

Executors, in this order:

1. Opus 5.5 High (Claude Code): Deep steps, work that is hard to undo. Unchanged.
2. gpt-6.1-terra Low (Codex): small, exact steps. Unchanged.
3. gpt-6.3-astra Medium (Codex): steps with several parts, and long steps. Long steps move
   here from Opus 5.5 Medium, because Pro has no 5-hour window to run out mid-step.
4. Opus 5.5 Medium (Claude Code): every step once the Pro week runs out.
5. Haiku 5.5 (Claude Code): mechanical edits. Unchanged.
6. gpt-6.3-astra High (Codex): retry a short, hard step that failed twice. Unchanged.

Tiers: Deep plans with gpt-6.3-astra Extra High and is reviewed once by Opus 5.5 High; Standard
plans with gpt-6.3-astra High; execution rows as today, with "when Plus runs out" read as "when
the Pro week runs out".

## Steps

### Step 1: Routing data

In `data/models.json`, `routing`:

- `tools.Codex`: `subscription` "ChatGPT Pro 5x", `weeklyApiDollars` 265.
- `planners` and `executors`: the new order above, with each row's `use` text as written there.
- `tiers.deep.plan`: gpt-6.3-astra at effort `extra-high`; `tiers.deep.plan` review row: Opus 5.5
  High, "to review once". `tiers.standard.plan`: gpt-6.3-astra High. Every "when Plus runs out"
  becomes "when the Pro week runs out".
- `sources` and `handEntered`: add the OpenAI page's Pro line, the $100 tier's 5 times Plus
  with the two news links above, and Wokey's Claude Pro $205, each dated 2026-12-14.

`bin/models.mjs` already reads "Extra High" from CursorBench names. Make a routing row accept
`extra-high`, render it as "Extra High", and make `skills/scope/scripts/pick-model.mjs` print
the effort Codex takes, `xhigh`. Check with `codex exec --help` or the Codex config reference that
`xhigh` is the value `model_reasoning_effort` takes; STOP if it is not.

### Step 2: Regenerate the tables

Run `node bin/cli.mjs models`. It rewrites the effort table, the role table, the proposing line
in `skills/scope/references/estimates.md`, `skills/scope/references/routing.json` and the tables
in `docs/models.md`. Do not edit those blocks by hand.

### Step 3: The planning flow

Rewrite PLANNING in `skills/scope/references/estimates.md` for the flow under "Decisions":

- The Claude session starts the Standard or Deep planner in Codex by the route in
  `executors.md`, read-only for the draft. The prompt names the task, the files to read, the
  plan template, and asks for a draft plus at most four open questions with defaults.
- The Claude session asks the author those questions in one round, then resumes the same Codex
  thread with the answers and write access limited to `plans/`. Find the resume command first:
  `codex exec resume --help`, or the plugin's resume option. STOP if neither can resume a
  thread, and report what each offers.
- After two rounds with no new decision, the open point goes into the plan as a decision for
  the author, with its options. This replaces "after two turns with no new decision".
- The Deep plan review runs once in a fresh Claude Code helper on Opus 5.5 High: at most five
  problems, each naming the step it breaks. The Claude session sends them to the Codex thread,
  which decides what changes.
- Replace the CursorBench reasons for Fable's effort with Astra's: Extra High scores 64.4 at
  $6.49 against Max at 67.7 and $11.36, so Max only when the author asks.

In `skills/scope/references/prompts.md`, replace PLAN REVIEW IN CODEX with two prompts: PLAN IN
CODEX (the draft turn and the answer turn) and PLAN REVIEW (the Opus helper's brief).
In `skills/scope/references/executors.md`, say that planner runs use the same route, with the
effort `high` or `xhigh`, and say how a planner run's report is read.

### Step 4: Limits on Pro

Pro has one window, weekly. Plus has two.

- `skills/scope/scripts/codex-usage.mjs`: its messages and header name the Codex limits, not
  "Plus limits". A Pro answer with only a weekly window already prints; keep that.
- `executors.md` LIMITS and the needs-file example, `skills/preflight/references/needs.md` and
  `needs-example.json`: on Pro, a Codex step's estimate is a share of the weekly window, and
  the weekly window comes first. Name both plans.
- Check what preflight does when a usage `pattern` for the 5-hour window does not match a Pro
  line. A window the plan lacks must not block a run. If it blocks, fix preflight, not the
  pattern, and add a test.
- In `estimates.md` PLAN, OpenAI now publishes multiples for Codex: Plus 1, Pro 5x 5, Pro 20x
  20. Rows from Plus convert to Pro 5x by dividing by 5 and are marked "scaled", like the Claude
  plans. Change "Other tools publish no multiples" to match.

### Step 5: The rest of the wording

`grep -rn "Plus" skills template docs bin data` and change each line that means the plan in use
now to Pro, or to "the Codex plan" where it holds for both. Leave finished plans in `plans/`
alone: they are history. Files the grep found on 2026-12-14: `docs/runbook.md`,
`docs/models.md`, `docs/agents.md`, `skills/preflight/references/needs.md`, and the scope files
above.

### Step 6: Tests

Update the expected strings in `test/models.test.mjs`, `test/livebench.test.mjs`,
`test/pick-model.test.mjs`, `test/codex-usage.test.mjs` and `test/preflight.test.mjs`. Add tests
that a caller can observe:

- the role table renders a Codex planner as "gpt-6.3-astra Extra High (Codex (ChatGPT Pro 5x))",
  and `pick-model.mjs --tier deep --role plan` prints the effort `xhigh`;
- `codex-usage.mjs` prints `codex usage plan prolite: weekly window 0% used, resets …` for an
  answer with only a weekly window;
- preflight passes a Codex step on a Pro line that has no 5-hour window.

Each new test must fail with its change undone. Do not change an expected value only to reach
green: change it only where the routing above changed it.

### Step 7: Gate

Run `node .agents/skills/drive/scripts/run-log.mjs -- npm test`. When the full suite fails only
on tests the sandbox blocks, list them and go on: the session that started you runs it again.

### Step 8: Consumer projects (Claude session, after the review)

Run `skills-setup update` in the two consumer projects the brief names, as
`docs/updating.md` says, through the runner. It rewrites only `.agents/skills` and the marked
blocks. Read each project's `git status --short` first and list unrelated changes left alone.

### Step 9: Tell the open sessions (Claude session)

Send each session that is open on 2026-12-14 one line: "The model routing changed (skills plan
047): GPT-6.3 Astra now plans in Codex, at High, and at Extra High for Deep plans. Re-read the
role table in .agents/skills/scope/references/estimates.md before your next estimate or plan."
The brief names the six sessions. Skip a session that is working at the time, and say so. The
other consumer projects in `<data>/skills-consumers` are updated only on the author's yes.

## Done criteria

- [x] The gate passes.
- [x] The role table and the effort table show the order above, with Codex on "ChatGPT Pro 5x".
- [x] `pick-model.mjs --tier standard --role plan` prints gpt-6.3-astra and `high`; `--tier
      deep --role plan` prints gpt-6.3-astra and `xhigh`.
- [x] PLANNING, `prompts.md` and `executors.md` describe the draft, the one round of questions,
      the resumed thread and the Opus review.
- [x] No line in `skills`, `template`, `docs` or `bin` says Plus where it means the plan in use.
- [x] Each new test fails with its change undone. Three of four did; the weekly-only test in `test/codex-usage.test.mjs` passed either way, because step 4 kept behaviour that already worked, so it was deleted as Verifying in AGENTS.md says.
- [x] A fresh review on Opus 5.5 finds nothing blocking.
- [x] Both consumer projects are updated and the six sessions told. All four consumer projects were updated after the push.

## Maintenance notes

- **When the author moves Claude Code to Claude Pro**: set `"Claude Code": "Pro"` in
  `~/.ai/subscriptions.json`, set `routing.tools["Claude Code"]` to `subscription` "Pro" and
  `weeklyApiDollars` 205 (Wokey, 2026-12-14; re-read it then), run `node bin/cli.mjs models`
  and `update` in each consumer. The order needs no other change: no planner runs in Claude
  Code, and Opus 5.5 Medium is already the default for new sessions.
- Re-read Wokey after 2026-12-21. If it lists the $100 tier, replace the $265 guess.
- When LiveBench scores gpt-6.3-astra, plan 046's maintenance note applies.
