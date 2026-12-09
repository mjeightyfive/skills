# Plan 030: State each always-loaded rule once, and make the two conflicting pairs agree

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- template/AGENTS.md AGENTS.md skills.json bin/cli.mjs scripts docs/writing.md test/agents-md.test.mjs test/session-cost.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 2 / 4 / 7 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 40 min to 1 h 30 min (a 1 h 30 min to 3 h 30 min guess scaled by 0.42, the measured time factor from plan 026).
- **Risk**: MED — `AGENTS.md` loads in every session of every consumer project; a cut rule disappears everywhere at the next `update`.
- **Depends on**: none. Plan 028 must not run at the same time (it reads the same Long runs text).
- **Category**: perf
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`AGENTS.md` is re-read on every request of every session, and by every subagent: 5,126 tokens in
each profile today (`node scripts/session-cost.mjs`). Some of its rules are written two or three
times, and two pairs of rules disagree, which a cheaper executor follows literally. The task-size
table says a tiny change ends at "run the gate, report", while Verifying asks a fresh agent to
check even one changed line of logic. Long runs says to delete working files when done, while
Verifying and Reporting back ask the author to look at screenshots in that same temp folder.

This compounds with every request and every agent launch of a long task. The cuts below are
small per request, about 60 tokens, but a 200-request session re-reads them 200 times, and each
subagent pays them again. The larger repeat is the Writing section, about 830 bytes (some 200
tokens), which `docs/writing.md` also tells the author to paste into `~/.claude/CLAUDE.md` and
`~/.codex/AGENTS.md`, files that load in every session, repositories included.

## Current state

- `template/AGENTS.md` holds marked policy sections (`<!-- skills:policy:<id>:begin -->` to
  `...:end -->`), which `update` rewrites in every project, and unmarked prose such as
  Non-negotiable (lines 7-27), which reaches only new projects. This repository's `AGENTS.md`
  carries the same marked sections.
- The rule against asking for output, three times:
  - `template/AGENTS.md:26-27` (Non-negotiable 5, unmarked): "Do not hand back unverified work,
    and do not ask for output that the agent could have got itself."
  - `:71` (Long runs, marked): "Ask for a paste or path only for output you cannot get yourself."
  - `:107` (Verifying, marked): "Before asking the author for output, rerun the command through
    the runner, or reproduce it with the driver, and read the log."
- `:65` (Long runs) restates Non-negotiable 1 and 2 in a weaker form, without the force-push ban:
  "Run read-only commands, git and gh included, without asking. Print destructive steps. Print a
  command that writes to a remote or a service with one line on what it does, and run it only on
  the author's yes." The same line ends: "Put working files in the tool's scratchpad or
  `$TMPDIR/<task>/`, delete them when done, and keep lasting results in project files."
- `:111` (Verifying): visual work is "screenshotted ... Save screenshots in the task's temp
  folder", and `:153` (Reporting back example): "See screenshots in `$TMPDIR/product-grid/`."
- `:38-39` and `:46` (task size):

  ```
  | Tiny: a typo, a rename, one line | Do it, run the gate, report. |
  | Small fix: one file or one behaviour | Plan mode only if the request is unclear. Do it, run the gate, report. |
  ...
  Every path ends at the gate, and at the app driver when the change shows in the running app.
  ```

  `:106` (Verifying): "A change that alters behaviour, alters a check, or matches a `REVIEW.md`
  trigger is checked by a fresh agent given the diff and the criteria, never the worker's
  conclusion, whatever its size: one changed line of logic counts." On a working tree shared with
  other tasks (Non-negotiable 4), "the diff" also holds other tasks' edits and leaves out new
  untracked files.
- `skills.json:230`, the `prose style` routing rule, restates the Writing section: "mine/plain-english
  sets how prose a person reads is written: openings that name the problem, headings that are the
  reader's questions, every new term explained in everyday words, and the skim check."
