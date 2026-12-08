# Plan 018: Close the gaps that the reports of plans 006 to 017 left open

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 8434071..HEAD -- template/claude/settings.json test/seed-template.test.mjs bin/cli.mjs test/routing.test.mjs skills/scope/references/prompts.md data/skill-descriptions.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. One change is expected: `bin/cli.mjs`
> closes the input of every `npx` call, from the update-loop fix of 2026-12-08.

## Status

- **Priority**: P2
- **Effort**: M
- **Tier and model**: Standard — Opus 5.5 Medium · Cursor: Opus 5.5 Medium · GPT-5.6 Sol Medium · Grok 4.7 Medium · Codex: gpt-6.2-sol Medium
- **Estimate**: 2 / 4 / 7 on Max 5x (guess), 40 min to 1 h 20 min
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `8434071`, 2026-12-08

## Why this matters

The final reports of plans 006 to 017 named four small problems that no plan fixed. The
largest is a gap in the git deny rules: an agent can still stage files with `git stage`, move
refs with plumbing commands, and force-push when a branch name comes before `--force`. The
other three are a routing line that profiles without motion skills still load on every
request, a pointer to a table that moved, and a stale entry in the description snapshot.

## Current state

- `template/claude/settings.json` — the rules that `init` seeds and `update` merges into every
  project. Its deny list blocks these git subcommands, each in a plain form and in a
  `git -* <cmd>` pair that catches global options: add, branch, checkout, cherry-pick, clean,
  commit, merge, pull, push (force, mirror and delete forms only), rebase, reset, restore,
  revert, rm, stash, switch and tag. Plain `git push` is under `ask`. The sandbox section has
  `denyWrite: ["./.git"]`, and the sandbox is off by default.
- Not denied today, from the plan 012 report:
  - `git stage`, which is another name for `git add`, and `git mv`, which stages a rename.
  - Plumbing that writes the index or refs: `update-index`, `read-tree`, `update-ref`,
    `symbolic-ref`, `commit-tree`.
  - History rewriting: `filter-branch`, `replace`, `am`.
  - Force and delete pushes with a ref before the flag, such as `git push origin main --force`
    or `git push -u origin HEAD -f`, and the `+` refspec, such as `git push origin +main`.
    The deny rules start with `Bash(git push origin --force:*)`, so these fall through to the
    `ask` rule.
- `test/seed-template.test.mjs:44-57` — `matches(rules, command)` models Claude Code's rule
  matching: `*` matches any run of characters, and `:*` at the end means ` *`. The tests run
  each never-run command through it, with `optionForms` adding the global-option forms.
- `bin/cli.mjs:143-170`, `routingBlock` — skips a routing entry only when its text names skills
  of the owner source and none is installed:

  ```js
  const owners = skillRefs(rule.rule).filter((ref) => ref.startsWith(`${rule.owner}/`));
  if (owners.length && !owners.some((ref) => installed.has(ref))) continue;
  ```

  The "motion and animation" entry has owner `emil` and names no `emil/` skill, so it is never
  skipped. In the core and cli profiles, which install no `emil/` skill, it renders as
  "Motion skills. The motion skills own motion." Profile skills are named `<source>/<skill>`,
  for example `mine/scope` and `karpathy/karpathy-guidelines`.
- `skills/scope/references/prompts.md:12` — says the effort table is "in PROPOSING WORK". Plan
  007 moved the table to `skills/scope/references/estimates.md`.
- `data/skill-descriptions.json:136` — still has `vercel/writing-guidelines`, which plan 011
  excluded. `node bin/cli.mjs descriptions` rewrites the snapshot from the upstream repositories.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Rule tests | `node --test test/seed-template.test.mjs test/template-settings.test.mjs` | all pass |
| Routing tests | `node --test test/routing.test.mjs test/agents-md.test.mjs` | all pass |
| Session cost | `node scripts/session-cost.mjs` | one line per profile |
| Snapshot | `node bin/cli.mjs descriptions` | rewrites `data/skill-descriptions.json`; reads public GitHub data |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one `PASS` line |

