# Christmas cheatsheet: which model and effort?

Use this from 23 December 2026 to 13 January 2027. Until midnight UTC at the end of 3 January,
Claude usage counts half, so Claude is the best value for almost everything. Scores are from
22 December 2026.

## What do I use?

| Work | Until 3 January | 4 to 13 January |
|---|---|---|
| Chat | Opus 5.6 High | Opus 5.6 High |
| Plan | Opus 5.6 High | Opus 5.6 High |
| Hard step | Opus 5.6 High | Opus 5.6 High |
| Standard step | **Opus 5.6 Medium** | Sol Medium in Codex |
| Simple step | Haiku 5.5 | Terra Low in Codex |

The repository's tables ignore promotions and send Standard steps to Codex. To follow the middle
column, start the task with: "Until 3 January, run Standard steps on Opus 5.6 Medium and simple
steps on Haiku 5.5."

Why Opus for Standard steps: it scores 75.6 against 68.7 for Sol. At half usage, a step takes about
0.8% of a Claude week, and Sol takes about 0.7% of a ChatGPT Pro week.

## What do I do when a limit is close?

| What you see | What to do |
|---|---|
| Claude week above 80% before 3 January | Move Standard and simple steps to Codex. Keep Claude for plans and hard steps. |
| Claude five-hour limit is full | Give Codex the Standard steps that already have a plan. |
| ChatGPT week above 20% after 3 January | Stop using Codex until its reset. One Plus week is about this size. |
| Both are close to full | Wait for the reset. Do not raise the effort. |

## When do I name an expensive model?

Name one for a costly mistake, for two failed tries at High, or for a second opinion on an
important plan. The shares are for one coding step at normal usage. Claude's count half until
3 January.

- **For a plan, a second opinion or a cause you cannot find:** name Astra. Opus then builds.
- **For building a hard step:** name Opus Max. Astra cannot build hard steps, because Claude Code's
  rules against risky commands do not apply in Codex.

| Say | Score on CursorBench | Share of a week |
|---|---|---|
| Opus 5.6 High (the default) | 61.0 | 1.9% of Claude Max |
| "Use Astra High" | 62.1 | 1.6% of ChatGPT Pro |
| "Use Astra Extra High" | 64.4 | 2.5% of ChatGPT Pro |
| "Use Astra Max" | 67.7 | 4.4% of ChatGPT Pro |
| "Use Opus Max" | 63.9 | 9.2% of Claude Max |
| "Use Fable High" | 56.5 | 2.5% of Claude Max |

- Christmas is the cheap time for Astra: you have ChatGPT Pro until about 14 January. On Plus, each
  share is about five times larger.
- Avoid Opus Extra High. It scores 60.9 and costs 42% more than High.
- Fable High costs more than Opus High and scores lower here. Name it only for work where you have
  seen it do better.

## Which dates matter?

- **Before 07:59 UTC on 25 December:** use the one-time Claude reset in Settings > Usage. Use it as
  late as you can, because it clears what you have used so far.
- **26 December, 22:53 UTC:** the ChatGPT week resets.
- **28 December, 09:00 UTC:** the Claude week resets.
- **End of 3 January, midnight UTC:** Claude usage counts in full again.
- **12 January:** check both weeks, then follow step 5 of
  [plan 051](051-cap-effort-and-fit-two-subscriptions.md).