- `bin/cli.mjs:172-173` end every routing block with two lines that name the same command:

  ```js
  lines.push('', 'Skills left out on purpose, with the reason for each: run `skills-setup list`.');
  lines.push('', `${refs.length} skills installed. Run \`skills-setup list\` to see them.`, '', ROUTING_END);
  ```

  and `list` ignores the profile the project recorded: `bin/cli.mjs:967` is
  `const profile = arg('--profile', 'core');`, and `case 'list': list(profile);` (lines 1134-1135),
  while `update` reads it (lines 1023-1024:
  `const recorded = existsSync(agentsPath) ? recordedProfile(readFileSync(agentsPath, 'utf8')) : null;`
  then `const target = arg('--profile') ?? recorded ?? profile;`). In a `web` project, the printed
  command lists the `core` skills.
- `docs/writing.md:65-68` and `:81-84`: the table says user-level rules cover "Chats outside any
  repository", and the steps paste "the body of the Writing section in `template/AGENTS.md`" into
  `~/.claude/CLAUDE.md` ("which every session reads") and `~/.codex/AGENTS.md`.
- No script syncs this repository's `AGENTS.md` from the template without the network: `update`
  runs `npx skills`. The only offline snippet is inline in `plans/004-short-check-output-and-run-logs.md:54`,
  and it ignores the conflicts `syncAgentsMd` returns.
- `test/agents-md.test.mjs:33` asserts the old routing line:
  `assert.match(routing, /Skills left out on purpose, with the reason for each: run \`skills-setup list\`\./);`

## Decision for the author

Record the answer here, with the date, before step 7.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. No: the user-level paste is only for chat apps outside these tools.

1. **Should Claude Code and Codex get the Writing rules from a user-level file as well?** Step 7
   waits on this.
   - **No: user-level paste only for chat apps outside these tools (recommended)** — pro: about
     200 tokens fewer on every request of every repository session. Con: a Claude Code or Codex
     session outside a managed repository has no Writing rules.
   - **Yes, keep both** — pro: the same rules in every session. Con: twice on every request
     inside a managed repository, and four copies to re-paste by hand after each change.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Session cost | `node scripts/session-cost.mjs` | six profile lines; record them before step 2 |
| Narrow tests | `node --test test/agents-md.test.mjs test/session-cost.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: `scripts/sync-agents-md.mjs` (create), `test/sync-agents-md.test.mjs` (create),
`template/AGENTS.md` (marked sections only), `AGENTS.md` (only through the new script),
`skills.json` (the `prose style` rule only), `bin/cli.mjs` (`routingBlock` lines 172-173 and the
`list` case), `test/agents-md.test.mjs` (the line 33 assertion), `docs/writing.md`.

**Out of scope**:
- Non-negotiable in `template/AGENTS.md` (lines 7-27): unmarked, so seed-only; an edit reaches no
  existing project.
- `template/cursor/rules/engineering-policy.mdc`: seed-only too.
- The author's own `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md`: this plan changes only the doc
  that describes them; the author edits the files.
- Raising any budget in `test/session-cost.test.mjs`.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Add an offline sync script for this repository's `AGENTS.md`

Create `scripts/sync-agents-md.mjs`. It imports `parsePolicySections` and `syncAgentsMd` from
`../bin/agents-md.mjs` and `routingBlock` and `recordedProfile` from `../bin/cli.mjs`, reads
`template/AGENTS.md` and `AGENTS.md` from the repository root, and calls
`syncAgentsMd(agentsText, { sections: parsePolicySections(templateText), routing:
routingBlock(recordedProfile(agentsText) ?? 'core') })`, as `plans/004-short-check-output-and-run-logs.md:54`
does. It prints each note and each conflict on its own line. With `--check` it writes nothing and
exits 1 when the result differs from the file; without it, it writes the result. It exits 1 on any
conflict, without writing. Create `test/sync-agents-md.test.mjs` with one test: run the script with
`--check` and assert exit 0.

**Verify**: `node scripts/sync-agents-md.mjs --check` → exit 0 on the unchanged tree. Then change
one word inside a marked section of `template/AGENTS.md`, rerun: exit 1; undo the word.

### Step 2: Cut the repeats in Long runs

Record `node scripts/session-cost.mjs` first. In `template/AGENTS.md:65`, replace "Run read-only
commands, git and gh included, without asking. Print destructive steps. Print a command that
writes to a remote or a service with one line on what it does, and run it only on the author's
yes." with "Run read-only commands, git and gh included, without asking; every other command
follows Non-negotiable." In `:71`, delete "Ask for a paste or path only for output you cannot get
yourself."

**Verify**: `grep -c "Ask for a paste or path" template/AGENTS.md` → `0`.

### Step 3: Keep the files the author must see

In `template/AGENTS.md:65`, replace "delete them when done," with "delete them when done, except a
file that Needs you asks the author to look at, whose delete command goes in the report,".

**Verify**: `grep -c "whose delete command goes in the report" template/AGENTS.md` → `1`.

### Step 4: End every path at the fresh review too

1. In `template/AGENTS.md:46`, replace the line with "Every path ends at the gate, at the app
   driver when the change shows in the running app, and at the fresh review that Verifying asks
   for."
2. In `:106`, replace "given the diff and the criteria" with "given the diff of the task's own
   paths, new files included, and the criteria".

**Verify**: `grep -c "fresh review that Verifying asks for" template/AGENTS.md` → `1`;
`grep -c "task's own paths" template/AGENTS.md` → `1`.

### Step 5: Shorten the routing text

1. In `skills.json:230`, replace "mine/plain-english sets how prose a person reads is written:
   openings that name the problem, headings that are the reader's questions, every new term
   explained in everyday words, and the skim check." with "mine/plain-english sets how prose a
   person reads is written, as Writing says, and adds the skim check."
2. In `bin/cli.mjs:172-173`, replace the two lines with one:
   `` lines.push('', `${refs.length} skills installed. Run \`skills-setup list\` to see them and the ones left out on purpose, with the reason for each.`, '', ROUTING_END); ``