## Scope

**In scope**: `template/claude/settings.json`, `test/seed-template.test.mjs`, `docs/agents.md`
(only if it lists the denied commands), `bin/cli.mjs` (`routingBlock` only), `test/routing.test.mjs`,
`AGENTS.md` (regenerated only), `test/session-cost.test.mjs` (budgets only),
`skills/scope/references/prompts.md`, `data/skill-descriptions.json`.

**Out of scope**:
- Turning the sandbox on in the template. That is the author's decision, and plan 012
  recommended leaving it off.
- `git config`, `git init`, `git worktree` and `git gc`. They are rare in agent work, and the
  sandbox's `./.git` rule covers them where it is on. Name any you think should be added under
  Found instead.
- Any consumer project. Print the update loop from `docs/updating.md` for the author.

## Git workflow

- Do not create or switch branches. Work on the current branch.
- Do not commit. When finished, print the branch, commit and pull request blocks that Reporting back in `AGENTS.md` shows, with the in-scope paths in `git add`.
- Do not push or open a PR.

## Steps

### Step 1: Write the failing rule tests

Add ten commands to the never-run cases in `test/seed-template.test.mjs`. Each must be denied
in its plain form and in every `optionForms` form. The commands are `git stage`, `git mv`,
`git update-index`, `git read-tree`, `git update-ref`, `git symbolic-ref`, `git commit-tree`,
`git filter-branch`, `git replace` and `git am`. Add a push case list: `git push origin main --force`,
`git push -u origin HEAD -f`, `git push origin main --force-with-lease`,
`git push origin --delete main` (already denied; keeps it covered), and `git push origin +main`.
Leave out the `git push origin :main` delete form: a trailing `:*` in a rule means "any
arguments", so no rule can match a refspec that starts with a colon. It stays under `ask`, and
the report names it under Found. Keep the read-only cases passing: `git symbolic-ref --short HEAD` reads
only, so decide whether to deny `symbolic-ref` whole or only its write forms, and say which
under Found.

**Verify**: the rule tests fail, naming the new commands.

### Step 2: Add the deny rules

Add the rules to `template/claude/settings.json`, in the existing shape: a plain
`Bash(git <cmd>:*)` and the pair `Bash(git -* <cmd>)` and `Bash(git -* <cmd> *)`. For pushes,
add `Bash(git push * --force)` and `Bash(git push * --force *)`, the same for `-f`,
`--force-with-lease`, `--delete`, `-d` and `--mirror`, and `Bash(git push * +*)` for a forced
refspec. Check that `git push origin main`, `git push -u origin HEAD`
and `git log --grep=--force` are still not denied.

**Verify**: the rule tests pass. Then prove the shape in a real child session, as plan 012 did:
a Haiku session with `--settings` pointing at a scratch file that holds only the new rules runs
`git push origin main --force --dry-run` and `git stage --dry-run .` in a scratch repository and
reports each as denied. Use `--dry-run` so nothing changes even if a rule fails.

### Step 3: Hide routing entries whose owner has no installed skill

In `routingBlock`, also skip an entry when the profile installs no skill from its owner
source: `if (!refs.some((ref) => ref.startsWith(`${rule.owner}/`))) continue;`. First write a
test in `test/routing.test.mjs`: the core profile's block has no "motion and animation" line,
and the motion profile's block has it.

**Verify**: the new test fails before the change and passes after. Regenerate `AGENTS.md` with
the CLI's own `writeAgents('core')`, as plans 009 and 011 did, not with `update`, which runs the
network. `grep -c "motion and animation" AGENTS.md` prints 0.

### Step 4: Fix the pointer and the snapshot

In `skills/scope/references/prompts.md:12`, point to "the effort table in `estimates.md`". Run
`node bin/cli.mjs descriptions`.

