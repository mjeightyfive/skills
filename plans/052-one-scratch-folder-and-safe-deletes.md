# One scratch folder, and no deletes outside it

**Status:** approved by the author on 26 December 2026. The last section says what is in force.

Agents leave temporary files in at least five places on the disk, and an unattended run stops
when nobody can click a popup. This policy gives every agent one folder for temporary files, which
it cleans up by itself. A delete anywhere else is refused, without a popup. The one exception is a
project file that git can bring back.

## The policy

### 1. Where do temporary files go?

In one folder per task: `~/Dev/scratch/<project>/<task>/`, for example
`~/Dev/scratch/web-shop/price-review/`. The agent makes the folder before its first temporary file.

Everything temporary goes there: copies of a project, briefs, logs, status files, screenshots and
test scripts. Results that should last go into the project. Tool data that should last, such as
the usage meter, stays in `~/.ai/`.

Why this place:

| Place | For | Against |
|---|---|---|
| **`~/Dev/scratch` (chosen)** | one visible folder; macOS never empties it during a run; nothing lasting lives beside it | nothing clears it when an agent forgets |
| `~/.ai/scratch` | next to the agents' other data | hidden in Finder, and lasting data sits beside it |
| a folder inside each project | an agent may already write there | lint, tests and builds scan the copies, and each project has its own |
| the system's temporary folder, used now | macOS clears it at some point | it can empty during a long run, and it holds thousands of other programs' files |

Claude Code's own temporary files go there too, in `~/Dev/scratch/claude/`. The author may delete the
whole `~/Dev/scratch` folder whenever no task is running. The next task makes it again, and a chat
that is only open, not working, carries on without it.

Programs also make temporary files of their own, such as a test runner or a build. Those stay
where the program puts them, and the program or macOS clears them.

### 2. What does an agent delete by itself?

Its own task folder, and nothing else in scratch. It never asks first.

It deletes the folder when the work is finished and checked. A file that the report asks the
author to look at stays until the author has answered. When a run stops halfway, its folder stays,
and the next run on that task clears it.

### 3. What is an agent never allowed to delete?

Everything outside its task folder: other projects, photos, music, drives, `~/Library`, the
system's temporary folders and other tasks' folders.

Such a delete is refused at once, without a popup. The agent does not try another way, also because
Auto mode goes back to popups after three refusals in a row. It goes on with the rest of the work,
and its report lists the path, the reason and the command to run.

One exception: a file of the project the agent works in, when the agreed change needs it gone and
git can bring it back. Git can do that when the file is committed and has no newer edits.

### 4. When does an agent work alone?

Always. The author may leave the keyboard at any moment, so every task may turn into an unattended
run, with or without the word. The agent sorts each obstacle in one of three ways:

| Answer | When | Example |
|---|---|---|
| **Handle it** | it can be undone, and it stays in the project or the scratch folder | a name the plan leaves open, a failed test |
| **Leave it** | one step needs the author, and other work does not wait on it | a push, a sign-in, a refused delete, how a page looks |
| **Stop** | all that is left waits on the author, or going on could lose data or money, or waste most of the work | the goal itself is unclear |

The page `skills/preflight/references/handle-leave-stop.md` gives the full list. Questions come once,
before the work starts, and never halfway.

For work of more than a few steps, the agent first runs preflight, the check of tools, permissions
and usage, for each job and for the chat itself. Then it says "you can leave now", or names the one
thing the author must do first. The report says what is done, what is not done, and what was refused.

## How is it enforced?

Written rules alone did not hold, so two checks refuse the delete.

| Check | What it stops | Tested on 26 December 2026, on throwaway folders |
|---|---|---|
| A guard that reads each shell command before it runs: `skills/preflight/scripts/guard-deletes.mjs` | `rm`, `rmdir`, `find -delete`, `xargs rm`, `rsync --delete`, `git clean`, a move to the Trash and similar, outside scratch, also through a link, a variable or a loop | It read the 25,130 commands of the last three days without an error, in at most 0.2 seconds each. It would have refused 122 of them, all deletes outside scratch. In a real Auto session it refused the deletes, and the session went on. |
| A "never" rule in Auto mode's own check | a delete inside Python or Node code that the command shows | Without the rule, Auto let a Python delete outside scratch run, because the prompt asked for it. With the rule, Auto refused it. |

Claude Code also has a setting that refuses a command instead of showing a popup,
`permissions.denyInsteadOfPrompting`. The author chose to leave it off, because it also turns off
question cards and plan mode in every chat. Preflight checks the chat for popups instead.

What the checks do not cover:

- Neither check sees what a program deletes by itself, such as `rbx` or a script the agent wrote
  earlier. The agent reads such a script for deletes before it runs it.
- The guard is there for mistakes. It reads the usual ways to write a delete, and an unusual one can
  still pass it. Known ones are `zip -m`, a variable that a file read with `source` changes, and an
  `mv` to a place it cannot work out. Then the "never" rule of Auto mode is the second check.
- The guard runs from a copy in `~/.claude/hooks/`. A change to it counts only after a new copy.
- The guard protects everything outside `~/Dev/scratch`. Between two task folders inside it, only the
  written rule protects.
- The guard refuses to delete build output in a project, such as `dist`, because git cannot bring it
  back. The project's own command for it, such as a `clean` script, still works.
- The guard covers Claude Code. Codex has a sandbox of its own, which can write only in the
  project and the folders it is given. Cursor is not checked yet.

## What is in force?

| Where | Change | State |
|---|---|---|
| `~/Dev/scratch` | the new folder | in force |
| `~/.claude/settings.json`, which `~/.claude-second` shares | the guard, the "never" rule, and `CLAUDE_CODE_TMPDIR`, the setting that moves Claude Code's own temporary folder into scratch | in force since 26 December 2026, 11:43 |
| `template/AGENTS.md`, then each project on its next update | parts 1 to 4 above, in short | in force in each project that has had its update; one with a running job waits until the job is done |
| the preflight skill | the project rules tell an agent to run its check before longer work, without the author typing `/preflight`; it asks nothing about the task's own scratch folder, and fails on a shell delete that the guard refuses | the same |
| a project's own `AGENTS.md` that names other scratch folders | the one scratch folder in their place | when that project's running jobs are done |
| `~/.codex/config.toml` | the scratch folder as a place Codex may write | the author adds it |

The old folders stay as they are. The agent lists them with their sizes, and the author says once
which ones may go.
