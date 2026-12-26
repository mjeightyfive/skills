# skills

A coding agent wastes tokens in two ways.

First, it re-reads its context, the whole conversation so far, at every step it takes. A single
request can start dozens of steps, so a long conversation is read dozens of times.

Second, it studies screenshots to decide whether a change worked. A screenshot costs many
tokens, and what comes back is a judgement rather than a pass or fail.

Its tokens are better spent on checks I build into each repository, such as tests, type checks
and linters (tools that scan code for mistakes). Each one runs where the agent works and prints
a short pass or fail. The agent can then check its work after every change, and fix it until the
checks pass.

Rules and skills that steer coding agents toward verified work at the lowest token cost, in
any repository and with any agent: Claude Code, Cursor or Codex. Install once. From then on
every agent that opens the repository reads the same rules, checks its own work with commands
set up for it, records plans you can point the next agent at, and hands every decision back
to you.

```bash
npx github:mjeightyfive/skills init --profile web
```

## Where do the tokens go?

![Where tokens go: builds on the strongest tier and checking by eye cost most per stage, a fresh review costs least](docs/diagrams/tokens.svg)

Across 21 measured stages and runs, two kinds of work cost the most per stage. They are
building on the strongest model tier, and checking screenshots by eye. A long context also costs more with every
call, because each call re-reads all of it, and whole runs that kept one across many subagents
took most of a window. A fresh agent reviewing a finished change cost a fraction of the build it
checked. So the rules move the work into checks that print a short pass or fail. The gate (one
command that runs lint, type checks, tests and the build) and an app driver are set up once and
run locally at no model cost. A passing gate run in a consuming repository printed 17 to 63 KB,
about 6,000 to 21,000 tokens. So the gate runs through a runner that prints one line and keeps
the rest in a log. A fresh agent reviews changes to behaviour or checks and changes
that match a review rule. A plan file carries the work to a new session before the conversation grows long.
The chart is drawn from [docs/diagrams/tokens.json](docs/diagrams/tokens.json), which gives
each bar's rule and the usage-log line behind every figure.

The same log is what estimates learn from. Each stage's estimate is written before it starts
and paired with what it cost, and `calibration advise` scales the next estimate by how far past
ones ran high or low. [Using scope and explore](docs/scope.md) has the details.

## What does the skill set cost, and what does it save?

With the core profile it costs about 6,050 tokens on every request in Claude Code. Nobody has
measured yet whether it saves more than that. A token is about three characters of text that a
model reads. Claude Code reports how many tokens each part of a session's context takes, and on
2026-12-07 it showed this ratio for the instruction files: `CLAUDE.md`, `AGENTS.md` and the
memory index that load into every request.

That fixed cost has three parts. The first is the whole `AGENTS.md` a new project receives,
about 5,330 tokens. The second is the list of which skill owns what, about 310 tokens. The
third is the skill list: the name and description of each installed skill, including the
user-level ones, about 410 tokens. A skill that sets `disable-model-invocation: true` adds
nothing, because Claude Code leaves it out of that list. Six of the eight skills this
repository owns set it.

`node scripts/session-cost.mjs` measures each profile, and a test fails when a profile goes
over its budget. Skills from other sources are not in this repository, so their description
sizes come from `data/skill-descriptions.json`. Run `skills-setup descriptions` to refresh it
after adding a skill. The web profile costs about 6,730 tokens and the motion profile about
6,890. Both would cost more, but `userInvoked` in `skills.json` marks the rarely needed skills
from other sources. They still install and run when someone types their name, and Claude Code
leaves their descriptions out, which saves about 425 tokens per request in web and 2,120 in
motion. [How the set is put together](docs/manifest.md) explains how.

Earlier figures in this section and in plan 001 used four characters per token and counted
only the marked policy sections and this repository's own descriptions. They are about a
third lower than the current measure, so compare figures only within one measure.

The first estimate of the savings is a guess, written down in
[plan 003](plans/003-measure-skill-set-savings.md). Fresh sessions, short pass-or-fail checks,
a fresh review, plain wording and checking the window before a job may save about 6,800 tokens per task. After the cost of the
reviews and estimates, the likely net saving is about 1,600 tokens per task. The range runs from
a loss of 6,700 to a saving of 13,800 tokens, and a session with only one task likely costs
more than it saves.

## How much do plans 006 to 020 save per task?

They took about 1,670 tokens off every request in the core profile. Rules added since then have
put about 380 of them back, so the figures below compare the two versions right before and
right after those plans. A typical task then read about 47,000 fewer tokens. Most of those
tokens are cache reads, which cost little, so the saving is under 1% of what a typical request
reads. Three techniques give these figures, and each works for any change to the rules.

