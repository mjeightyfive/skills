# Using scope and explore

`scope` is in every profile. It runs a task too large for one sitting inside the usage
limits: it reads the window and the cap, sizes the work against a held-back reserve, splits it
into stages that each end at a checkpoint, routes chunks to the smallest model tier that can do
them, has a fresh agent verify each finished change, and writes a plan file and a handoff when
a stage will not fit before the reset. When work goes to other sessions or tools, it prints one
prompt per piece, each carrying its tier and the model and effort to use in every tool.

Invoke it by name — `/scope` followed by the task — or ask explicitly for a staged, budgeted
run. It never fires on its own (`disable-model-invocation: true`), and it skips the machinery
for questions and small jobs.

`explore`, also in every profile, settles a choice between approaches. `/explore <question>`
builds each approach in its own throwaway local clone inside a budget you name, measures it with
a success test, logs every result to `plans/experiments.md`, and applies the one you pick. It
holds the same handoff reserve and reports in the same format as every other run.

Estimates come from the stage table in each plan file in the project's `plans/` folder. Each
stage row holds the model, effort, tool and plan that run it, such as `Opus 5.5 High (Claude
Code, Max 5x)`, and its estimate, low / likely / high, written before the stage starts. At the
stage boundary the agent fills in the actual share of the window as one number, and the run
time it took. Prompts printed for other sessions ask the receiving session to write its usage
reading and the time into that row before it starts, so the actual can be computed. Before it
estimates, the agent runs `node <scope skill folder>/scripts/calibration.mjs advise --tool <tool>
--model <model> --plan <plan> --plans plans` from the project root. It compares past estimates with actuals for
the same tool, model and plan, and prints the ratio to scale the next estimate by, once three
samples exist. It also reads the older usage log in the data folder (`$SKILLS_DATA_DIR`, or
`~/.ai` when that is unset) where one exists. Tool and model names are compared through one
spelling each, so `claude-opus-5-5` counts as `Opus 5.5`, and `Claude Code desktop` as `Claude
Code`. `calibration --help` documents every command, with a runnable example.

Every percentage carries the plan it was measured on, because 10% of a Pro window is about 2%
of a Max 5x one. Estimates come in one column, on your plan: the skill reads it from
`subscriptions.json` in the data folder, which maps each tool to its plan
(`{"Claude Code": "Max 5x", "Cursor": "Pro+"}`). The first time a tool has no entry it asks,
offering Max 5x as the default, and saves the answer. Change that file when you change plan.
When the tool reports a different plan, the skill says so in one line and keeps the file's.
Rows from another Claude plan convert by its published multiple of Pro until three rows exist
on the new one; other tools publish no multiples, so their other plans give relative sizes
only.

The window is watched in every session, not only a scoped one. Before a job, the agent
checks its high estimate against what is left of the window minus a reserve for a handoff, and
says up front when it will not fit. When the reserve is reached it finishes the change in hand,
stops, and asks whether to write a handoff for a fresh session.

`preflight`, also in the core profile, checks the setup before a task starts. `/preflight`
reads a short list of what the task needs: tools and their versions, other machines, web
addresses, mounted drives, secrets, disk space, git refs, the gate and usage. It checks each one
from the context that will do the work, because macOS grants network and drive access per app.
It prints one pass or fail line per check, with the fix for each failure. `/scope` runs it before
every unattended run.

The rules for this, for proposing work, and the effort table that maps each tier to a model and
effort in every tool are in `skills/scope/references/estimates.md`. `AGENTS.md` keeps three short
lines that send the agent there before its first estimate, so a request that needs no estimate
does not pay for the rules. `skills-setup models` rewrites the effort table and the one-line
form in that file.

It is a skill rather than policy because it is a procedure for one kind of request, not a rule
that must hold on every turn. Loaded on every turn it would cost context in every session that
never runs a staged task; loaded on request it costs nothing until it is used.

Run it on the strongest tier at high effort — the Deep row of the effort table in
[agents.md](agents.md#model-and-effort), in whichever tool you are in. The
scoping session decides, routes and integrates; the prompts it prints carry their own
tiers.
