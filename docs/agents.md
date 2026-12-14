# Agents

Where each tool reads from, how the policy is enforced there, and which model to reach for.

## What each agent reads

`.agents/skills/<name>/SKILL.md` is the only copy of a skill. Everything else points at it.

| Agent | Skills | Instructions | Enforcement |
|---|---|---|---|
| Claude Code | `.claude/skills/` → symlink | `CLAUDE.md` | `.claude/settings.json` `permissions.deny`, and the sandbox when it is on |
| Cursor | `.agents/skills/` directly | `AGENTS.md`, `.cursor/rules/*.mdc` | allowlist Run Mode (global setting, not a repo file) |
| Codex | `.agents/skills/` directly | `AGENTS.md` | sandbox mode |

Claude Code loads this policy only when `CLAUDE.md` is a symlink to `AGENTS.md` or contains
`@AGENTS.md`. Cursor and Codex read `AGENTS.md`, which the template provides.

## Enforcement is not portable

The policy prose in `AGENTS.md` is advisory in every tool — a model can read it and still
decide to run `git commit`. Only some tools can actually block the call, and they do it
differently:

- **Claude Code** — `permissions.deny` in `.claude/settings.json` is checked before the tool
  runs, and the template ships it. `init` and `update` add any deny, ask or sandbox write rule
  the template gained since to a project's existing file, except a rule the project already
  lists the other way, as [updating.md](updating.md) explains. `git push` and `gh pr create` sit under `permissions.ask`
  instead, so in the default permission mode Claude Code asks the author before each one. A force push or a remote branch deletion stays denied, also after a global option such as `-C`.
  That holds when `--force`, `--force-with-lease`, `-f`, `--delete`, `-d` or `--mirror` comes
  before or after the remote and branch, and for a `+` refspec such as `git push origin +main`.
  A few spellings still only ask. `git push origin :main` is one, because a trailing `:*` in a
  rule means "any arguments", so no rule can match a refspec that starts with a colon. Short
  flags joined together, such as `-uf`, and a quoted flag or refspec, such as `"+main"`, are
  the others.
- **The other ways to stage, commit or move a ref are denied too.** These are `git stage`,
  `git mv`, `update-index`, `read-tree`, `update-ref`, `symbolic-ref`, `commit-tree`,
  `filter-branch`, `replace` and `am`. `symbolic-ref` is denied whole, so read the current
  branch with `git rev-parse --abbrev-ref HEAD` instead.
- **A deny rule is not a security boundary.** It matches the text of the command, so the same
  program written another way gets past it. A test on 2026-12-07 found two such gaps: with
  `Bash(git status:*)` denied, `git -C <repo> status` and `git -c color.ui=never status` both ran.
  So did `--git-dir=`, `--work-tree=`, `--no-pager`, `-P` and `--namespace=` before the command.
- **The template closes those gaps with two rules per command.** For each git command and
  force-push form it denies, it adds a pair such as `Bash(git -* commit)` and
  `Bash(git -* commit *)`, and `push` gets the same pair under `ask`. Every git global option
  starts with a dash, so the pair catches the command after any of them, also when the
  command runs over several lines. A pair is needed because a trailing ` *` matches the bare
  command only when it is the rule's only `*`. The pair also denies a read-only command that
  starts with an option and has the command name as a separate word, such as
  `git -C <repo> log --grep commit`. Run that one without the option. Claude Code already
  denies `env git status` and `command git status` when `git status` is denied, so the
  template has no rule for `env` or `command`.
- **The sandbox is the boundary, once it is on.** The sandbox runs each shell command with
  limits on the files it may write. The template lists `./.git` under
  `sandbox.filesystem.denyWrite`. A test on 2026-12-07 confirmed the entry: with the sandbox
  on, a write to a file in `.git` failed with the entry and succeeded without it. Only a plain
  file write was tested. Git has to write to `.git` to record a commit, move a branch or
  fetch, so the entry should stop those inside the sandbox whatever form the command takes.
  While the sandbox is off, the entry does nothing. The template does not turn the sandbox
  on, because the sandbox also limits network access and changes how commands are approved. To turn it on, set `sandbox.enabled` to `true` and
  `sandbox.allowUnsandboxedCommands` to `false` in `.claude/settings.local.json`. Without the
  second setting, Claude can ask to run a blocked command again outside the sandbox. Keep
  the entry when you do: in the sandbox's auto-allow mode, a write to `.git` ran without a
  prompt when the entry was missing.
- **Cursor** — the denylist was deprecated in 1.3 and was never a boundary anyway (a pattern
  blocks one spelling and misses the alias, the subshell, the script). Use allowlist Run Mode
  instead: permit `git status`, `git diff`, `git log`, `git show`, `git blame` and the project's
  test and build commands, and let everything else prompt. It is a global setting, so it is set
  once per machine, not per repo.
- **Codex** — the sandbox mode is the guard. It limits what a command may write and reach
  rather than matching command names, so the git rule itself still rests on the prose.

Treat all three as guardrails, not sandboxes. The reason the rule is also written into
`AGENTS.md` is that the guardrail catches the obvious spelling and the prose catches the intent.

## Where does command output go?

The full output goes to a log, and a passing check prints one line.

