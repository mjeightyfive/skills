# Plan 016: Load rarely needed upstream skills only when someone invokes them

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 4491c60..HEAD -- skills.json bin/cli.mjs scripts/session-cost.mjs test/session-cost.test.mjs test/skill-overrides.test.mjs docs/manifest.md docs/updating.md README.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 3 / 5 / 9 on Max 5x (guess, no usage samples for this tool and model), 30 min to 1 h 10 min (time scaled by 0.30 from 7 samples)
- **Risk**: LOW, because the change only hides descriptions in Claude Code and the skills still run by name
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `4491c60`, 2026-12-07

## Why this matters

Every skill the model may invoke on its own puts its name and description into every request.
Some upstream skills are needed rarely, so most of that cost buys nothing. The web profile
spends about 425 tokens per request on two such skills, and the motion profile about 2,100
tokens on eleven. This plan lets `skills.json` mark a skill as user-invoked: it still installs
and still runs when someone types `/name`, but Claude Code no longer lists its description.

## Current state

- `skills.json` — the manifest. It lists each profile's skills and, under `exclude`, every skill
  left out with a reason. It has no way to say "install, but do not list".
- `bin/cli.mjs` — `init` installs a profile, seeds `.claude/settings.json` from
  `template/claude/settings.json` only when the file is missing (`seedTemplate`), and writes the
  routing block. `update` runs `npx skills update`, then `reconcile`, then `writeAgents`.
- `scripts/session-cost.mjs` — `sessionCost(profile, options)` counts the whole `AGENTS.md`, the
  routing block and the skill-list entry of every skill the model may invoke. Upstream entries
  come from `data/skill-descriptions.json`, at 3 characters per token.
- `test/session-cost.test.mjs` — one budget per profile. Two other sessions may move these
  numbers; re-read the file just before editing it.

### What the mechanism is, and why

Tests run on 2026-12-07 with Claude Code 2.1.274, in a scratch folder with two Vercel skills
installed by `npx skills add`. Token figures come from Claude Code's own `/context` report.

| Option | Result |
|---|---|
| `skillOverrides` in `.claude/settings.json`, value `"user-invocable-only"` | The description left the skill list: `vercel-react-view-transitions` went from about 230 tokens to absent. The setting survived `npx skills update`, which never touches `.claude/settings.json`. |
| `Skill(name)` in `permissions.deny` | The description stayed listed at about 230 tokens. A deny rule blocks the call, not the listing. |
| Add `disable-model-invocation: true` to the installed SKILL.md | `npx skills list` then flags the skill as "modified (differs from the lock)". When upstream changes, `npx skills update` reinstalls the skill and silently drops the patch. |

The Claude Code skills documentation says the same: `skillOverrides` "controls skill visibility
from your settings instead of the skill's own frontmatter", keyed by skill name, and
`"user-invocable-only"` is hidden from Claude but stays in the `/` menu. Plugin skills are not
affected, and these skills are project skills, not plugin skills.

After the build, two more checks passed in scratch folders. `init --profile web` with this
checkout wrote both web entries and kept the seeded deny rules, and `/context` no longer listed
the two skills, although both were installed. A following `update` left `.claude/settings.json`
byte-identical, and the two skills stayed hidden. A skill hidden in `.claude/settings.json` and
another hidden in `.claude/settings.local.json` were both left out, so the two files combine.

So `init` and `update` write `skillOverrides` into the consumer's `.claude/settings.json`. The
key is the skill's install name, which is its declared `name:`, so the Vercel mapping under
`installNames` applies. Cursor and Codex do not read this setting, so they still list these
skills. The measure counts Claude Code only.

### The split, confirmed by the author on 2026-12-07

Tokens per request, at 3 characters per token, from `data/skill-descriptions.json`.

- **web** (one consumer uses it). Stay automatic: react-best-practices (119),
  composition-patterns (113), web-design-guidelines (69), better-layout (57), better-colors (48),
  better-typography (47), build-design (45), better-ui (39). Become user-invoked:
  react-view-transitions (231) and vercel-optimize (194). Saves about 425 tokens.
- **motion** (no consumer uses it). emil/animate (160) stays automatic. Become user-invoked:
  animation-performance, animation-vocabulary, apple-design, choreograph,
  find-animation-opportunities, gestures, improve-animations, mobile-native and
  remove-animations. Saves about 1,690 tokens, on top of the web saving.

The routing entry for repo-wide audits says `emil/improve-animations` "auto-triggers". That
stops being true in Claude Code, so the words go.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Measure | `node scripts/session-cost.mjs` | one line per profile |
| One test file | `node --test test/skill-overrides.test.mjs` | all pass |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `skills.json`, `bin/cli.mjs`, `scripts/session-cost.mjs`,
`test/session-cost.test.mjs`, `test/skill-overrides.test.mjs` (create), `docs/manifest.md`,
`docs/updating.md`, `README.md`, this plan and its row in `plans/README.md`.

**Out of scope**:
- `template/claude/settings.json`, `test/seed-template.test.mjs` and `docs/agents.md` — another
  plan edits the seeded deny rules there. `skillOverrides` is written by the CLI from the
  manifest, not seeded from the template.