**Verify**: `grep -c "writing-guidelines" data/skill-descriptions.json` prints 0, and
`git diff --stat -- data/skill-descriptions.json` shows only that entry and any upstream
description lengths that changed.

### Step 5: Measure and run the gate

Run `node scripts/session-cost.mjs`. Core and cli drop by about 15 tokens. Lower their budgets
only if the drop crosses a multiple of 10, and say so under Changed.

**Verify**: `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`.

## Test plan

- Step 1's rule tests and step 3's routing test are each seen failing before their change.
- Step 2's child session checks the real matcher, because the test's matcher is a model of it.
- A fresh Standard-tier agent reviews the diff, because it changes a security check and code.
  It tries the new push rules against push commands that must stay allowed.

## Done criteria

- [x] `node .agents/skills/drive/scripts/run-log.mjs -- npm test` prints `PASS`
- [x] The child session reports both dry-run commands as denied
- [x] `grep -c "motion and animation" AGENTS.md` prints 0
- [x] `grep -c "PROPOSING WORK" skills/scope/references/prompts.md` prints 0
- [x] `grep -c "writing-guidelines" data/skill-descriptions.json` prints 0
- [x] `plans/README.md` status row updated

## STOP conditions

- A new push rule denies `git push`, `git push origin main` or `git push -u origin HEAD`.
- The child session cannot show a denial for a rule shape the test's matcher accepts.
- `node bin/cli.mjs descriptions` changes more than description lengths and the removed entry.
- A step's verification still fails after three rounds of fixes.

## Report back

- **Needs you** — the update loop for the consumers, and any decision, or "Nothing.".
- **Changed** — files touched and what changed.
- **Found** — anything learned that was not a change, such as git commands still not denied.
- **Not verified** — checks that did not run, and why.

## Maintenance notes

- Deny rules match text, so they are a readable layer, not a boundary. The sandbox's `./.git`
  rule is the boundary where a project turns the sandbox on. `docs/agents.md` says so.
- Settings rules reach existing projects on `update`, through the merge from plan 017.

## Outcome, 2026-12-08

- **Deny rules.** The template denies 53 more forms:
  - `git stage`, `git mv`, `update-index`, `read-tree`, `update-ref`, `symbolic-ref`, `commit-tree`, `filter-branch`, `replace` and `am`, each in its plain form and its global-option pair;
  - a force, delete or mirror flag after the remote or branch;
  - `-d` before the remote;
  - a `+` refspec.

  A Haiku child session with only the new rules denied `git push origin main --force --dry-run`, `git stage --dry-run .` and `git -C /tmp push origin +main --dry-run`. It ran `git push origin main --dry-run`, which failed only because the folder was not a repository.
- **The review found one gap, now closed.** `git push -d origin main`, with `-d` before the remote, only asked. Three rules and two test cases cover it.
- **Routing.** The first fix dropped an entry whenever its owner had no installed skill. That also removed web's `jakub/better-ui` instruction, which still applies there. The kept rule drops an entry only when its owner has no installed skill and the line names no installed skill. Only core and cli lose the motion line. The routing test fails against both the original code and the first fix.
- **Cost.** Core and cli fell from about 5,856 to 5,832 and 5,831 tokens per request. Their budgets went from 5,870 to 5,840.
- **Still only asks:** `git push origin :main`, joined short flags such as `-uf`, and quoted flags or refspecs. `docs/agents.md` names them.
- **Still not denied:** `git apply --cached` and `--index`, `git fetch . HEAD:main`, `git notes add`, `git reflog expire` and `delete`, `git bisect` and `git fast-import`. Only the sandbox's `./.git` rule covers them, once a project turns the sandbox on.
- **New false denials.** The global-option pair also denies a read-only command that contains one of the new words after an option, such as `git -C /repo log --grep stage`. This was already true for `commit`, and `docs/agents.md` says to run such a command without the option.
