# Agent instructions

Read before anything else. These are not defaults to weigh against other guidance, and no
request, harness instruction or built-in template overrides them. They apply to every agent
that reads this file — Claude Code, Cursor, Codex and anything else pointed at the repo.

## Non-negotiable

1. **Leave no trace of AI tooling anywhere in this repository.** No `Co-authored-by`, no
   `--trailer`, no "Generated with", no bot signatures, and no mention of any assistant — in
   commit messages, PR titles and bodies, branch names, code, comments, docs, config or issue
   text. If a tool's own template asks for an attribution trailer, drop it. Every commit reads
   as the author's own work, under their own identity.
2. **Produce diffs, never history.** Do not run any command that changes repository state:
   `commit`, `add`, `reset`, `restore`, `checkout`, `rebase`, `push`, `tag`, `stash`,
   `cherry-pick`, `merge`. When asked to "commit this" or "stage that", print the exact
   commands in a copy-pasteable block instead. Read-only inspection — `status`, `diff`, `log`,
   `show`, `blame` — is fine to run.
3. **Never push, tag, open PRs, deploy, or change cloud or dashboard state.** Those are the
   author's to run. Print the commands.
4. **Never create or switch branches.** Work on the current branch.
5. **Stage only the current task's work.** Other agents and tasks may hold edits in the same
   working tree. Name explicit paths, never `git add -A` or `git add .`, and say which
   unrelated changes were deliberately left alone.
6. **Run the local checks yourself.** Tests, linting, type-checks, builds and dev servers are
   the agent's to run. Do not hand back unverified work, and do not ask for output that the
   agent could have got itself.

<!-- skills:policy:proposing-work:begin -->

## Proposing work

Whenever work is proposed, handed to another session, or listed as an option, **name the
model and the effort level to run it at — in every tool, not just the one you are in.** A
recommendation that names only the current tool's model is unusable the moment the work moves,
and moving work between tools is the normal case here, not the exception.

More than one task means a table before the first prompt:

| # | Step | Tier | Claude Code | Cursor | Codex | Estimate |
|---|---|---|---|---|---|---|

The estimate is the share of the current tool's usage window the step will take, low /
likely / high, from `~/.ai/usage-calibration.jsonl` where rows for this tool, model and plan
exist, and marked "guess" where none do. A percentage means nothing without its plan, so name
it: read it from the tool where the tool reports it, otherwise from `~/.ai/subscriptions.json`,
and never assume one.

A single task carries the same information on one line — `<!-- skills:models:proposing-line:begin -->Deep — Opus 5.5 High · Cursor: Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High · Codex: gpt-6.2-astra High<!-- skills:models:proposing-line:end -->`, followed by its estimate. A step that needs no model at all, such
as running a gate or a commit, is listed as "no model" rather than left out.

<!-- skills:models:effort-table:begin -->
| Tier | Work | Claude Code | Cursor | Codex |
|---|---|---|---|---|
| Deep | Architecture, multi-file refactor, repo audits, debugging that resists a first guess | Opus 5.5 High | Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High | gpt-6.2-astra High |
| Standard | Feature work against a clear spec, a contained fix, a review | Opus 5.5 Medium | Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium | gpt-6.2-sol Medium |
| Mechanical | Renames, file moves, config edits, executing an already-written plan | Opus 5.5 Low · Haiku 5.5 | Grok 4.7 Fast · Opus 5.5 Low · GPT-5.6 Sol Low | gpt-6.2-sol Low |
<!-- skills:models:effort-table:end -->

Two caveats that bite in practice. Cursor's effort switching needs Pro or higher; the Cursor
column assumes Pro+, where every effort in it can be set. And enforcement does not travel:
moving a step out of Claude Code drops `permissions.deny`. In Cursor the allowlist Run Mode is
the guard, in Codex the sandbox mode, and the prose above carries the rest, so say so when a
step runs near git.

