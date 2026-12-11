# Plan 044: Send a plan's executor steps to Codex outside /scope too

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git status --short -- template/AGENTS.md AGENTS.md test/skill-commands.test.mjs`
> The output must be empty. When this plan was written, `template/AGENTS.md` and `AGENTS.md`
> held other uncommitted work. This plan rewrites `AGENTS.md` from the template, so it would
> mix that work into its own diff. On any output, stop and report; do not start step 1.
> Then run `grep -c 'then build from the plan. On no, treat it as a small fix.' template/AGENTS.md`
> → `1`. Any other count is drift: stop and report.

## Status

- **Priority**: P1
- **Effort**: S
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.1-terra Low (Codex, started from Claude chat as `skills/scope/references/executors.md` says) · Opus 5.5 Medium (Claude Code, when Plus runs out) · review: Opus 5.5 High (Claude Code)
- **Estimate**: execute in Codex on Plus: 1 / 3 / 6 % of the 5-hour window (guess: `calibration.mjs advise` has 0 of 3 Codex samples; plan 043's one run used 6 % for a larger job). Run time 0.5 to 6 min per executor run (the measured executor range, as `advise` says). On Max 5x, if Plus is used up: 1 / 2 / 4 % on Opus 5.5 Medium (guess scaled by 0.98, measured). Review and checks in the Claude session: 1 / 2 / 3 % of the Max 5x window, 6 to 13 min (guess scaled by 0.98 for usage and 0.42 for time, measured).
- **Risk**: LOW — one sentence added to one policy section, its synced copy, and one test. The sentence reaches every project on its next `update`.
- **Depends on**: plan 043 (adds `executors.md`). The author answers the decision below, and commits the other work in `template/AGENTS.md` and `AGENTS.md`, before the executor starts.
- **Category**: dx
- **Planned at**: commit `50f7a3a`, 2026-12-11

## Stage table

| Stage | Status | Done when | Runs as | Model, effort, tool and plan | Estimate, % of window (low / likely / high) | Actual % | Run time, estimated / actual | Basis |
|---|---|---|---|---|---|---|---|---|
| Planning | done 2026-12-11 | this file and its row exist | executor | Opus 5.5 at its default effort, on a second account's Team seat (Claude Code) | not estimated | unknown | not estimated / 6 min | written in one unattended run with the fixes to `executors.md` and `prompts.md`; 24,130 output tokens |
| Steps 1 to 4 | steps 1 to 3 done, step 4 failed, 2026-12-11: two tries, 12:57:00 to 12:57:13 and 12:57:36 to 12:59:09 UTC. The first stopped at the drift check on a git monitor error from the sandbox; the second passed steps 1 to 3, and the gate failed six session-cost budgets by about 70 tokens each | Done criteria pass | executor | gpt-6.1-terra Low (Codex, Plus) | 1 / 3 / 6 | 1 | 0.5 to 6 min / 2 min | guess: 0 of 3 Codex samples. Actual: Plus 5-hour window 6 % to 7 %, both tries; weekly 1 % to 1 % |
| Budget fix: shorten the sentence, trim the section's opening, tighten the test | done 2026-12-11, 13:00 to 13:06 UTC, 389 of 389 tests | the gate passes and the test fails on the rejected option | interactive | Opus 5.5 Medium (Claude Code, Max 5x) | not estimated | unknown | not estimated / 6 min | added after step 4 failed; the Max 5x window was not read around it |
| Review | done 2026-12-11: one blocking problem (index row and Done boxes not yet updated) and three others, all fixed | a fresh review finds nothing blocking | interactive | Opus 5.5 High (Claude Code, Max 5x) | 1 / 2 / 3 | unknown | 6 to 13 min / 2 min | guess scaled by 0.98 and 0.42, measured. The Max 5x window was not read around it |

## Decision for the author

**Should a plain "run plan NNN" start Codex on its own when the plan's executor runs there?**
Step 2 waits on this; the executor uses the sentence for the option chosen.

- **Start Codex on its own (recommended)** — pro: executor work reaches Plus with no extra
  turn, as `/scope` already does. Con: Plus limits are spent without a yes for each run;
  preflight's limit check is the only guard.
- **Print the Codex prompt and wait** — pro: the author sees and starts each Codex run.
  Con: every plan run needs a paste, so steps drift back to Claude when the author is away.

Answer: **Start Codex on its own**, recorded 2026-12-11.

## Why this matters

The role table in `skills/scope/references/estimates.md` gives most executor steps to Codex
on ChatGPT Plus. Plan 043 taught `/scope` to start Codex from Claude chat. But outside
`/scope`, nothing does. The policy says "build from the plan" for a new feature and never
points at `executors.md`, so a plain "run plan NNN" in a project runs every step in Claude,
even when the plan's Status line names a Codex executor. The Max 5x window then pays for
work that Plus was bought to carry. One sentence in the policy fixes this in every project.

## Current state

- `template/AGENTS.md` — the source of the policy. Each `<!-- skills:policy:<id>:begin -->`
  to `<!-- skills:policy:<id>:end -->` block in it is a named policy section.
  - `bin/agents-md.mjs` parses those blocks (`parsePolicySections`) and rewrites the same
    blocks in a project's `AGENTS.md` on `init` and `update`, with a `hash="..."` on the
    begin marker so a later `update` can tell a local edit from a stale copy.
  - This repository's own `AGENTS.md` is synced by `node scripts/sync-agents-md.mjs`, with no
    network. `--check` writes nothing and exits 1 when `AGENTS.md` is out of sync.
    `test/sync-agents-md.test.mjs` runs `--check`, so the gate fails until the copy is synced.
  - `CLAUDE.md` is a symlink to `AGENTS.md`. Never edit `AGENTS.md` by hand.
- The section to change is `task-size`, `template/AGENTS.md:29-50`. Its table row and the
  two lines after the table read:
  ```
  | New idea or feature | Offer once to refine it into a numbered plan. On yes, plan mode for the questions, then `plans/NNN-slug.md` from `.agents/skills/improve/references/plan-template.md` with its row in `plans/README.md`, then build from the plan. On no, treat it as a small fix. |
  ...
  Every path ends at the gate, at the app driver when the change shows in the running app, and at the fresh review that Verifying asks for.

  Past a few steps, write the first reply as `estimates.md` says.
  ```
- `skills/scope/references/executors.md` — how a session starts an executor in another
  tool, such as Codex, and checks its work. `skills/scope/references/prompts.md` — how a
  session prints a prompt for another tool, PROMPTS FOR OTHER SESSIONS.
- `core` in `skills.json` installs `mine/scope`, and every other profile reaches `core`
  through `extends`, so the path
  `.agents/skills/scope/references/executors.md` exists in every project.
- `test/skill-links.test.mjs` already checks that every `.agents/skills/<skill>/references/...`
  path the policy names exists in `skills/`. It covers a misspelt path in step 2.
- `test/skill-commands.test.mjs:128-138` — the exemplar for the new test. It reads
  `template/AGENTS.md`, slices one section between its heading and its end marker, and
  asserts on the text. Match it.
- The policy writes in full sentences of about 20 words, with no idioms. The repository is
  name-free: `test/generic.test.mjs` checks for names and home paths.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| New test | `node --test --test-name-pattern 'executor runs in another tool' test/skill-commands.test.mjs` | exit 0, `fail 0` |
| Sync | `node scripts/sync-agents-md.mjs` | prints `AGENTS.md policy "task-size" updated from template` |
| Sync check and links | `node --test test/sync-agents-md.test.mjs test/skill-links.test.mjs test/generic.test.mjs` | exit 0, `fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope** (the only files you should modify):
- `template/AGENTS.md` (one sentence in the `task-size` section)
- `AGENTS.md` (only through `node scripts/sync-agents-md.mjs`)
- `test/skill-commands.test.mjs` (one test)
- `plans/README.md` (this plan's row) and this plan's stage table

**Out of scope** (do NOT touch, even though they look related):
- Every other policy section, and the routing block — the pointer belongs where plans are run.
- `skills/scope/` — `executors.md` and `SKILL.md` already say how to hand a step over.
- `bin/agents-md.mjs` and `scripts/sync-agents-md.mjs` — the sync works as it is.
- `skills/improve/` — other work may sit there.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When the plan is finished, print the branch, commit and pull request blocks
  that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`. Take the
  message style from `git log`.
- Do not push or open a PR.

## Steps

### Step 1: Write the test first

In `test/skill-commands.test.mjs`, after the test that starts
`test('the policy shows the branch, commit and pull request blocks`, add:

```js
test('the policy sends a plan step whose executor runs in another tool to executors.md', () => {
  const policy = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const section = policy.slice(policy.indexOf('## Working by task size'), policy.indexOf('<!-- skills:policy:task-size:end -->'));
  assert.match(section, /executor runs in another tool[^\n]*`\.agents\/skills\/scope\/references\/executors\.md`/);
});
```

**Verify**: `node --test --test-name-pattern 'executor runs in another tool' test/skill-commands.test.mjs`
→ `fail 1`. Record that it failed.

### Step 2: Add the pointer to the policy

Read the answer under "Decision for the author". With no answer, stop.

In `template/AGENTS.md`, in the `task-size` section, insert one paragraph between the line
that starts `Every path ends at the gate` and the line `Past a few steps, write the first
reply`, with one blank line before and after it. Use the text for the chosen option, on one
line, as the paragraphs around it are:

- Start Codex on its own:
  ```
  Run each step of a plan on the executor its Status line or the role table names. When that executor runs in another tool, such as Codex, start it from this chat as `.agents/skills/scope/references/executors.md` says.
  ```
- Print the Codex prompt and wait:
  ```
  Run each step of a plan on the executor its Status line or the role table names. When that executor runs in another tool, such as Codex, print its prompt as `.agents/skills/scope/references/executors.md` says, and wait for its report.
  ```

**Verify**: the step 1 command → `fail 0`;
`git diff --stat -- template/AGENTS.md` → `1 file changed, 2 insertions(+)`.

**Revised 2026-12-11, after the first run.** The sentence above put every profile 67 to 72
tokens over its session-cost budget in `test/session-cost.test.mjs`. The author chose to
shorten it and trim elsewhere rather than raise the budgets. The paragraph is now:

```
When a plan step's executor runs in another tool, start it from this chat as `.agents/skills/scope/references/executors.md` says.
```

The section's opening also lost its second sentence, which only described where things live:
"Plan mode asks the questions, this file holds the rules, skills hold the procedures, and
`plans/` holds the record agents can be pointed at." Every profile then has 4 to 9 tokens
left, so the next policy sentence of any length needs a trim of its own.

The review found that step 1's test also passed on the rejected option and on a negated
sentence. Its pattern now needs `executor runs in another tool, start it from this chat`
before the path, and fails on both. With these changes the diff stats read
`template/AGENTS.md` 3 insertions and 2 deletions, and `AGENTS.md` 4 insertions and 3 deletions.

### Step 3: Sync this repository's AGENTS.md

Run `node scripts/sync-agents-md.mjs`.

**Verify**: it prints `AGENTS.md policy "task-size" updated from template`;
`git diff --stat -- AGENTS.md` → `1 file changed`, with 3 insertions and 1 deletion (the new
paragraph, its blank line, and the new hash on the begin marker);
`node --test test/sync-agents-md.test.mjs test/skill-links.test.mjs test/generic.test.mjs`
→ `fail 0`.

### Step 4: Run the gate

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → one `PASS` line.

## Test plan

- One new test in `test/skill-commands.test.mjs`, modelled on the test at lines 128-138. It
  fails before step 2, as step 1 records.
- `test/skill-links.test.mjs` checks that the named path exists; `test/sync-agents-md.test.mjs`
  checks that `AGENTS.md` matches the template.
- The review runs `node scripts/sync-agents-md.mjs --check` and reads the new sentence in
  both files.

## Done criteria

Check a box only after that command was run and its result recorded:

- [x] The new test failed before step 2, and passes after it. Also fails on the rejected option, a negated sentence and no paragraph, 2026-12-11
- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`, 389 of 389, outside the Codex sandbox
- [x] `grep -c 'references/executors.md' template/AGENTS.md AGENTS.md` → `1` for each file
- [x] `git status --short` shows only the in-scope paths: `AGENTS.md`, `template/AGENTS.md`, `test/skill-commands.test.mjs`, this plan and `plans/README.md`
- [x] `plans/README.md` row 044 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check prints anything.
- The decision has no answer when step 2 starts.
- `node scripts/sync-agents-md.mjs` reports a conflict, or changes any section but `task-size`.
- A step's verification still fails after three rounds of fixes. Say what in the plan may be
  wrong.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
  Write out each decision in the report, not as a pointer to this plan file.
  Put it as one question in bold, plus what waits on it. List its options as
  bullets with bold names, recommended first, marked "(recommended)", each
  with one short pro and one short con. An action gives the exact step or
  command.
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Projects get the sentence on their next `update`. A project that edited its `task-size`
  section gets a conflict note instead, and keeps its own text.
- A reviewer should check that the sentence sends only the steps whose executor runs in
  another tool, and that it names the full installed path.
- Deferred: a hook or check that notices a Codex step run in Claude. Prose comes first; add a
  check only if the same miss comes back, as Verifying says.
