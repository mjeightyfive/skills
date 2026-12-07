# Plan 017: Add new template permission rules to a project's existing settings file

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 0c35449..HEAD -- bin/cli.mjs test/seed-template.test.mjs test/template-settings.test.mjs template/claude/settings.json AGENTS.md docs/agents.md docs/manifest.md docs/updating.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 3 / 5 / 9 on Max 5x (guess, scaled by 1.00 from 9 samples), 30 min to 1 h (time scaled by 0.49 from 12 samples)
- **Risk**: MED, because the change rewrites a file in every consumer that has one; it only ever adds entries
- **Depends on**: plans/012-deny-other-forms-of-git-commands.md (the template rules it carries), plans/016-load-rare-upstream-skills-on-demand.md (the `skillOverrides` writer it copies)
- **Category**: security
- **Planned at**: commit `0c35449`, 2026-12-07

## Why this matters

`init` copies `template/claude/settings.json` into a project only when the project has no
`.claude/settings.json`. Every project already has one, so a rule added to the template later
never reaches it. Plan 012 added 48 deny rules for git commands written after a global option,
two ask rules for `git -* push`, and a sandbox rule that blocks writes to `./.git`. None of
them reached an existing project. The author had to merge them by hand with `jq`, which took
each consumer from 28 to 76 deny entries and from 5 to 7 ask entries. After this plan, `init`
and `update` add the missing entries themselves.

## Current state

- `bin/cli.mjs` — the command-line tool.
  - `seedTemplate(cwd)` (lines 206–238) copies three template files when they are missing and
    prints `exists, left alone` when they are present:
    ```js
    ['template/claude/settings.json', '.claude/settings.json'],
    ...
    if (existsSync(dest)) {
      console.log(`${c.dim('·')} ${to} ${c.dim('exists, left alone')}`);
      continue;
    }
    ```
  - `writeSkillOverrides(profileName, cwd)` (lines 275–297) already merges one key into an
    existing `.claude/settings.json`. It strips a byte-order mark, throws
    `.claude/settings.json is not valid JSON, so skillOverrides was not written. Fix the file, then run update again.`
    on bad JSON, writes `JSON.stringify(settings, null, 2)` plus a newline, and writes only when
    something changed. `applySkillOverrides` (lines 299–308) prints its one line, or prints the
    error and sets `process.exitCode = 1`. Copy this pattern.
  - `init` calls `seedTemplate()`, then `applySkillOverrides(profile)`. `update` never calls
    `seedTemplate`; it calls `applySkillOverrides(target)` and `writeAgents(target)`.
- `template/claude/settings.json` — 76 `permissions.deny`, 6 `permissions.allow`, 7
  `permissions.ask` entries, and `sandbox.filesystem.denyWrite: ["./.git"]`.
- `test/seed-template.test.mjs` — its last test, `seeding leaves an existing
  .claude/settings.json alone`, asserts the old behaviour this plan reverses.
- `test/skill-overrides.test.mjs` — the pattern for settings-file tests: a temp folder, a
  settings file written as text, and `try`/`finally` or `t.after` cleanup.
- `test/calibration.test.mjs:19` — the pattern for running the CLI as a child process with
  `spawnSync` and an extra `env`.