- Cursor saves every terminal as a file under `~/.cursor/projects/<project>/terminals/<id>.txt`, with the command, its status and its exit code.
- Claude Code puts the output of a command it waits for into the conversation, and shortens it past a size limit. It saves a background task's output to a file.
- Codex keeps its session logs under `~/.codex`.
- No tool shortens a passing run to one pass or fail line, and no tool can read a terminal outside it.
- The runner `.agents/skills/drive/scripts/run-log.mjs` prints one line and stores the rest in `$RUN_LOG_DIR`, or in `$TMPDIR/<repo>-runs` when that variable is unset. A failed run prints the last 20 lines, and `--lines <n>` prints more or fewer. It refuses every git and gh command, because a tool's deny rules cannot see a command it wraps. Agents run read-only git and gh directly. The refusal does not replace the deny rules, because `env git` and `sh -c` still get past it.

## How AGENTS.md is kept in sync

Bare `init` installs the `core` profile and lists the available profiles. Use
`init --profile <name>` to choose a profile when setting up a repository.

Two generated regions, both marker-delimited, both rewritten on `init` and `update`:

1. **The routing block** (`<!-- skills:begin -->`) — derived from `skills.json`. Always
   regenerated. Do not edit it.
2. **Named policy sections** (`<!-- skills:policy:<id>:begin -->`) — copied from
   `template/AGENTS.md`. Regenerated when the copy is still what the CLI last wrote. If the
   author has edited inside the markers, the CLI leaves the text alone; if the template also
   moved, it reports a conflict and refuses to overwrite.

They are several named sections, not one policy block. A consumer's `AGENTS.md` is mostly
theirs — a consumer may rewrite Non-negotiable. One wrap around
the whole template would either stamp over that or sit in permanent conflict, and a new
section like Proposing work could not land without taking the rest. Each portable section is
its own region, opted in by markers in the template. Unmarked headings in the template are
still seed-only: copied on first `init`, never merged, same as the Cursor rules file. Today the
opted-in sections are Working by task size, Proposing work, Long runs, Asking to run a command, Verifying, Writing and Reporting back;
Non-negotiable and Skills stay unmarked because every consumer has rewritten them.

When a marked section is missing, `update` inserts it before the routing block (or after the
nearest already-present policy section, so template order holds). When the heading is already
there without markers and the text still matches the template, the CLI wraps it in place
rather than appending a duplicate.

The hash on the begin marker is a dirty bit, not a signature. It records what the CLI last
wrote so a later `update` can tell a local edit from a stale copy.

## Model and effort

Work splits into three tiers. A planner model writes the plan and an executor model carries out
each step. The table names both for each tier; it comes from `routing` in
[`data/models.json`](../data/models.json) and refreshes when you run `skills-setup models`.
[docs/models.md](models.md) lists every planner and executor with when to use it.

<!-- skills:models:effort-table:begin -->
| Tier | Work | Plan with | Execute with |
|---|---|---|---|
| Deep | Architecture, multi-file refactor, repo audits, debugging something that resists a first guess, work that is hard to undo | gpt-6.3-astra High (Codex) · Fable 5.2 High (Claude Code, when Codex is missing or full and included Fable has room) · Opus 5.5 Extra High (Claude Code, when Codex is missing or full without confirmed Fable capacity) · Opus 5.5 High (Claude Code, to review once) | Opus 5.5 High (Claude Code) · Opus 5.5 Extra High (Claude Code, after two failed tries) |
| Standard | Feature work against a clear spec, a contained bug fix, a review | gpt-6.3-astra High (Codex) · Opus 5.5 High (Claude Code, when Codex is missing or full) | gpt-6.3-astra Medium (Codex) · Opus 5.5 Medium (Claude Code, when Codex is missing or full) · gpt-6.3-astra High (Codex, after two failed tries) · Opus 5.5 High (Claude Code, after two failed tries when Codex is missing or full) |
| Mechanical | Renames, file moves, config edits, boilerplate, anything where the answer is already decided | none: the plan is already written | gpt-6.3-astra Low (Codex) · Haiku 5.5 (Claude Code) |
<!-- skills:models:effort-table:end -->

Notes that bite in practice:

- Run the picker before each step. Codex plans when it has room. Claude Code
  handles planning when Codex is missing or full, and always handles Deep execution.
- Plan 048 explains how each refresh ranks eligible models by quality per percentage
  point of the week. The policy lives in [data/models.json](../data/models.json).
- Announce every Codex handoff and each local model change with the step, model,
  effort and tool. Explain changes. The status line covers unchanged local work.
- The `improve` skill is explicit-invoke and read-only. Advisor commands use the High knobs
  (`/improve deep` uses Opus High, with the newest GPT Astra at Max in Codex). That split — expensive model writes `plans/`, cheaper one
  executes them — is the whole point. Plan mode is an optional harness in the
  [improve runbook](improve.md), not a substitute for the plan file.
- Fast mode is worth it for Plan-mode back-and-forth. Leave it off for `/improve deep` and for runs nobody watches.
- Before `/improve security` or `/improve deep`, set "Switch models when a message is flagged" to ask first. Anything written after a switch came from the older model.

## Switching tools mid-task

The skill set, the instructions and the lockfile are all in the repo, so switching is just
opening the other tool in the same directory. The two things that do not carry over:

- **Session context.** Hand off through a file, not a paste. `improve` writes plan files for
  exactly this reason.
- **Enforcement.** Moving from Claude Code to Cursor or Codex drops the `permissions.deny`
  rules and leaves the prose plus that tool's own guard: the allowlist Run Mode in Cursor,
  the sandbox mode in Codex. Set the Cursor allowlist once and it stops mattering there.