**Run the same measure on both versions.** `git archive <commit> | tar -x -C <folder>` copies
the files of an older commit into a folder, and leaves the working copy alone. That commit's
own `scripts/session-cost.mjs` then measures the fixed cost per request before the change:

| Profile | Before plan 006 | After plan 020 | Saved per request |
|---|---|---|---|
| core | 7,360 | 5,690 | 1,670 |
| web | 8,470 | 6,370 | 2,100 |
| motion | 10,360 | 6,530 | 3,830 |

A skill's own text is counted the same way, at three characters per token. It loads when the
skill runs, and every later request in the session reads it again. After those plans, a loaded
`/scope` cost about 1,900 tokens less per request, `/drive` about 470 and `/improve` about 240.
`/improve` saved about 2,500 more when it would have read a reference file that described two
switched-off steps. That file is now deleted.

**Count the requests in a task.** Claude Code keeps each session as a JSONL file, one JSON
record per line, under `~/.claude/projects/`. Each model request is one assistant message with
its own id and a `usage` record. A sample of 55 recent sessions made 8 requests at the 25th
percentile, 28 at the median, 85 at the 75th and 215 at the 90th. The saving per task is the
saving per request times the number of requests:

| Session | Requests | Tokens read saved, core | At the cache-read price |
|---|---|---|---|
| Small | 8 | about 13,000 | about 1,300 |
| Median | 28 | about 47,000 | about 4,700 |
| Large | 85 | about 140,000 | about 14,000 |
| Long | 215 | about 360,000 | about 36,000 |

**Weigh the saving by the cache.** The same `usage` records split each request's input into
cache reads, cache writes and new input. In the sample, 98% of input tokens were cache reads.
On the API a cache read costs a tenth of a normal input token. Plan limits probably count cache
reads for less as well, but the exact weighting is not published. The average request read
about 211,000 tokens, so the saving is under 1% of it, and the whole fixed cost of the rules
is about 3%. Short sessions with a small context save a few percent.

The larger savings come from what the rules ask an agent to do, and this measure cannot see
them. A passing check prints one line instead of thousands of tokens. A text-only change gets a
cheap review. A long session moves to a fresh one through the plan file. The usage log below is
how those savings get measured.

## How do we track the savings?

The usage log tracks them. Each task's result row records the policy version and profile it
ran with, the task's size and kind, how many rounds of fixes it needed, and whether it passed.
`calibration savings` groups those rows and prints the median share of the usage window that a
finished task used, so a policy change shows up as a change in that share.

These everyday rows show a trend but prove nothing, because the tasks differ from one week to
the next. A claim needs a study: 20 tasks, each run twice from the same files, once with the
skill set and once with a minimal `AGENTS.md`. The decision is made once, after all 40 runs,
from the median difference and its range.

## How to work

Plan mode asks the questions, `AGENTS.md` holds the rules, skills hold the procedures, and
`plans/` holds the record. The size of the request picks the path:

![Six sizes of request, each with its path, all ending at the gate and a report](docs/diagrams/workflow.svg)

| You ask for | The agent | You get |
|---|---|---|
| A tiny change | does it and runs the gate | the diff and a report |
| A small fix | asks in plan mode only if unclear, does it, runs the gate | the diff and a report |
| A new idea or feature | offers to refine it into `plans/NNN-slug.md`, then builds from the plan | a plan on record, the diff, a report |
| Work across sessions | `/scope`: stages with estimates, a fresh verifier per stage, a handoff before the window runs out | progress in the plan file |
| A check before a task or an unattended run | `/preflight`: checks tools, connections, permissions and usage from the context that will do the work | one pass or fail line per check, with the fix for each failure |
| A choice between approaches | `/explore`: builds each in a local clone and measures it | measured options to pick from |
| An audit or a backlog | `/improve`: audits and writes plan files | findings and plans |

Every run ends the same way: **Needs you** first, each decision as one question with its
options, recommended first, a pro and a con for each; then **Changed**, **Found** and **Not
verified**, and the git commands for you to run. Agents never commit, push or switch branches.
Proposals normally name the work tier. The Proposing work policy says when to give estimates
and name the model and effort for each tool.

## Set up once

![The gate loop: change, gate, app driver, fresh verifier, report; a failure goes back to the change, and after three failed rounds of fixes it comes back to you](docs/diagrams/gate-loop.svg)

1. **Install a profile**, then commit `skills-lock.json`, `.agents/skills/`, `.claude/skills/`
   and `AGENTS.md`.
2. **Decide the verification toolset.** The first agent proposes the gate (one command for
   lint, types, tests and build) and an app driver, and what to leave to CI, as options for
   you to pick from. `/drive` builds the driver. Every change then runs them locally.
