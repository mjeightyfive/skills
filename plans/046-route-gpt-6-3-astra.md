# Plan 046: Route GPT-6.3 Astra before LiveBench scores it

> **Executor instructions**: This plan is done. It records why the routing in `data/models.json`
> sits where it does since 2026-12-14. Plan 021 still holds the reasons for every row this plan
> does not change.

## Status

- **Priority**: P1
- **Effort**: S
- **Tier and model**: Standard — plan and execute: Opus 5.5 High (Claude Code), in one session
- **Estimate**: 3 / 6 / 10 % of the Max 5x window (guess scaled by 0.98, measured), 30 to 50 min
- **Risk**: MEDIUM — GPT-6.3 Astra's scores are borrowed from GPT-6.2 Astra until LiveBench
  measures it, so its place in the order rests on vendor and CursorBench numbers.
- **Depends on**: plans 021 and 022
- **Category**: direction
- **Planned at**: commit `68786c2`, 2026-12-14

## Stage table

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Research, code, tables and tests | done 2026-12-14 | the gate passes and a fresh review finds nothing blocking | interactive | Opus 5.5 High (Claude Code, Max 5x) | 3 / 6 / 10 | unknown | 13 to 21 min / about 40 min | guess scaled by 0.98 and 0.42, measured. The window was not read around it |
| Review | done 2026-12-14: two blocking and two other problems, all fixed; each fix's test fails with the fix undone. 456 of 456 | a fresh review finds nothing blocking | interactive | Codex on Plus, its default model, started from Claude Code | none | unknown | none / 3 min | no estimate written before it |

## Why this matters

OpenAI released GPT-6.3 Astra on 2026-12-11, in Codex on ChatGPT Plus. It costs the same per
token in the API as GPT-6.2 Astra, but Plus gives it three times the usage, so it now drains the
Plus week at about the rate of GPT-6.2 Sol. LiveBench's newest release, `20261106`, has no row for
it, and the next is not out. Without this plan the routing would keep three older GPT models in
roles that GPT-6.3 Astra does better and, on Plus, as cheaply.

## What the research found

Read on 2026-12-14.