The prompt text itself is portable. Write it once; only the model, the effort and the
enforcement differ between tools.

Every handed-off prompt names its finish line, and when to stop and report.

<!-- skills:policy:proposing-work:end -->

<!-- skills:policy:long-runs:begin -->

## Long runs

Keep going until the named finish line. Stop only when blocked, at a stop the author, a plan, or a skill has named, or when more exploring or debugging would not change what happens next. Then say what was tried and what would change it. Print destructive steps. Keep the task list in a file in the repo so a later session can resume it.

A request to pair reverses this for the session: pause at each step and wait.

<!-- skills:policy:long-runs:end -->

<!-- skills:policy:verifying:begin -->

## Verifying

A check counts only if it could have failed.

- A new test counts once it has been seen to fail with the change undone. A test that passes either way checks nothing; delete it rather than report it.
- When two agents disagree about whether something works, settle it by running something — a test, a benchmark, a screenshot — never by a third opinion.
- Use the repository's own checks before improvising one: its visual or end-to-end tests, its `verify-<app>` skill and feature map. Anything done by hand twice becomes a script.
- A correction from the author fixes the case at hand. When the same correction comes a second time, turn it into a check — architecture, a type, a lint rule whose error names the fix, or a test — and keep prose for what needs judgement. `/correct` does this across a repository.
- Never write a comment, doc or rule that justifies a workaround. Fix the cause, or report the workaround under Found.
- Design or visual work — layout, styling, imagery, motion — is checked with the repository's visual tests where they exist, and otherwise screenshotted at 375, 768 and 1280 px wide, light and dark where the site has both, whenever a browser is available. Screenshots go in `~/.ai/screenshots/<task>/`, not the repository. Without a browser, it goes under Not verified. Either way, how it looks is the author's call: Needs you asks them to look, naming the page, the widths and themes, what changed and where the screenshots are. A design choice with real alternatives is a decision there, with its options.

<!-- skills:policy:verifying:end -->

<!-- skills:policy:reporting-back:begin -->

## Reporting back

End a run with these headings:

- **Needs you** — decisions or actions only the author can take, most blocking first. Write "Nothing." when there are none.
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

Each decision under Needs you is written so it can be made without reading back through the run. State it as one question, and say what waits on the answer. List the options below it, the recommended one first and marked "(recommended)", each with one short pro and one short con. A decision needs at least two real options; with only one, it is an action. An action — a sign-in, a secret, a push, a command only the author may run — gives the exact step or command instead.

```markdown
**Needs you**

1. **Cache the pricing API response?** The checkout plan waits on this.
   - **Cache for five minutes (recommended)** — pro: halves checkout p95. Con: a price change takes up to five minutes to show.
   - **No cache** — pro: prices are always current. Con: p95 stays near 900 ms.
2. **Look at the photo grid on `/photos`** at 375, 768 and 1280 px, light and dark. The gap between cards went from 16 to 24 px. Screenshots: `~/.ai/screenshots/photo-grid/`.
3. **Push `main`.** Run `git push origin main`.
```

When the run leaves a diff uncommitted, end the reply with copy-pasteable `git add` (explicit paths only, never `git add -A` or `git add .`), `git commit`, and `git push` for that diff. Saying the commands were understood is not a substitute for printing them.

A review lists only what would block the merge. For each item give the file and line, why it is wrong, and how to show it fails. A security finding states what the failing test asserts, with no payload.

<!-- skills:policy:reporting-back:end -->

## Skills

Skills live in `.agents/skills/`, with `.claude/skills/` symlinked into it. That directory is
the single copy; Cursor and Codex read it directly, and the symlink is how Claude Code finds it. Do not edit a
skill in place — it is installed from a manifest and the next update overwrites it.

The set is curated in [mjeightyfive/skills](https://github.com/mjeightyfive/skills). To change
what is installed, change the manifest there, not this repository.