- The copy-only rule is written in `AGENTS.md` (Editing rules, "Template files are copied,
  never merged"), `docs/agents.md` ("never merged, same as `settings.json`") and
  `docs/manifest.md` ("unmarked prose is seed-only"). `template/AGENTS.md` does not state it.

## Decisions

- **Which lists merge.** `permissions.deny`, `permissions.ask` and
  `sandbox.filesystem.denyWrite`. Each only makes a project stricter. `permissions.allow` stays
  seed-only: adding to it would loosen a project that removed an entry on purpose.
- **A rule the project already lists elsewhere stays where the project put it.** When a
  template `deny` or `ask` entry appears, as the same text, under another of the project's
  `allow`, `ask` or `deny` lists, it is not added, and one line says so. A template `denyWrite`
  path the project lists under `sandbox.filesystem.allowWrite` is treated the same way. The task
  named the `ask`-already-denied case. The other cases, such as a template deny rule the project
  allows, follow the same reasoning: the project has ruled on that exact rule. `seedTemplate`
  already treats `.gitignore` this way. A rule that only overlaps, such as an allowed
  `Bash(git commit -m:*)` next to the template's denied `Bash(git commit:*)`, is not detected.
- **New entries go at the end of their list**, in template order. Missing parent objects are
  added at the end of their parent. Nothing the project wrote is removed or moved.
- **`update` creates no file for these rules.** `init` still seeds a missing file whole.
  `update` on a project without one prints that it is missing. This keeps `update` from adding
  a new file to a repository that chose not to have one, such as this checkout. `update` runs
  the merge after the `skillOverrides` writer from plan 016, which creates the file when the
  profile hides a skill. That new file gets the rules in the same run, so a second `update`
  changes nothing.
- **A file that holds `null` is an error, not a missing file.** `readSettings` returns
  `undefined` for a missing file, so both writers report `null` as "holds no object".
- **The file is rewritten as two-space JSON only when an entry was added.** A file with nothing
  to add stays byte-identical, as `writeSkillOverrides` already does.
- **The Cursor rules file stays seed-only.** `.cursor/rules/engineering-policy.mdc` is 20 lines
  of prose with no entries to add one by one, so a merge would mean overwriting local edits or a
  marker scheme like `AGENTS.md`'s. It enforces nothing: it tells Cursor to read `AGENTS.md`,
  whose policy sections already sync on `update`, and Cursor's real enforcement is the allowlist
  Run Mode, a setting per machine. It has changed twice since the first commit, and both
  consumers' copies match the template today.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| New tests only | `node .agents/skills/drive/scripts/run-log.mjs -- node --test test/template-settings.test.mjs test/seed-template.test.mjs` | one `pass` line |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `pass` line |

## Scope

**In scope** (the only files you should modify):
- `bin/cli.mjs`
- `test/template-settings.test.mjs` (create)
- `test/seed-template.test.mjs` (delete the test that asserts the old behaviour)
- `AGENTS.md` (Editing rules only, outside every policy marker)
- `docs/agents.md`, `docs/manifest.md`, `docs/updating.md`
- `plans/017-add-new-template-rules-to-existing-settings.md`, `plans/README.md`

**Out of scope**:
- `template/claude/settings.json` — its rules are plan 012's decision.
- `template/cursor/rules/engineering-policy.mdc` — stays seed-only, as Decisions says.
- `template/AGENTS.md` — it does not state the copy-only rule, so there is nothing to change.
  Its unmarked prose is seed-only anyway and would not reach a consumer.
- Any consumer repository. The update commands are printed for the author.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. Print the commit blocks that Reporting back in `AGENTS.md` shows, with the
  in-scope paths in `git add`.
- Other sessions may be editing other plans' files in this folder. Touch only the files above.

## Steps

### Step 1: Write the tests and see them fail

Create `test/template-settings.test.mjs` with these tests. Delete `seeding leaves an existing
.claude/settings.json alone` from `test/seed-template.test.mjs`, because it asserts the
behaviour this plan reverses.

1. `init` adds every missing template deny, ask and denyWrite entry to an existing file.
2. The project's own entries keep their order at the start of each list, and its other keys
   (`allow`, `skillOverrides`, `env`, `sandbox.enabled`) survive unchanged; the template's
   `allow` entries are not added.
3. A second run reports nothing added and leaves the file byte-identical.
4. Invalid JSON, and a `permissions.deny` that is not a list, throw a message naming the file
   and write nothing.
5. A template ask entry the project denies stays only under `deny`, and the result reports it.
6. Without a settings file, the update path writes nothing.
7. `skills-setup update`, run with a stand-in `npx` that does nothing, adds the missing rules
   and prints one line saying how many.

**Verify**: the new-tests command fails on the current code.

### Step 2: Build the merge in `bin/cli.mjs`

- Move `isObject` to module scope, and add `readSettings(path, outcome)` that returns the
  parsed file or `undefined` when missing, strips a byte-order mark, and throws
  `.claude/settings.json is not valid JSON, so <outcome>. Fix the file, then run update again.`
  Use it in `writeSkillOverrides` too, keeping its messages.
- Add `mergeTemplateSettings(current, template)`, a pure function returning
  `{ settings, added, kept }`, where `added` lists `{ list, entries }` per list that grew and
  `kept` lists `{ entry, template, project }` per rule left where the project put it. It throws
  when a parent on the way to a list is not an object or a list is not an array.
- Add `syncTemplateSettings(cwd)`: returns `{ missing: true }` without a file, otherwise merges
  and writes only when `added` is not empty.
- Add `applyTemplateSettings(cwd)` that prints one line: the counts added, `has every template
  rule`, or `is missing`. It then prints one line per kept rule, or the error and sets
  `process.exitCode = 1`.
- In `seedTemplate`, copy the settings file when missing as before, and call
  `applyTemplateSettings` when present instead of printing `exists, left alone`.
- In `update`, call `applyTemplateSettings()` after `applySkillOverrides(target)`.

**Verify**: the new-tests command prints one `pass` line.

### Step 3: Show each test fails with its part of the change undone

In a scratch copy of the repository, never in this folder, make one mutant at a time and run
the new tests: the merge does nothing; the merge replaces the file with the template; the
merge appends without checking for duplicates; the merge ignores the project's other lists;
`syncTemplateSettings` copies the template when the file is missing; `update` does not call the
merge. Each mutant must fail at least one test, and each test must fail under at least one
mutant.

**Verify**: a table of mutant against failing tests, recorded under Found.

### Step 4: Name the exception in the prose

- `AGENTS.md`, Editing rules: the copy-only rule names the second exception, the three lists in
  `.claude/settings.json`.
- `docs/agents.md`: the "same as `settings.json`" clause no longer says settings are never
  merged.
- `docs/manifest.md`: the Policy item says which settings lists sync.
- `docs/updating.md`: a "Things that bite" entry on what `update` adds and what it leaves.

**Verify**: `grep -n "never merged" AGENTS.md docs/*.md` shows only lines that name the
exception.

### Step 5: Run the gate

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints one `pass` line.

### Step 6: Show the change on the consumers' real files

Copy each consumer's `.claude/settings.json` into a scratch folder, never editing the
original, and run `syncTemplateSettings` on the copy. Both consumers were already merged by
hand, so both must report nothing added and stay byte-identical. Then run it on each file as it
was before the hand merge, from `git show HEAD~1:.claude/settings.json` in each consumer where
that commit exists, and compare the counts with 28 → 76 deny and 5 → 7 ask.

**Verify**: the counts match, or the difference is explained under Found.

### Step 7: Review

A fresh agent on the Standard tier gets the diff and these criteria: nothing the project wrote
is removed, moved or changed in meaning; a second run is byte-identical; invalid input writes
nothing; the tests fail without the change.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints one `pass` line
- [x] Every new test failed under at least one mutant in Step 3
- [x] A fresh Standard-tier review found nothing that blocks the merge (second round)
- [x] `git status --short` shows only the in-scope paths changed by this plan. Other dirty
  paths, and the other hunks in `AGENTS.md` and `plans/README.md`, belong to plans 007 and 010
- [x] `plans/README.md` row for 017 updated

## STOP conditions

- `bin/cli.mjs` around `seedTemplate` or `writeSkillOverrides` does not match the excerpts.
- A test still fails after three rounds of fixes.
- The fix needs a change to `template/claude/settings.json` or another out-of-scope file.
- A consumer's real file would lose or move an entry.

## Report back

Needs you, Changed, Found, Not verified, as `AGENTS.md` describes, then the commit blocks and
the `update` command for each consumer listed in `skills-consumers` in the data folder.

## Results (2026-12-07)

**Step 1.** Before the change, the new test file failed to load, because `syncTemplateSettings`
did not exist.

**Step 3.** Every mutant failed at least one test, and every test failed under at least one
mutant. The script copied the repository to a scratch folder and ran
`node --test test/template-settings.test.mjs test/seed-template.test.mjs` once per mutant.

| Mutant | Tests that failed |
|---|---|
| M0: the change undone (the `HEAD` version of `cli.mjs` and an export that does nothing) | all 9 that call the merge |
| M1: the template is written over the file | own entries survive; ask already denied; allowWrite kept; update without a file |
| M2: entries are appended without a duplicate check | init adds; second run; other layout; update without a file; update prints one line |
| M3: the project's other lists are ignored | ask already denied; allowWrite kept |
| M4: a missing file gets the template | no settings file; update without a file |
| M5: `update` does not call the merge | update without a file; update prints one line |
| M6: no type checks | invalid input |
| M7: new entries go first | own entries survive |
| M8: `allow` is merged too | own entries survive; update prints one line |
| M9: one printed line per list | update prints one line |
| M10: a file holding `null` counts as missing | invalid input; `null` in the skillOverrides writer |
| M11: `update` merges before the skillOverrides writer | update without a file |
| M12: the file is written on every run | other layout |
| M13: `allowWrite` is ignored | allowWrite kept |

A first version also checked every list's type before the merge. M6 survived against it,
because the merge loop makes the same check before anything is written, so that loop was
deleted.

**Step 7.** The first review found three problems, all fixed with a test and a mutant above:
a file holding `null` was taken as missing, which also made the plan 016 writer overwrite it
(M10); a project without the file got the rules only on the second `update` (M11); and the
`./.git` write rule was added even where the project allowed writes to that path (M13). It also
showed that the second-run test passed when the file was written on every run, so a test now
starts from a file in another layout (M12). The second review found no blocking problem.

**Step 6.** Both consumers' current files: nothing added, byte-identical. Their previous
committed versions: 28 → 76 deny, 5 → 7 ask, `./.git` added under `denyWrite`, own entries
and key order kept. This matches the hand merge with `jq`.

## Maintenance notes

- A new list in the template that should reach consumers is one more path in `MERGED_LISTS`.
  Add only lists that make a project stricter.
- A rule renamed in the template reaches consumers as a new entry next to the old one. The old
  one stays, because the merge never removes. Say so in the change that renames it.
- If the Cursor rules file starts to drift between consumers and the template, a cheap next
  step is a warning on `update` when the copy differs, not a merge.
