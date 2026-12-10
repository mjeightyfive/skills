# Plan 037: Warn when a project's own rules pass a token budget

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. Do not edit `plans/README.md`: the coordinating
> session updates this plan's row, as "Schedule for plans 036 to 040" there says.
> Run only the narrow tests this plan names; the coordinating session, the one that starts each wave's executors and reviews their work, runs the
> full gate (`npm test`, the command that runs every fast check) once at the end of the wave.
>
> **Drift check (run first)**: `git diff --stat 8477a63..HEAD -- scripts/session-cost.mjs bin/cli.mjs bin/agents-md.mjs package.json test/session-cost.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: Opus 5.5 Medium (Claude Code) · review: Opus 5.5 High (Claude Code)
- **Estimate**: 2 / 4 / 6 % of the Max 5x 5-hour window, review and coordination included. Basis: a 3 / 6 / 10 guess scaled by 0.6, the measured ratio of window points used to the likely guess over waves 1 to 4 of plans 026 to 035 (24 points against 40, `plans/README.md:121-124`). `calibration advise` was not run while writing this plan, because it needed an approval this session could not get. Run time 2 to 6 min: the measured range of the M-sized executors in those waves (`plans/README.md:89-90`, `:95-96`).
- **Risk**: LOW — the new code only reads and prints. It never writes a project's file, and a warning never changes the exit code.
- **Depends on**: plan 040's wave 0 audit, done on 2026-12-10. Runs in wave 1 with 036 and 039, which share no file with it.
- **Category**: perf
- **Planned at**: commit `8477a63`, 2026-12-10

## Goal

`skills-setup` counts the tokens of a consumer project's own rules: the text in its `CLAUDE.md`
and `AGENTS.md` that sits outside the blocks `skills-setup` generates. Above a budget, `update`
prints a warning that names the largest sections and suggests moving them into a skill that loads
only when called. It never edits the project's file. A token is the unit a model reads and bills
by; this repository counts 3 characters as one token.

## Why this matters

A rules file loads on every request of every session in its project, and again in every helper
agent. The usage tool, read on 2026-12-10 over 7 days, showed that 25 % of usage ran with a
consumer project's own `CLAUDE.md` at about 10,000 tokens per request. That is about 1.7 times the
whole always-loaded cost this repository allows its own profiles (`test/session-cost.test.mjs:16`,
`core: 5840`). Nothing measures a project's own text today: `scripts/session-cost.mjs` counts only
the template and the skill descriptions.

An article on agent harnesses, published on 2026-12-08, reported that Claude Code removed over
80 % of its system prompt for its newest models with no measurable loss on coding evaluations.
Long rules that load on every request are cost first, and help only when the task needs them. A
skill loads its body only when it is called, so moving a rarely needed section into one keeps the
rule and drops its per-request cost.

## Done criteria

All must hold. Check a box only after the command was run and its output recorded.

- [ ] `node --test test/project-rules.test.mjs` → `# fail 0`, with at least the five tests the Test plan lists
- [ ] `node --test test/session-cost.test.mjs test/agents-md.test.mjs test/sync-agents-md.test.mjs` → `# fail 0`
- [ ] `grep -c "^export const POLICY_" bin/agents-md.mjs` → `2`
- [ ] `node scripts/session-cost.mjs` → the same six lines as recorded in step 1, except that a token count may be lower once plan 036, in the same wave, has landed; no count is higher
- [ ] `grep -c "projectRulesReport" bin/cli.mjs` → at least `2` (the `rules` command and the `update` call)
- [ ] `node bin/cli.mjs rules` run in this repository → exit 0, and one line that starts `project rules:`
- [ ] `shasum AGENTS.md CLAUDE.md` run before and after `node bin/cli.mjs rules` → the same two lines both times (the command wrote nothing)
- [ ] `head -1 "$TMPDIR/plan-037/review.txt"` → `BLOCKING: 0`
- [ ] `git status --short` → no changed path outside this plan's Scope, except paths that plans 036 and 039 own in the same wave

## Decision for the author

Record the answer here, with the date, before step 2.

**Decided by the author on 2026-12-10**
- Decision 1: a budget of 3,000 tokens.

1. **What budget, in tokens, for a project's own rules?** The count includes
   the unmarked text that `init` seeds from `template/AGENTS.md` (Non-negotiable and the closing
   Skills section, lines 1-28 and 187-194: 2,425 characters, about 810 tokens), so every project
   starts with about 810 tokens counted.
   - **3,000 tokens (recommended)** — pro: leaves about 2,200 tokens for the project's own text,
     and catches a 10,000-token file by a large amount. Con: a project with a real need for a few
     long always-on rules sees the warning until it moves them.
   - **5,000 tokens** — pro: fewer warnings on projects whose rules are already short. Con: a project
     can then more than double the always-loaded cost before anyone notices it.

