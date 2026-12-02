# Updating

Two different things go stale, and they need different commands.

- **Model names** move when CursorBench republishes. `models` fetches the board and rewrites
  the tables in this repo.
- **Skill content** moves when an upstream edits a skill you already have. `update` pulls it.
- **The set itself** moves when an upstream *adds* a skill. Nothing pulls that, because nothing
  knows whether you want it. `audit` reports it and you rule on it in `skills.json`.

Run `models` first, then `audit`. Deciding after you have already propagated an update means
doing it twice.

## The runbook

Refresh the CursorBench snapshot and the generated model tables:

```bash
cd ~/Dev/skills && node bin/cli.mjs models
```

Check for skills no one has ruled on yet:

```bash
cd ~/Dev/skills && node bin/cli.mjs audit
```

It exits non-zero while anything is undecided. Add each to a profile or to `exclude` with a
reason, commit, and push before going further.

Update every consumer repository:

```bash
for pair in /Users/marcin/Sites/mje.fi:web; do cd "${pair%:*}" && node ~/Dev/skills/bin/cli.mjs update --profile "${pair#*:}"; done
```

Update the user-level skills, which the wrapper does not cover:

```bash
npx -y skills@latest update -g -y
```

Commit each consumer:

```bash
cd /Users/marcin/Sites/mje.fi && pnpm verify && git add skills-lock.json .agents/skills .claude/skills AGENTS.md && git commit -m "Update agent skills"
```

## Checking the usage log

`calibration` checks `~/.ai/usage-calibration.jsonl` against the row format in the CALIBRATION
ROWS section of `skills/orchestrate/SKILL.md`. It only reads the log.

```bash
cd ~/Dev/skills && node bin/cli.mjs calibration
```

Pass `--file <path>` to check another file. It prints total rows, legacy rows (`est_pct_5h`,
`actual_pct_5h`, `weekly_pct_*`, or no `plan`), valid samples, non-samples (`est_pct` of
`"unknown"`) and errors, then the ratio of actual to likely estimate for every tool, model and
plan with at least two samples whose `actual_pct` is a number. A new-format row with a missing
key or a wrong type is printed with its line number, and the command exits non-zero. Legacy rows
never fail it. Fix a bad row by hand; nothing rewrites the log.

## Things that bite

**`--profile` is required and defaults to `web`.** Run `update` in a `cli` project without it
and the generated `AGENTS.md` block is rewritten to claim the web set. The installed skills stay
correct — it is the block that lies. Read the `AGENTS.md` diff before committing.

**`update` never installs a skill a profile gained.** It refreshes what `skills-lock.json` already
lists and regenerates `AGENTS.md`, so the routing block starts counting a skill that is not
there. When a profile gains a skill, run `init --profile <name>` in each consumer instead. It
leaves existing policy files alone and rewrites the same blocks `update` does.

**Named policy sections regenerate the same way, except they will not overwrite a local edit.**
A section whose text is still what the CLI last wrote is replaced from `template/AGENTS.md`. A
section the author has edited is left alone; if the template also moved, `update` exits
non-zero and prints a conflict. That is how a new heading such as Proposing work reaches a
repo that already had `AGENTS.md`, without silently clobbering Non-negotiable.

**Use the local checkout, not `npx github:`.** npx caches GitHub specs, so right after you push
a manifest change the npx form can still serve the old one. `node ~/Dev/skills/bin/cli.mjs` reads
the working copy. The npx form is for machines without the checkout — pull first if you push
from more than one machine.

**The consumer list lives in that loop, not in the manifest.** Adding a project means editing
the loop. If that list grows past a handful, move it into `skills.json` and read it back.

**A skill is addressed by its declared `name:`, not its directory.** Four Vercel skills declare a
`vercel-` prefix, mapped under `installNames` in the manifest. A silent partial install — fewer
skills than the profile lists, reported as success — is this. Compare
`ls .agents/skills | wc -l` against `node bin/cli.mjs list --profile <name>`.