3. **Correct once, never twice.** When you correct an agent for the same thing a second time,
   it turns the correction into a check in the same session. `/correct` sweeps the whole
   repository now and then.
4. **Keep checks honest.** A check still failing after three rounds of fixes comes back to you
   as a question. A flaky test is fixed at its cause or deleted with the reason, a change never
   loosens the check that judges it, and the test fits the change: a journey for a user flow, a
   property test for an invariant, a differential test against the old code for a rewrite.
   Judgment calls a reviewer can apply live in `REVIEW.md`, each triggered by the diff.
5. **Write plainly.** Every agent writes so a reader can glance at a heading and the sentence
   under it and know what the section is about: the problem first, headings as the reader's
   questions, and every new term explained. `plain-english` holds the rules and a skim check.

![Where a rule should live: architecture first, prose last](docs/diagrams/layers.svg)

## Where things live

| Path | Holds |
|---|---|
| `AGENTS.md`, with `CLAUDE.md` linked to it | the rules, read on every turn. Marked sections sync on `update`; the rest is yours |
| `plans/` | numbered plans and their index: the record of what was decided and why |
| `.agents/skills/`, linked into `.claude/skills/` | the installed skills. Never edit one in place: `update` replaces them |
| `.agents/overwrites/` | the project's own changes to installed skills, one `OVERWRITES.md` per skill. `update` applies them, and `bundle` applies them to a ZIP for the chat app. See [Updating](docs/updating.md) |
| the data folder: `$SKILLS_DATA_DIR`, or `~/.ai` | the usage log, the plan each tool runs on and the list of consumer repositories |
| `~/Dev/scratch/<project>/<task>/` | working files such as patches and screenshots. The agent deletes its own task folder when the work is checked. A guard refuses every other delete, except project files git can bring back: see `skills/preflight/scripts/guard-deletes.mjs` |

## Commands

| | |
|---|---|
| `init [--profile <name>]` | Install a profile here, seed policy files, write routing and policy blocks. Bare `init` installs `core` and lists the available profiles |
| `update [--profile <name>]` | Pull newer upstream content, match the profile's skills from manifest sources, and regenerate routing and policy blocks. Without `--profile`, keep the one `AGENTS.md` records |
| `update --all` | Run `update` in every project listed in `skills-consumers` in the data folder, one `path:profile` per line. A failed project does not stop the rest; each gets a pass or fail line, and the exit code is non-zero if any failed. See [Updating](docs/updating.md) |
| `list --profile <name>` | Show what a profile resolves to, and what is excluded and why |
| `audit` | Report upstream skills the manifest has never ruled on |
| `descriptions` | Save the description size of each skill from another source to `data/skill-descriptions.json`, for the session cost measure (source checkout only) |
| `global` | Install the user-level skills once |
| `bundle <skill> [--out <dir>]` | Write `<skill>.zip` with this project's overwrites applied, for upload in the chat app under **Settings > Capabilities**. The default folder is the system temp folder |
| `models` | Fetch CursorBench and rewrite model names in this repo (source checkout only) |
| `calibration` | Check the usage log, and report estimates no result covers |
| `calibration add estimate\|result --json '<row>'` | Validate one row, fill in its kind, date and id, and append it to the log |
| `calibration advise --tool <t> --model <m> --plan <p>` | Print how far to scale usage and run-time estimates, from measured samples |
| `calibration savings` | Report the median share of the usage window per finished task, grouped by policy version and profile, and the result of a paired study |

`--agents` overrides the target list, which defaults to Claude Code, Cursor, Codex and the
universal directory.

## Profiles

| | |
|---|---|
| `core` | Any repository, any stack |
| `web` | React, Next.js, Tailwind |
| `motion` | Web projects with animation and motion work |
| `cli` | Command-line tools and services with no UI surface |
| `mobile` | React Native and Expo |
| `swift` | Native Swift |

Stack-specific profiles build on `core`. The `motion` profile adds animation skills to `web`.

## More

- [How the set is put together](docs/manifest.md): own skills, upstream skills, policy, and how the manifest settles conflicts.
- [Policy and model tiers](docs/agents.md): what `AGENTS.md` carries and what enforces it in each tool.
- [Using improve](docs/improve.md): the audit and plan loop, step by step.
- [Using scope and explore](docs/scope.md): budgets, estimates, the usage log, and measuring a choice.
- [Writing](docs/writing.md): the writing style, the styles it rejected, and where its rules live.
- [Updating](docs/updating.md): keeping the set and every consuming repository current.
- [Models](docs/models.md): where the model names come from.
