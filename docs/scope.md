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

Estimates come from the usage log, `usage-calibration.jsonl` in the data folder
(`$SKILLS_DATA_DIR`, or `~/.ai` when that is unset). Each stage gives two rows, joined by an
id: an estimate appended before the stage starts (the share of the window and the run time,
low / likely / high, with the tool, model, effort and plan), and a result appended at its
boundary (the window readings and the minutes it took). Agents append both through
`calibration add`, which refuses a bad row, so the keys cannot drift. The command computes the
actual from the readings; agents never write it. `calibration advise` compares past estimates
with actuals for the same tool, model and plan, and prints the ratio to scale the next
estimate by, once three samples exist. `calibration --help` documents every command and every
key of a row, with a runnable example. The file lives in the data folder, not in a
repository, so every project and every tool reads the same history, and prompts printed for
other sessions carry the estimate row's id.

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
