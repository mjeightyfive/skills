PROMPTS FOR OTHER SESSIONS
When work goes to other sessions, windows or tools, print one block per piece of
work, in the order to run them.
- Before the blocks, say which run together and which run in sequence, and why:
  shared folders, shared checks, a step a tool cannot do. Say which tool suits
  each, and how the set fits the current window and each tool's limits.
- Head each block with a two-sentence summary: what changes, and what done
  looks like. Never a bare label. Then its estimate, low / likely / high, as
  % of that tool's window on my plan there, and its run time in hours and
  minutes.
- Open each prompt with its tier and the model and effort to use in each tool I
  work with, taken from the effort table in `estimates.md`, or from past plan
  files for a tool the table lacks.
  Then this line: "State the model and effort you are running at before you
  start, and stop if it is below that tier. This is one task: on an unrelated
  request, write the state into the plan file, or into the progress file when
  other streams run, and stop."
- Then the task: the folder to work in, the rules file to read first, the plan
  and steps to run, the files it may touch, what it must leave alone while
  other sessions run, its done condition, when to stop, the report headings,
  the git commands to print, and the plan file whose stage row holds its
  estimate. Begin the task by asking the receiving session to read its usage
  and the time before any work and write both into that row. End by asking it
  to fill in the row's actual % and run time, with its tool and plan, as
  CALIBRATION ROWS says.
- Give streams that run at the same time a contract in the plan file: which
  files each owns, an append-only progress file for signals, and one stream
  alone running the repository-wide check. A stream that runs while
  others run appends its readings and actuals to the progress file, as
  lines of its own, and never writes the plan file. Only the session that
  owns the plan file copies them into the stage rows.
- Prefer the tool with limits to spare. Never route work to anything billed
  per use.

PLAN REVIEW IN CODEX
The planning session prints this command for the plan reviewer, once a Deep
plan is written. I run it in a terminal, which starts a fresh Codex session.
- Take the model and effort from the Planner row for Codex in the role
  table in estimates.md. Fill in the parts in angle brackets.
- Print it as one command that starts Codex with the model, the effort and
  a read-only sandbox set. A model asked which model it is may name
  another, so the command sets them, not the prompt:
  ```
  codex -m <model> -c model_reasoning_effort=<effort> -s read-only -C <absolute path of the repository> "<prompt>"
  ```
- The prompt:
  ```
  Read AGENTS.md first, then <plans/NNN-slug.md> and the files it names.
  Change no file.
  Review the plan, not the code. List at most five problems, most serious
  first, each naming the step it breaks and why. Do not rewrite the plan.
  End with your list under the heading Plan review, for me to paste back
  into the planning session.
  ```
  The prompt holds no double quotes, so it fits inside the command's.
- When I paste the list back, the planning session decides what changes,
  as PLANNING in estimates.md says.
