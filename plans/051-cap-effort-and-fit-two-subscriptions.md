# Plan 051: Stop routes at High effort and fit the work into $120 a month

> Steps 1 to 4 are done. Step 5 waits for the ChatGPT Pro renewal, around 2027-01-14.

## Status

- **Priority**: P1
- **Effort**: S
- **Tier and model**: Standard, planned and executed by Opus 5.6 High (Claude Code) in one session
- **Estimate**: about 2% of a Max 5x week (guess)
- **Risk**: MEDIUM. The Plus allowance is an estimate until one full week is measured.
- **Depends on**: plans 048 and 050
- **Category**: direction
- **Planned at**: commit `72f3568`, 2026-12-23

## What did the author decide?

- Subscriptions cost at most $120 a month, before tax.
- No route goes above High effort. Extra High and Max run only when the author asks.
- Routes use normal limits. Promotions never enter the tables.
- The default is the best value. Astra and Fable run only when the author names them.

## Why these two subscriptions?

Session logs priced at public API rates give the size of each week:

| Subscription | Price a month | One full week is worth | Basis |
|---|---|---|---|
| Claude Max 5x | $100 | about $1,250 | measured |
| ChatGPT Pro 5x | $100 | about $1,110 on GPT-6.3 Astra | measured |
| ChatGPT Plus | $20 | about $220 on GPT-6.3 Astra | one fifth of Pro, not measured |
| Claude Pro | $20 | about $250 | one fifth of Max 5x, not measured |

The three full weeks to 2026-12-20 used $1,114 to $1,315 on the main Claude account. The size of
a full week is rounded from two readings, $1,240 and $1,298. Chat sessions
alone used about $670 in a week, so Claude Pro is too small. Claude Max 5x with ChatGPT Plus costs
$120 and gives about $1,470 a week. The work needs about $1,500 today, and about $1,350 once Extra
High stops. That saving is estimated from benchmark prices.

## What is the Christmas plan?

It runs from 2026-12-23 to 2027-01-13, with Claude Max 5x and the ChatGPT Pro 5x already paid for.

| Dates | Claude Max 5x | ChatGPT Pro 5x |
|---|---|---|
| 23 and 24 December | Plans and hard steps on Opus 5.6 High, standard steps on Opus 5.6 Medium. Usage counts half. | Extra standard steps on Sol Medium, and Astra when the author names it |
| By 07:59 UTC on 25 December | Use the one-time limit reset in Settings > Usage. The weekly reset time stays the same. | No change |
| 25 December to 3 January | Do the largest work here. Usage counts half until midnight UTC at the end of 3 January. | Same as above |
| 4 to 13 January | Normal limits return | Trial of Plus: stop at 20% of each Pro week, which is about one Plus week |

The [cheatsheet](christmas-2026-cheatsheet.md) says which model to use for each kind of work. The
[promotion page](https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion)
gives the dates in Pacific time.

## What is the plan after Christmas?

It starts when ChatGPT Pro ends, around 2027-01-14, with Claude Max 5x and ChatGPT Plus.

| Work | First choice | When Plus is full |
|---|---|---|
| Chat session | Opus 5.6 High (Claude Code) | no change |
| All plans | Opus 5.6 High (Claude Code) | no change |
| Review of a Deep plan | Opus 5.6 High (Claude Code) | no change |
| Deep steps | Opus 5.6 High (Claude Code) | no change |
| Standard steps | gpt-6.2-sol Medium (Codex) | Opus 5.6 Medium (Claude Code) |
| Mechanical steps | gpt-6.1-terra Low (Codex) | Haiku 5.5 (Claude Code) |

One standard step takes about 3.5% of a Plus week, so Plus holds about 28 of them. One Astra plan
takes about 6%. Plus also has a five-hour limit.

## Steps

1. Set the measured allowances in `data/models.json`. Done.
2. Add `maxEffort` and remove Extra High from every route. Deep steps lose their separate
   retry row. Done.
3. Add `onlyWhenAsked` for Astra and Fable, with a planner row the author can ask for. Done.
4. Regenerate the tables and run `npm test`. Done.
5. On the day ChatGPT Plus starts:
   - In `data/models.json`, under `routing.tools.Codex`, set `subscription` to `ChatGPT Plus` and
     `weeklyApiDollars` to `53`. Keep `allowanceScale` at `4.2`.
   - In `subscriptions.json` in the data folder, set `Codex` to `Plus`.
   - Run `node bin/cli.mjs models --offline`, then `npm test`. The models stay the same, and each
     Codex share becomes five times larger.

## When should this be checked again?

- On 2027-01-12, before the renewal. If the trial weeks passed 20% on ChatGPT and 90% on Claude,
  $120 does not hold all the work. Do less work or wait for resets, because the price limit is fixed.
- After the first full week on Plus, measure its allowance as `docs/updating.md` says.
- When a new model comes out, follow "What changes when a new model comes out?" there.