- `AGENTS.md` and `template/AGENTS.md` — the core routing block does not change.
- Own skills under `skills/` — they use `disable-model-invocation` in their own frontmatter.
- Any consumer repository. Print the update commands; the author runs them.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Add `userInvoked` to the manifest

Add a top-level `userInvoked` object to `skills.json`, after `exclude`. Each key is a
`source/skill` ref from the split above, and each value is `{ "reason": "..." }`. Fix the
routing sentence about `emil/improve-animations`.

**Verify**: `node -e "console.log(Object.keys(require('./skills.json').userInvoked).length)"` → `11`.

### Step 2: Write `skillOverrides` on `init` and `update`

In `bin/cli.mjs`, export `skillOverrides(current, profile)`: it returns the next
`skillOverrides` object. A ref in `userInvoked` that the profile installs gets
`"user-invocable-only"` under its install name, unless the entry is already `"off"`. The
manifest owns that one value for every skill it declares, so it is removed from a declared skill
that is no longer marked or no longer installed. The code keeps no record of what it wrote, so
it cannot tell a project's own `"user-invocable-only"` on a declared skill from its own; a
project that wants that puts it in `.claude/settings.local.json`. Every other entry stays.
Export `writeSkillOverrides(profile, cwd)`, which writes `.claude/settings.json` only when that
object changed, and keeps every other key. It throws, and writes nothing, when the file is not
valid JSON or `skillOverrides` is not an object. Call it in `init` after `seedTemplate` and in
`update` before `writeAgents`.

**Verify**: `node --test test/skill-overrides.test.mjs` → all pass.

### Step 3: Make the measure honour it

In `scripts/session-cost.mjs`, leave every ref in `userInvoked` out of the skill list. Accept
`options.userInvoked` so a test can pass its own list. Lower the web and motion budgets by the
measured saving, so their headroom stays as it was.

**Verify**: `node scripts/session-cost.mjs` → web about 425 tokens lower and motion about 2,100
lower than before step 1.

### Step 4: Document it

`docs/manifest.md` explains `userInvoked`, `docs/updating.md` notes that Cursor and Codex still
list these skills, and `README.md` gives the new web and motion figures.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` → `PASS`.

## Test plan

- `test/session-cost.test.mjs`: a skill the manifest makes user-invoked adds no description
  tokens. Seen to fail with `options.userInvoked` ignored.
- `test/skill-overrides.test.mjs`, modelled on `test/reconcile.test.mjs`:
  - a marked skill the profile installs is written under its install name;
  - `"off"` on a marked skill stays, and `"name-only"` on a marked skill becomes
    `"user-invocable-only"`; entries for unmarked or undeclared skills stay;
  - the manifest value is removed from a declared skill once it is no longer marked;
  - a `skillOverrides` that is not an object, or a file that is not valid JSON, throws and is
    left untouched, and a file that starts with a byte-order mark is read;
  - a profile with nothing marked writes nothing;
  - on disk, the deny rules stay, and a second run leaves the file byte-identical;
  - every `userInvoked` ref has a reason, is installed by a profile, is not an own skill, and
    is model-invocable in the snapshot.
- Each new test is run once with the change undone and must fail.

## Done criteria

- [x] `node --test test/skill-overrides.test.mjs` passes, and each test failed with its change undone (15 mutations in a copy of the repository, all caught)
- [x] `node scripts/session-cost.mjs` shows web and motion lower by about 425 and 2,100 tokens (web 8,585 → 8,160, motion 10,473 → 8,350)
- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] `git diff --stat` shows no change to `template/claude/settings.json`, `test/seed-template.test.mjs` or `docs/agents.md` from this plan (those three carry another plan's edits only)
- [x] A fresh agent has reviewed the diff (two code reviews and one text check; every finding fixed)
- [x] `plans/README.md` status row updated

## STOP conditions

- `skillOverrides` stops hiding the description in a newer Claude Code: `/context` in a scratch
  project still lists a skill set to `"user-invocable-only"`.
- A consumer's `.claude/settings.json` is not valid JSON. Report it; do not rewrite it.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — decisions or actions only the author can take, or "Nothing.".
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Decided by the author on 2026-12-07: the manifest owns `"user-invocable-only"` for every skill
  it declares, so `update` removes that value from a declared skill it does not mark, even when
  a project set it. Recording which entries the CLI wrote was rejected, because each project
  would need a stored record that can drift. A project hides a declared skill for itself in
  `.claude/settings.local.json`.
- Plan 009 drops routing entries for skills the model cannot invoke. It should treat a ref in
  `userInvoked` as not invocable, since Claude Code no longer lists it.
- If Claude Code renames `skillOverrides` or its values, `writeSkillOverrides` and the docs move
  together; re-run the `/context` check from "What the mechanism is, and why".
- A reviewer should check that `update` never rewrites a value other than `"user-invocable-only"`,
  and that a consumer with no `.claude/settings.json` and nothing marked gets no file.
- The motion profile costs nothing per request today because no consumer uses it. It stays.
