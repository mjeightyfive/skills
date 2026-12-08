# Plan 020: Keep overwrites in each project, and bundle overwritten skills for the chat app

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git status --short | wc -l` prints about 25, because plan 019's
> work is uncommitted. This plan reworks that work before anything is committed.

## Status

- **Priority**: P1
- **Effort**: M
- **Tier and model**: Deep — Opus 5.5 High · Cursor: Opus 5.5 High · GPT-5.6 Sol High · Grok 4.7 High · Codex: gpt-6.2-astra High
- **Estimate**: 3 / 6 / 10 on Max 5x (guess), 30 min to 1 h 30 min
- **Risk**: MED
- **Depends on**: plans/019-clear-snyk-findings-with-per-project-overwrites.md (its uncommitted work)
- **Category**: direction
- **Planned at**: commit `b6633a1` plus plan 019's uncommitted work, 2026-12-08

## Why this matters

Plan 019 misread the author. It put 22 overwrites in this repository, in `overwrites/`, and
applied them to every project. The author meant this: the skills repository publishes only
skills that pass Snyk, and each project keeps its own `OVERWRITES.md` files for the parts of a
skill it wants changed. The chat app, where skills are uploaded as ZIP files, needs the same
overwrites applied before upload.

## Decisions the author made on 2026-12-08

- Overwrites live in each project, one `OVERWRITES.md` per skill, at
  `.agents/overwrites/<skill>/OVERWRITES.md`. That is outside `.agents/skills/`, which every
  update replaces.
- The projects get only the two overwrites the author named: improve's Hard Rule 7, the rule
  against AI traces, and the plan template's wording about the usage log. The other 20 are
  dropped, so the published text applies there.
- Add a bundle command that writes a ZIP of one skill with the project's overwrites applied,
  for upload in the chat app.
- Plan 019's open question: keep `scope/scripts/calibration.mjs` in the published skill, and
  see what skills.sh says after the push.

## Current state

- `overwrites/<skill>/OVERWRITES.md` in this repository holds 22 overwrites: improve 3,
  correct 3, drive 3, scope 13. The format is in plan 019's Design section.
- `bin/cli.mjs` — `parseOverwrites` and `applyOverwrites` read them from this repository's
  root and apply them in `init` and `update`.
- `test/overwrites.test.mjs` tests that step. `package.json` lists `overwrites` under `files`.
- Template files are seeded on `init` and never merged, as AGENTS.md's Editing rules say.

## Steps

### Step 1: Read overwrites from the project, test first

Change the tests so a project's `.agents/overwrites/<skill>/OVERWRITES.md` is what `update`
applies. Cover these cases: a project with no overwrites folder changes nothing; a second run
changes nothing; a missing `Find` prints one warning and exits 0; a `File:` path that leaves the
skill folder is refused. See them fail, then change `applyOverwrites` to read from the project.

**Verify**: `node --test test/overwrites.test.mjs` passes.

### Step 2: Ship the two named overwrites as a seed

Move improve's `no-ai-traces` and `usage-log` overwrites to
`template/overwrites/improve/OVERWRITES.md`. Delete `overwrites/` from this repository and from
`package.json`'s `files`, and add the template folder there if templates are not already listed.
`init` and `update` copy `template/overwrites/` into a project only when the project has no
`.agents/overwrites/` folder at all. They never change an existing one. Test both cases. Make
the test that checks each `Find` against the published text read the template file.

**Verify**: `ls overwrites` fails, and the template file has exactly two `## ` sections.

### Step 3: Add the bundle command

Add `skills-setup bundle <skill> [--out <dir>]`. Run in a project, it copies the installed
`.agents/skills/<skill>/`, applies that project's overwrites, and writes `<skill>.zip` with the
skill folder at its top. The default output folder is the system temp folder, and the command
prints the ZIP's path and one line on where to upload it. Use the system `zip` command with its
input closed. Test that the ZIP's `SKILL.md` holds the overwritten text.

**Verify**: the new test passes, and `unzip -l` on its ZIP lists `<skill>/SKILL.md`.

### Step 4: Docs, plan records and the gate

Rewrite the overwrites entry in `docs/updating.md` and the line in `README.md`. Explain:
- where a project keeps its overwrites, and the format;
- that the two seeds arrive once;
- the bundle command, and uploading its ZIP under **Settings > Capabilities** in the chat app.

