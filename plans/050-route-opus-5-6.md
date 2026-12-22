# Plan 050: Route Opus 5.6, and Opus 5.5 only when it is clearly cheaper

> This plan is done. It records why the model tables changed on 2026-12-22. Plan 048 still holds
> the reasons for ranking by quality per share of the week.

## Status

- **Priority**: P1
- **Effort**: S
- **Tier and model**: Standard, planned and executed by Opus 5.6 (Claude Code) in one session
- **Estimate**: none written before the work
- **Risk**: MEDIUM. Opus 5.6 has no instruction-following score yet, and the two cost sources
  disagree about it.
- **Depends on**: plan 048
- **Category**: direction
- **Planned at**: commit `af7aaff`, 2026-12-22

## Why did the tables change?

LiveBench release `20261216` and CursorBench now score Opus 5.6. It beats Opus 5.5 by about 8
points on coding steps at High. The refresh command also stopped working, because LiveBench
removed "Hard Fixes", one of the coding scores the tables read.

## What did the author decide?

The author decided on 2026-12-22 that Opus 5.5 competes with Opus 5.6 only when it is cheap enough
to be worth it. The rule in `data/models.json` is `olderVersionSaving: 0.25`:

- It compares an older version with the newest version of the same family at the same effort.
- The older one stays in the ranking only if it costs at least 25% less on both LiveBench and
  CursorBench.
- The usual 90% quality minimum applies after that.

The 25% was chosen while building this, not by the author. Both sources must agree because they
disagree today. At High, Opus 5.5 costs 37% less on LiveBench and 19% more on CursorBench.

## What else changed?

- "Product, Data & Infrastructure" replaces "Hard Fixes" in the coding score. It is LiveBench's
  largest coding part. Leaving the part out gave the same routes.
- GPT-6.3 Astra uses its own LiveBench row, so its borrowed scores are gone. Its coding steps cost
  more than estimated. GPT-6.2 Sol now takes Standard steps, and GPT-6.1 Terra takes Mechanical ones.
- GPT-6.2 Astra left the pool, because the new release has no row for it.

## What needs checking later?

- Enter the BenchLM scores for Opus 5.6 and Sonnet 5.6 when they appear. Until then the tables
  mark Opus 5.6 "without instruction following".
- Wokey prints $988 for a week of ChatGPT Pro $100 on 2026-12-21. The tables still use $265. The
  number scales every Codex model alike, so it changes the printed quotas and no choice. If it is
  adopted, check whether `allowanceScale: 3` then counts the same allowance twice.
