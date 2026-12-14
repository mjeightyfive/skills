# Runbook: small, mid-sized and large tasks

This page shows how to run a task with this skill set, from the first message to the commit, at
three sizes. It follows the routing in `skills/scope/references/estimates.md`: GPT-6.3 Astra drafts plans
in Codex, Claude Code relays the questions, and the executors carry out the
steps. The role table in that file is the source for every model named here.

## What do I type first?

Start every task of more than a few steps with a short brief, so the agent only asks about what
the brief leaves open. Leave out a line that does not apply.

```text
Goal: <one sentence: what is true when this is done>
Done when: <the check that proves it: a test, a command, a page>
Fixed: <what will not change: subscriptions, versions, budget, currency>
Where: <the repositories and paths to read and write, and where the output goes>
Not: <what is out of scope>
Output: <decision only | commands | a plan file | a note | the diff>
```

Two rules keep the brief cheap:

- Put one task in one brief. Asks that share files and a decision belong together, as a numbered
  list. Asks for another repository, or for a different model, go in their own session.
- Give a path instead of a description. An agent that has to search for "the note" may find the
  wrong one.

The agent's first reply restates the goal and the done check, lists what it assumes, and asks
every question whose answer changes the work, at most four, in one round. Each question has a
recommended default, so "yes to all" is a full answer. It looks for files in the paths you named
first, then in the project repository, then in its parent folder, one level up at a time. It leaves the home folder itself,
Desktop and Documents alone unless the task needs them.

## How do I run a small task?

A small task touches one file or one behaviour. It needs no plan file: give the brief straight
to an executor and let it run the gate.

1. Pick the executor:
   - **gpt-6.1-terra** at low effort, in Codex: one file, with exact requirements.
   - **Haiku 5.5**, in Claude Code: a rename, a file move or a config edit.
   - **Opus 5.5** at medium effort, in Claude Code: once the Pro week has run out.
2. Use the session you are in only when the task belongs to its work. Otherwise start a new one.
3. Paste the brief:

   ```text
   Goal: invoice dates show as "9 Dec 2026", not "12/09/2026".
   Done when: the invoice tests and the gate pass.
   Where: src/invoices/ only.
   Output: the diff and the gate result.
   ```

4. The agent makes the edit, runs the gate through the runner, and prints the commit commands.
   Read the diff, then run the commands.

## How do I run a mid-sized task?

A mid-sized task is a feature or a fix across a few files. Astra writes a plan file,
and an executor builds it from that file in a fresh session.

1. Start Claude Code on Opus 5.5 Medium. It launches Astra High in Codex for the draft.
2. Paste the brief, for example "Goal: the orders page can export the current filter as CSV".
   The agent asks its questions in one round. Answer them all in one numbered message.
3. Claude resumes the same Codex thread to write `plans/NNN-slug.md`, with the tier, the estimate and the done criteria. Read
   its Status and its Done criteria; the rest is written for the executor.
4. Build it in a fresh session: in Codex on gpt-6.3-astra at medium effort, or in Claude Code on
   Opus 5.5 at medium effort when the Pro week has run out.

   ```text
   Build plans/NNN-slug.md.
   ```

5. The executor runs the gate, a fresh agent reviews the diff, and the report ends with Needs you
   and the commit commands.
6. When the change is to this skill set, update the consumer projects once it is merged, as
   `docs/updating.md` says.

## How do I run a large task?

A large task spans several sessions or usage windows, or is hard to undo.

1. Give the brief to Claude Code on Opus 5.5 Medium. Claude starts Astra in Codex
   read-only, at High for Standard plans or Extra High for Deep plans.
2. Answer up to four questions in one round. Claude resumes the same thread with your
   answers. Astra writes the plan and index under `plans/`.
3. For a Deep plan, a fresh Opus 5.5 High helper reviews it once. Claude sends up to five
   findings back to Astra, which decides what to change. Claude checks the final plan.
4. For several plans, ask for `/scope` to estimate which stages fit this window.

5. Run one stage per session. Opus 5.5 at high effort takes the hard steps of Deep work,
   gpt-6.3-astra at medium effort long steps and those with several parts, and gpt-6.1-terra the small, exact
   ones. A short, hard step that failed twice goes to gpt-6.3-astra at high effort.

   ```text
   Continue plans/NNN-slug.md from the first step its status row does not list as verified.
   ```

6. Each stage runs the gate, then updates the plan's status row. Open the plan file to see where
   the work stands; that costs no tokens.
7. The last stage also runs the fresh review that `AGENTS.md` asks for, and prints the commit
   commands.

## How do I move work to a fresh session?

Ask the agent to write where the work stands into the plan file, then start a new session with
one line that names the file. Do it when the topic changes, when the context passes about 150
thousand tokens, or when the next step needs another model.

```text
Write where this stands into plans/NNN-slug.md: what is verified, what is next, and the open decisions.
```

Then, in the new session:

```text
Continue plans/NNN-slug.md from the first step its status row does not list as verified.
```

## How do I share output without pasting it?

The agent logs its own work through the runner by default, so most output never needs a paste. It
asks for a paste, or a file path, only for output it cannot produce or read itself, such as a
command only you may run. Point the agent at the output instead of pasting it, because a paste is
read again on every later turn.

- **A command the agent can run itself**: ask it to run the command. The runner keeps the full
  output in a log and prints one line.
- **A command you ran in the Claude desktop app's Terminal panel**: say "read my terminal". The
  agent reads the last lines itself.
- **A long file or log you already have**: give its path. The agent searches it rather than
  reading it whole.

## How do I see progress without asking?

Look at the task list under the agent's latest message, or open the plan file's status row.
Neither costs tokens, while a message asking for the status is read with the whole conversation.

At the end of each stage, the agent reports one stage line and updates the plan's status row:

```text
Stage 3 of 7 done: runner tests pass. Window 42% used. Left: 4 stages, about 1 h 10 min (likely estimates × 0.30, measured). Next: policy text.
```

A long command runs in the background through the runner with `--timeout`. To see where it
stands, run the runner's status query, which also costs no conversation tokens:

```bash
node .agents/skills/drive/scripts/run-log.mjs status
```

It prints `RUNNING` with the time since the last output, `STALLED` when there has been no
output for five minutes or the run's process is gone, or the run's `PASS`, `FAIL` or `TIMEOUT`
line. The agent checks the same query, and reports a stall or a timeout as soon as it finds one.