Add a dated note to plan 019's Outcome saying that plan 020 moved the overwrites into projects
and kept the calibration script published.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

## Test plan

Every new test is seen failing first. A fresh Opus reviewer at high effort gets the diff and this plan's
criteria. It checks the path checks in the apply and bundle steps, and that no flagged text is
left inside `skills/`.

## Done criteria

- [ ] The gate prints `PASS`
- [ ] `test -d overwrites` fails, and `grep -c '^## ' template/overwrites/improve/OVERWRITES.md` prints 2
- [ ] `grep -rn "No trace of AI tooling" skills/` prints nothing
- [ ] A scratch project with no `.agents/overwrites/` gets the two seeds on `update`, and a second `update` changes nothing
- [ ] `plans/README.md` status row updated

## STOP conditions

- `zip` is missing, and no other way exists to write a ZIP without a new dependency.
- A step's verification still fails after three rounds of fixes.

## Report back

Use the four headings: Needs you, Changed, Found and Not verified. Then print the branch, commit and PR blocks for every
uncommitted path of plans 019 and 020, and the consumer update loop.

## Outcome, 2026-12-08

Steps 1 to 4 are done and the gate prints `PASS`. One done criterion is still open: the root
`overwrites/` folder still exists, because the tool's settings refused the `rm`. Nothing reads
it, `package.json` no longer ships it, and it is untracked, so it only needs deleting by hand.

### What changed

- `bin/cli.mjs` reads overwrites from the project's `.agents/overwrites/<skill>/OVERWRITES.md`
  and applies them to `.agents/skills/<skill>/` in `init` and `update`. The format is plan 019's.
  An overwrite applies only when the skill folder's real path is inside the project's own
  `.agents/skills/`. A skill folder that links elsewhere, such as into a skills checkout or
  another project, is left alone, and so is every skill when `.agents/skills/` is itself a link. So is a skill the lockfile does not list. A path that leaves
  the skill folder, directly or through a link, is refused. An overwrite that fails for any
  reason, such as a `File:` that names a folder, prints one warning and the rest still apply.
- `template/overwrites/improve/OVERWRITES.md` holds the two seeds, `no-ai-traces` and
  `usage-log`. `init` and `update` copy `template/overwrites/` into a project only when it has
  no `.agents/overwrites/` at all, and never into a skills checkout. The other 20 overwrites
  were dropped.
- `skills-setup bundle <skill> [--out <dir>]` copies the installed skill to a temp folder,
  applies the project's overwrites to the copy, and writes `<skill>.zip` with the system `zip`
  command, its input closed. It removes an old ZIP of the same name first, because `zip` adds
  to an archive that exists. It refuses a name that is not a plain skill name, a skill folder
  that links outside `.agents/skills/`, and a skill folder that holds a link, because the link
  would carry the files it points to into the ZIP.
- `package.json` no longer lists `overwrites`; `template` was already listed.
- Tests: `test/overwrites.test.mjs` is rewritten, with 21 tests. Each new guard was seen to
  fail with that guard undone. `test/run-log.test.mjs` loses the two tests of the runner's CI
  log read in a project, because that overwrite was dropped, and the published refusal test
  goes back to one list. `test/data-folder.test.mjs` no longer scans `overwrites/`.
- `docs/updating.md` explains where a project keeps its overwrites, the format, the seed that
  arrives once, that deleting an overwrite does not undo it, and the bundle command with the
  upload under **Settings > Capabilities**. The consumer commit line adds `.agents/overwrites`.
  `README.md` has a row for `.agents/overwrites/` and one for `bundle`. The three `UPSTREAM.md`
  records point at the project's own file instead of the deleted folder.
- Plan 019's Outcome has a dated note on this plan.

### Review

A fresh reviewer found that the checkout guard only knew the CLI's own copy, so another
checkout, or a consumer's skill folder linked outside the project, could be written to. It also
found that the docs claimed deleting a section brings the published text back. Both are fixed
as described above, with tests. Its second pass confirmed the fixes and found an unclosed code
fence in `docs/updating.md`, now fixed, and a `.agents/skills/` that is itself a link, now
left alone.

### Not verified

- The `npx skills remove` and `update` pair that the docs give for getting the published text
  back needs the network, and did not run.
- No Snyk scan ran, and the upload of a ZIP in the chat app was not tried.
