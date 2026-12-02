# skills

Rules and skills that steer coding agents toward verified work at the lowest token cost, in
any repository and with any agent: Claude Code, Cursor or Codex. Install once. From then on
every agent that opens the repository reads the same rules, checks its own work with commands
set up for it, records plans you can point the next agent at, and hands every decision back
to you.

```bash
npx github:mjeightyfive/skills init --profile web
```

## Where tokens go

![Where tokens go: long contexts and checking by eye cost most, a fresh review costs least](docs/diagrams/tokens.svg)

A long context is re-read on every call, so it is the largest single cost. Checking visual
work by eye, round after round, comes next. A fresh agent reviewing a finished change is the
cheapest step there is. So the rules put the spend into verification, but as commands that
check and report in a line: a gate and an app driver set up once and run locally at no model
cost, a fresh agent to review, and a handoff through a plan file before a context grows long.

## How to work

Plan mode asks the questions, `AGENTS.md` holds the rules, skills hold the procedures, and
`plans/` holds the record. The size of the request picks the path:

![Six sizes of request, each with its path, all ending at the gate and a report](docs/diagrams/workflow.svg)

| You ask for | The agent | You get |
|---|---|---|
| A tiny change | does it and runs the gate | the diff and a report |
| A small fix | asks in plan mode only if unclear, does it, runs the gate | the diff and a report |
| A new idea or feature | offers to refine it into `plans/NNN-slug.md`, then builds from the plan | a plan on record, the diff, a report |
| Work across sessions | `/orchestrate`: stages with estimates, a fresh verifier per stage, a handoff before the window runs out | progress in the plan file |
| A choice between approaches | `/orchestrate explore`: builds each in a local clone and measures it | measured options to pick from |
| An audit or a backlog | `/improve`: audits and writes plan files | findings and plans |

Every run ends the same way: **Needs you** first, each decision as one question with its
options, recommended first, a pro and a con for each; then **Changed**, **Found** and **Not
verified**, and the git commands for you to run. Agents never commit, push or switch branches.
Every proposed step names its model and effort in each tool, the share of the usage window it
will take, how many windows the set needs, and a rough run time.

## Set up once

![The gate loop: change, gate, app driver, fresh verifier, report; any failure goes back to the change](docs/diagrams/gate-loop.svg)

1. **Install a profile**, then commit `skills-lock.json`, `.agents/skills/`, `.claude/skills/`
   and `AGENTS.md`.
2. **Decide the verification toolset.** The first agent proposes the gate (one command for
   lint, types, tests and build) and an app driver, and what to leave to CI, as options for
   you to pick from. `/create-verification-skill` builds the driver. Every change then loops
   on them locally until they pass.
3. **Correct once, never twice.** When you correct an agent for the same thing a second time,
   it turns the correction into a check in the same session. `/correct` sweeps the whole
   repository now and then.

![Where a rule should live: architecture first, prose last](docs/diagrams/layers.svg)

## Where things live

| Path | Holds |
|---|---|
| `AGENTS.md`, with `CLAUDE.md` linked to it | the rules, read on every turn. Marked sections sync on `update`; the rest is yours |
| `plans/` | numbered plans and their index: the record of what was decided and why |
| `.agents/skills/`, linked into `.claude/skills/` | the installed skills. Never edit one in place |
| the data folder: `$SKILLS_DATA_DIR`, or `~/.ai` | the usage log estimates learn from, screenshots and explore clones, shared by every repository |

## Commands

| | |
|---|---|
| `init --profile <name>` | Install a profile here, seed policy files, write routing and policy blocks |
| `update --profile <name>` | Pull newer upstream content, regenerate routing and policy blocks |
| `list --profile <name>` | Show what a profile resolves to, and what is excluded and why |
| `audit` | Report upstream skills the manifest has never ruled on |
| `global` | Install the user-level skills once |
| `models` | Fetch CursorBench and rewrite model names in this repo (source checkout only) |
| `calibration` | Check the usage log, and report estimates no result covers |
| `calibration add estimate\|result --json '<row>'` | Validate one row, fill in its kind, date and id, and append it to the log |
| `calibration advise --tool <t> --model <m> --plan <p>` | Print how far to scale usage and run-time estimates, from measured samples |

`--agents` overrides the target list, which defaults to Claude Code, Cursor, Codex and the
universal directory.

## Profiles

| | |
|---|---|
| `core` | Any repository, any stack |
| `web` | React, Next.js, Tailwind |
| `cli` | Command-line tools and services with no UI surface |
| `mobile` | React Native and Expo |
| `swift` | Native Swift |

Profiles extend `core`, so a stack-specific profile is only the delta.

## More

- [How the set is put together](docs/manifest.md): own skills, upstream skills, policy, and how the manifest settles conflicts.
- [Policy and model tiers](docs/agents.md): what `AGENTS.md` carries and what enforces it in each tool.
- [Using improve](docs/improve.md): the audit and plan loop, step by step.
- [Using orchestrate](docs/orchestrate.md): budgets, estimates and the usage log.
- [Updating](docs/updating.md): keeping the set and every consuming repository current.
- [Models](docs/models.md): where the model names come from.