3. In the `list` case (lines 1134-1135), use the recorded profile as `update` does:
   read `AGENTS.md` when it exists, then call `list(arg('--profile') ?? recorded ?? 'core')`.
4. In `test/agents-md.test.mjs:33`, change the expected text to the new line, and name that
   change under Changed. Add a test in the same file that runs `node bin/cli.mjs list` in a
   temporary folder whose `AGENTS.md` records profile `cli`, and asserts the output names the
   `cli` profile's skills; see it fail before item 3.

**Verify**: `node --test test/agents-md.test.mjs test/routing.test.mjs` → `# fail 0`.

### Step 6: Sync and measure

Run `node scripts/sync-agents-md.mjs`, then `node scripts/session-cost.mjs`.

**Verify**: the sync prints no conflict; every profile's total is lower than the figure recorded in
step 2 (core was 5,830 on 2026-12-09); `node --test test/session-cost.test.mjs` → `# fail 0`.

### Step 7: Make `docs/writing.md` match Decision 1

- **If "No"**: in `docs/writing.md:68`, change the row to user-level settings of chat apps only,
  and in `:83-84` replace the Claude Code and Codex bullets with one sentence: "Claude Code and
  Codex read the Writing section from `AGENTS.md` in each repository; a user-level copy would load
  it twice."
- **If "Yes"**: in `docs/writing.md:68`, replace "Chats outside any repository" with "Every session,
  repositories included, so the rules load twice inside one".

**Verify**: `grep -c "Chats outside any repository" docs/writing.md` → `0`.

### Step 8: Gate and fresh review

Run the gate. Give a fresh agent on the Standard tier the diff and these criteria: no rule was
lost, only repeats; the two conflicting pairs now agree; the sync script refuses to write on a
conflict; every command in the diff runs.

**Verify**: `PASS npm-test`; the review lists nothing blocking.

## Test plan

- `test/sync-agents-md.test.mjs` (new): the repository's `AGENTS.md` is in sync with the template.
  Seen failing with a changed template word, as step 1 says.
- `test/agents-md.test.mjs`: the new `list` test, seen failing before step 5 item 3.
- `test/session-cost.test.mjs` already fails if a profile grows past its budget.

## Done criteria

- [ ] `node scripts/sync-agents-md.mjs --check` exits 0
- [ ] Steps 2 to 5 checks print the expected counts
- [ ] Every profile in `node scripts/session-cost.mjs` is below its step 2 figure
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift).
- `node scripts/sync-agents-md.mjs --check` fails on the unchanged tree in step 1: this
  repository's `AGENTS.md` has drifted from the template; report the diff instead of syncing.
- The sync reports a conflict in step 6.
- A profile's total grows.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Give the
session cost per profile before and after.

## Maintenance notes

- Later plans that edit `template/AGENTS.md` sync with `node scripts/sync-agents-md.mjs` instead
  of the snippet in plan 004.
- Seed-only: Non-negotiable and the Cursor rules file keep their repeats in existing projects.