- **Release and price.** OpenAI's launch post: rolling out in Codex to Plus, Pro, Business, Edu
  and Enterprise; API `gpt-6.3-astra` at $8 input and $40 output per million tokens, the same as
  GPT-6.2 Astra; three times the GPT-6.2 Astra usage on Plus, Pro and Business; medium effort for
  day-to-day use. (https://openai.com/index/introducing-gpt-6-3-astra/)
- **Plus allowance.** OpenAI's Codex pricing page, local messages per five hours on Plus:
  GPT-6.3 Astra 18-150, GPT-6.2 Astra 6-50, GPT-6.2 Sol 17-180, GPT-6.1 Terra 35-285. ChatGPT
  and Codex now share one allowance. (https://learn.chatgpt.com/docs/pricing)
- **Cost per task.** CursorBench `cursorbench-4.1`: GPT-6.3 Astra High 62.1 % at $4.27 against
  GPT-6.2 Astra High 62.8 % at $5.36, so about 0.8 of the cost for the same score. At medium,
  GPT-6.3 Astra scores 56.5 % at $1.86 against GPT-6.2 Sol Medium 50.5 % at $0.79.
- **Instruction following.** BenchLM, verified 2026-12-14: GPT-6.3 Astra 90.2, first on the
  board. The other routed models moved by at most 0.2 points; Grok 4.7 is no longer listed.
- **Weekly allowance in API dollars.** Wokey: Max 5x still $785 (week to 2026-12-07). Plus read
  $137 for the week to 2026-12-14, up from $53, and Wokey marks it as rechecking.
- **Claude plans.** Anthropic sells Max 5x as "Max" since 2026-10-30, and Max has a separate
  weekly limit for Fable on top of the limit for all models.
- **LiveBench.** No release folder exists after `20261106`.

## Decisions this plan records

The author chose both on 2026-12-14.

- **Score GPT-6.3 Astra from a stand-in row.** A `routing.models` entry may now carry
  `standIn: { livebench, costScale }`. Until LiveBench has the model's own row, its scores use
  the stand-in row with its own instruction-following score, and its quota uses that row's cost
  times `costScale`. GPT-6.3 Astra uses the `gpt-6.2-astra` row and a cost scale of 0.8, from
  CursorBench. The tables mark its scores "provisional". Once LiveBench publishes the real row,
  `models` uses it and warns until the stand-in is removed. Rejected: waiting for LiveBench,
  which would have left the strongest Codex model out of the order for about two weeks.
- **Keep the Plus week at $53.** Plus message limits for Sol and Terra did not change, so the
  jump to $137 most likely comes from people using GPT-6.3 Astra under its 3x allowance. That
  allowance is applied to GPT-6.3 Astra alone, as `allowanceScale: 3`, which divides its quota.
  Rejected: $137 for every Codex model, which Wokey itself is rechecking.

## The order

Planners: Opus 5.5 High, then Fable 5.2 High, as before. GPT-6.3 Astra High replaces GPT-6.2
Astra High as the one review of a Deep plan: 75.5 against 74.0, and 3.6 % of the Plus week per
plan against 13.7 %.

Executors:

1. Opus 5.5 High, Deep steps. Unchanged: Deep work stays where Claude Code's deny rules hold,
   and Max 5x has about 15 times the Plus week.
2. gpt-6.1-terra Low, small, exact steps. Unchanged: 87.4 at 2.7 %, and the most messages per
   Plus window.
3. GPT-6.3 Astra Medium replaces GPT-6.2 Sol Medium for steps with several parts: 88.5
   (provisional) against 83.1, at 2.8 % against 2.5 % of the Plus week.
4. Opus 5.5 Medium, long steps and every step once Plus runs out. Unchanged.
5. Haiku 5.5, mechanical edits. Unchanged.
6. GPT-6.3 Astra High replaces GPT-6 Astra High to retry a short, hard step that failed twice:
   2.8 % against 7.1 % per step.

## The `/improve` pairing

The author chose on 2026-12-14 to move the second `/improve` advisor from GPT-6.2 Sol to GPT-6.3
Astra, at the same efforts: Max for `/improve deep`, High for the other advisor commands, Medium
for `review-plan` and `reconcile`. On CursorBench, GPT-6.3 Astra High scores 62.1 % at $4.27 a
task against GPT-6.2 Sol High at 53.0 % and $1.06, and Plus gives it three times the usage. The
pairing picks the newest Astra version rather than the best score, because GPT-6.2 Astra High
still scores 0.7 points above GPT-6.3 Astra High at a higher cost. `snapshotFromPage` now
requires every family the pairing uses, instead of a fixed list.

GPT-6.2 Sol, GPT-6.2 Astra and GPT-6 Astra stay in `routing.models`, out of the order, so
`models` does not report them as new contenders.

## Done criteria

- [x] The gate passes.
- [x] The role table, the effort table, the proposing line and `routing.json` name GPT-6.3 Astra
      where the order above says.
- [x] The stand-in tests fail with `bin/models.mjs` from commit `68786c2`.
- [x] `docs/runbook.md`, `executors.md` and `needs.md` name GPT-6.3 Astra.
- [x] `docs/improve.md` and `docs/models.md` pair Opus 5.5 with GPT-6.3 Astra.

## Maintenance notes

- When LiveBench publishes a release with `gpt-6.3-astra`, `node bin/cli.mjs models` warns.
  Remove the `standIn`, keep `allowanceScale` while OpenAI's message estimates still show the
  3x gap, and check the order against the real scores.
- Re-read Wokey's Plus figure after 2026-12-21. If $137 holds for a second week, decide whether
  `weeklyApiDollars` moves and whether `allowanceScale` then counts the 3x twice.
- The `/improve` pairing now takes the newest GPT Astra on CursorBench at each effort, with
  `newest: true` in `roles`. A newer Astra replaces the old one even when it scores a little
  lower, as GPT-6.3 Astra High (62.1 %) does against GPT-6.2 Astra High (62.8 %).