## Current state

- `scripts/session-cost.mjs:11` sets `const CHARS_PER_TOKEN = 3;`, with a comment at `:10` naming
  its measurement ("Claude Code's context report put 26,345 characters of instruction files at
  8,719 tokens"). `:14` defines `const tokens = (chars) => Math.round(chars / CHARS_PER_TOKEN);`.
  Neither is exported.
- `scripts/session-cost.mjs:5` imports from `../bin/cli.mjs`, so scripts already depend on `bin/`.
  The other way does not work: `package.json:17` publishes only
  `"files": ["bin", "skills", "template", "skills.json"]`, so `bin/cli.mjs` in an installed copy
  cannot import anything under `scripts/`. The shared count must live in `bin/`.
- The generated blocks in a project's `AGENTS.md`, from `bin/agents-md.mjs`:
  - the routing block from `ROUTING_BEGIN = '<!-- skills:begin -->'` to
    `ROUTING_END = '<!-- skills:end -->'` (`:3-4`);
  - each policy section from `<!-- skills:policy:<id>:begin` (with an optional `hash="..."`) to
    `<!-- skills:policy:<id>:end -->`; `parsePolicySections` matches them with the regular
    expression at `:27`.
  - Only the routing markers are exported. The policy markers are plain constants at `:6-7`:
    `const POLICY_BEGIN = (id) => ...` and `const POLICY_END = (id) => ...`. Step 3 adds `export`
    to those two lines and changes nothing else in the file.
- How a project's `CLAUDE.md` relates to `AGENTS.md`: `init` makes `CLAUDE.md` a symlink to
  `AGENTS.md` when neither exists (`bin/cli.mjs:1003-1005`). `warnClaudeLink`
  (`bin/cli.mjs:198-211`) accepts either that symlink or a separate `CLAUDE.md` that contains
  `@AGENTS.md`, which Claude Code reads as an import. A symlinked `CLAUDE.md` is the same text and
  must not be counted twice.
- The `update` command, `bin/cli.mjs:1011-1117`, ends with
  `writeAgents(target);` (`:1113`), `warnClaudeLink();` (`:1114`) and a closing hint (`:1115`). It
  runs `npx skills` (`:1065`, `:1069`), so a test cannot run `update` offline. The new command
  `rules` gives a test something to run.
- Warnings follow the existing style: `console.error(c.yellow('warn') + ' ...')` (`bin/cli.mjs:201`).
- The `list` case at `bin/cli.mjs:1157` is the pattern for a small read-only command in the
  `switch`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines; record them in step 1 |
| New tests | `node --test test/project-rules.test.mjs` | `# fail 0` |
| Budget test | `node --test test/session-cost.test.mjs` | `# fail 0` |
| The new command | `node bin/cli.mjs rules` | exit 0, a line starting `project rules:` |

## Scope

**In scope**: `bin/project-rules.mjs` (create), `scripts/session-cost.mjs` (import the count
instead of defining it), `bin/cli.mjs` (the `rules` case and one call in `update`),
`bin/agents-md.mjs` (the word `export` on lines 6 and 7 only), `test/project-rules.test.mjs`
(create).

**Out of scope**:
- Any other change to `bin/agents-md.mjs`: the markers' text and every function stay as they are.
- `package.json`: `bin/` is already published.
- Any change to a project's `CLAUDE.md` or `AGENTS.md`. The command reads and prints only.
- Files that `CLAUDE.md` imports other than `AGENTS.md`: counting imported files is a later step,
  named under Maintenance notes.
- Raising any budget in `test/session-cost.test.mjs`.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the commit block that "Reporting back" in `AGENTS.md` shows, with the
  in-scope paths you changed in `git add`. The author commits after the review.

## Steps

### Step 1: Record the session cost

Run `node scripts/session-cost.mjs` and copy its six lines into your report.

**Verify**: six lines, one per profile.

### Step 2: Move the count into `bin/project-rules.mjs`

Create `bin/project-rules.mjs`. Move `CHARS_PER_TOKEN`, its comment and `tokens` from
`scripts/session-cost.mjs:10-14` there, exported. In `scripts/session-cost.mjs`, import them from
`../bin/project-rules.mjs` and delete the local copies. Add
`export const PROJECT_RULES_BUDGET = 3000;`, the budget from Decision 1.

**Verify**: `node scripts/session-cost.mjs` prints the same six lines as step 1;
`grep -c "CHARS_PER_TOKEN = 3" scripts/session-cost.mjs` → `0`.

### Step 3: Count a project's own text

In `bin/project-rules.mjs`, export `projectRules(cwd)`. It:

1. Reads `AGENTS.md` in `cwd` if it exists, and removes the routing block and every policy
   section, markers included. First add `export` in front of `const POLICY_BEGIN` and
   `const POLICY_END` at `bin/agents-md.mjs:6-7`, then import those two and `ROUTING_BEGIN` and
   `ROUTING_END`; do not copy the strings.
2. Reads `CLAUDE.md` in `cwd` if it exists and is not a symlink to `AGENTS.md` (the same test as
   `warnClaudeLink`, `bin/cli.mjs:204-206`). It removes lines that are only `@AGENTS.md`.
3. Splits what is left into sections at each line starting `## ` (text before the first heading is
   one section named after the file), and counts each with `tokens`.
4. Returns `{ total, sections: [{ file, heading, tokens }] }`, sections sorted largest first.

Export `projectRulesReport(cwd, budget = PROJECT_RULES_BUDGET)`. It returns lines to print:
always `project rules: <total> tokens outside the generated blocks (budget <budget>)`, and, when
`total` is above `budget`, a second line:
`largest: <heading> <tokens>, <heading> <tokens>, <heading> <tokens>. Move rarely needed sections into a skill that loads only when called.`
with at most three sections. It reads only; it never writes.

**Verify**: `node --test test/project-rules.test.mjs` → `# fail 0` once the tests from the Test plan
exist.

### Step 4: Print it from `rules` and `update`

In `bin/cli.mjs`, import `projectRulesReport`. Add `case 'rules':` next to `case 'list':` that
prints each line and exits 0. In `update`, after `warnClaudeLink();` (`:1114`), print the lines;
print the first with `c.dim` and the second, when present, as
`console.error(c.yellow('warn') + ' ' + line)`. Add `rules` to the `usage` text
(`bin/cli.mjs:931`), in the style of its neighbours.

**Verify**: `node bin/cli.mjs rules` → exit 0 and a first line starting `project rules:`;
`shasum AGENTS.md CLAUDE.md` prints the same two lines before and after that command.

### Step 5: Fresh review

The coordinating session gives a fresh agent on Opus 5.5 High the diff of the in-scope paths,
including the new files, and these criteria, never the executor's report:

- The count never writes a file, and a warning never changes the exit code.
- A symlinked `CLAUDE.md` is counted once; a separate `CLAUDE.md` with `@AGENTS.md` counts its own
  text and the import line is left out.
- Text inside the routing block and every policy section is left out, including a section whose
  begin marker carries a `hash`.
- `node scripts/session-cost.mjs` prints the same figures as before.

The reviewer runs the new command on a temporary folder that holds a large `CLAUDE.md`, and writes
its verdict to `$TMPDIR/plan-037/review.txt`, first line `BLOCKING: <count>`.

**Verify**: `head -1 "$TMPDIR/plan-037/review.txt"` → `BLOCKING: 0`.

## Test plan

Create `test/project-rules.test.mjs`. Model it on `test/agents-md.test.mjs`, which builds
temporary project folders. Each test builds a folder under `mkdtempSync(join(tmpdir(), ...))`:

1. An `AGENTS.md` made by `syncAgentsMd` from the template, plus one own `## Deploy` section of
   9,000 characters: the report names `## Deploy` first, with 3,000 to 3,010 tokens, and the
   generated text is not counted.
2. The same with `CLAUDE.md` as a symlink to `AGENTS.md`: the total is the same as in test 1.
3. A separate `CLAUDE.md` holding `@AGENTS.md` and 3,000 characters of its own text: the total
   grows by 1,000, and not by the import line.
4. A total at or below the budget: one line, no `largest:` line.
5. Above the budget with five own sections: the `largest:` line names three, largest first. The
   files' bytes are the same before and after.

Run each new test once with step 3 undone, or with the stripping of generated blocks commented
out, and record that it failed. A test that passes either way is deleted.

## STOP conditions

- The quoted lines do not match the files (drift).
- `node scripts/session-cost.mjs` prints different figures after step 2.
- The count seems to need a change in `bin/agents-md.mjs` beyond the two `export` words.
- `node --test test/agents-md.test.mjs test/sync-agents-md.test.mjs` fails after the two exports.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Give the
output of `node bin/cli.mjs rules` in this repository.

## Maintenance notes

- `CHARS_PER_TOKEN` now lives in `bin/project-rules.mjs`. If a new measurement changes it, both the
  session cost and the project budget move together, and the budgets in
  `test/session-cost.test.mjs` need a fresh base.
- Not counted yet: files that `CLAUDE.md` imports other than `AGENTS.md`, nested `CLAUDE.md` files
  in subfolders, and user-level rules. Each is a later plan if plan 040's audits show it matters.
- The always-loaded budget of this repository does not change: this plan adds no text to
  `template/AGENTS.md`, and the session-cost lines stay identical.
