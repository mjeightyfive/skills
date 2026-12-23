# Updating

Two different things go stale, and they need different commands.

- **Model names and scores** move when CursorBench or LiveBench publishes. `models` fetches
  both and rewrites the tables in this repo.
- **Skill content** moves when an upstream edits a skill you already have. `update` pulls it.
- **The set itself** moves when an upstream *adds* a skill. Nothing pulls that, because nothing
  knows whether you want it. `audit` reports it and you rule on it in `skills.json`.

Run `models` first, then `audit`. Deciding after you have already propagated an update means
doing it twice.

## The runbook

Refresh the CursorBench and LiveBench snapshots and the generated model tables:

```bash
cd ~/Dev/skills &&
node bin/cli.mjs models
```

Every refresh ranks the eligible models again, even when the LiveBench release
is unchanged. The command reuses that release and prints changes in winner,
effort, quality and weekly quota. Use `node bin/cli.mjs models --offline` to
recompute from both saved snapshots. Invalid data leaves the previous files in place.

Standard and Deep choices need 90% of the best quality in their pool.
Mechanical has no minimum. The highest quality per percentage point of
the week wins. Families in `onlyWhenAsked`, now Astra and Fable, stay out of every automatic
route. A row marked `askOnly` lists one for the author to ask for by name.
An older version, such as Opus 5.5 beside Opus 5.6, competes only when it is clearly cheaper.
At the same effort it must cost at least 25% less on both LiveBench and CursorBench. The number is
`olderVersionSaving` in `data/models.json`. A model that runs at its default effort is compared by
its High row on CursorBench.
No route goes above High. `maxEffort` in `data/models.json` sets that limit, and `models` stops
with an error when a route asks for more. On 2026-12-22 Opus 5.6 Extra High cost 42% more than High
on CursorBench and scored 60.9 against 61. Raise the limit only when the author decides to.
Check the new routes and warnings before updating projects.

When the newest release cannot be found, name it yourself. The release is the folder date under
`https://livebench.ai/data/`:

```bash
cd ~/Dev/skills &&
node bin/cli.mjs models --release 20261216
```

Two numbers are still entered by hand, because their sources are web pages with no data file:

- **BenchLM instruction following** goes in `instructionFollowing` under `routing.models`.
- **The weekly allowance** goes in `weeklyApiDollars` under `routing.tools`. Prefer a figure measured
  from your own session logs, and use Wokey's until you have one.

After you enter them, set the date in `routing.handEntered`. `models` warns when either date is
more than 60 days old. New supported versions compete when both sources match the exact version.
Check warnings for missing rows and supply instruction-following scores when available. When the
subscription gives the new version extra usage, enter its `allowanceScale` too. Without it, an
older version that has one looks cheaper and can win.

Check for skills no one has ruled on yet:

```bash
cd ~/Dev/skills &&
node bin/cli.mjs audit
```

It exits non-zero while anything is undecided. Add each to a profile or to `exclude` with a
reason, commit, and push before going further.

After a skill from another source joins a profile, refresh the description sizes the session
cost measure reads. The session cost test fails with this command's name until you do:

```bash
cd ~/Dev/skills &&
node bin/cli.mjs descriptions
```

Update every consumer repository. List them once in `skills-consumers` in the data folder
(`$SKILLS_DATA_DIR`, or `~/.ai`). Write one `path:profile` per line, such as `/srv/code/shop:web`.
Then run:

```bash
cd ~/Dev/skills &&
node bin/cli.mjs update --all
```

`update --all` runs `update --profile <profile>` in each listed folder, one project at a time.
It skips blank lines. A path may hold a colon, because the profile is what follows the last colon.

It reads the whole list before it changes any project. It stops and names the line when a line:

- has no colon, or has an empty path or an empty profile;
- has a path that is not absolute;
- names a profile that `skills.json` does not define;
- gives a path that an earlier line already gave. Paths that differ only in slashes, `.` or `..`
  count as the same. A link, or a change in capital letters, makes a different path.

It also stops when `skills-consumers` is missing or lists no projects.

A project that fails, or whose folder is missing, does not stop the others. At the end the
command prints one `pass` or `fail` line for each path. When any project failed, the command
ends with a non-zero exit code, which a script reads as an error.

It accepts no `--profile`, `--agents` or `--local`. Each line gives its own profile, and
`update --all` passes no other option. To use one of those options, run `update` in that project.

It only updates. A project with no `skills-lock.json` has no skills installed yet, so
`update --all` does not run there. It shows `fail` with `skip: no skills-lock.json, run init`,
and the command ends with a non-zero exit code. Run `init` there first, as the setup steps below
show.

The skills installer can skip a skill and still report success, for example when the skill's
`SKILL.md` has frontmatter that YAML cannot read. The project then keeps its old copy. `update`
reads what the installer prints. When the skipped skill is one of your own, from the `mine`
source in `skills.json`, `update` names the skill and the reason and exits non-zero, so
`update --all` shows that project as `fail`. A skipped third-party skill only prints a warning.

Update the user-level skills, which the wrapper does not cover:

```bash
npx -y skills@latest update -g -y
```

Commit each consumer once its own gate passes, from the consumer's root:

```bash
git add skills-lock.json .agents/skills .agents/overwrites .claude/skills .claude/settings.json AGENTS.md &&
git commit -m "Update agent skills"
```

When the installer also linked skills into another agent's folder, such as `.grok/skills`, add that folder to the `git add` line.

## Setting up another machine

A new machine needs three things: this repository, its own list of projects, and one run over
that list. Each project's overwrites, its own edits to the installed skills, come with it,
because the project commits `.agents/overwrites/`. "Things that bite" below explains them.

Clone this repository, or pull it when it is already there:

```bash
if [ ! -d ~/Dev/skills ]; then git clone https://github.com/mjeightyfive/skills.git ~/Dev/skills; fi &&
git -C ~/Dev/skills pull --ff-only
```

List the machine's projects in `skills-consumers`, one `path:profile` per line:

```bash
mkdir -p "${SKILLS_DATA_DIR:-$HOME/.ai}" &&
printf '%s\n' '/path/to/project-a:cli' '/path/to/project-b:web' > "${SKILLS_DATA_DIR:-$HOME/.ai}/skills-consumers"
```

Install or update every project. A project with a `skills-lock.json` gets `update`, and a
project without one gets `init`. Both apply the project's overwrites. When the project has no
`.agents/overwrites/` folder, both first copy the seed into it: a starter overwrite from
`template/overwrites/`. The `|| [ -n "$line" ]` part reads a last
line that has no line break. The loop skips blank lines, and it splits each line at its last
colon, as `update --all` does, so a path may hold a colon.

```bash
while IFS= read -r line || [ -n "$line" ]; do
  if [ -z "$line" ]; then continue; fi
  dir=${line%:*}
  profile=${line##*:}
  if [ -f "$dir/skills-lock.json" ]; then step=update; else step=init; fi
  (cd "$dir" && node ~/Dev/skills/bin/cli.mjs "$step" --profile "$profile")
done < "${SKILLS_DATA_DIR:-$HOME/.ai}/skills-consumers"
```

Then commit each project as the runbook above says.

The same steps work as a prompt for an agent on the new machine:

> Set up my agent skills on this machine. If ~/Dev/skills is missing, clone
> https://github.com/mjeightyfive/skills.git there; otherwise pull it. You may run that git
> clone and git pull yourself. If ~/.ai/skills-consumers is missing, ask me which projects and
> profiles to list, and write it as one path:profile per line. In each listed project, run
> `node ~/Dev/skills/bin/cli.mjs update --profile <profile>`, or `init` instead of `update` when
> the project has no skills-lock.json. Leave each project's .agents/overwrites as it is. Report
> each project's result and any overwrite warning. Do not commit or push; print the commit
> command for each project.

## Checking the usage log

The usage log is `<data>/usage-calibration.jsonl`, where `<data>` is `$SKILLS_DATA_DIR`, or
`~/.ai` when that is unset or empty. Its format is CALIBRATION ROWS in
`skills/scope/references/estimates.md`: an estimate row appended before a stage starts and
a result row appended at its boundary, joined by `id`. Every command takes `--file <path>` to use
another log.

```bash
cd ~/Dev/skills &&
node bin/cli.mjs calibration
```

`calibration` only reads the log. It prints rows, legacy rows (no `kind`), estimates, results,
samples, samples in ratios, time samples, orphans and errors, then the ratio of actual to likely
estimate for every tool, model and plan with three samples in ratios. A row with an unknown key,
a missing key, a wrong type, `est_pct` or `est_min` out of order, or a `covers` id no estimate has
is printed with its line number, and the command exits non-zero. An estimate older than seven
days that no result covers is printed as an orphan, without failing. Legacy rows never fail it.
Fix a bad row by hand; nothing rewrites the log.

The checker computes each actual as `window_pct_after - window_pct_before`, summed over the
estimates a result covers. A change of 0 and a result with `shared_account: true` are samples
kept out of ratios; `after < before` is a reset and not a sample. A numeric `duration_min` is a
time sample against the summed likely `est_min`.

```bash
node bin/cli.mjs calibration add estimate --json '<row>'
node bin/cli.mjs calibration add result --json '<row>'
```

`calibration add` is the only write. It fills in `kind`, `date` and, for an estimate, `id`
(`<repo>-<yyyymmdd>-<task>-<n>`, unique in the file), checks the row against the whole log,
appends one line and prints the id. A result's `covers` must name estimates already in the log. A
refused row leaves the file byte-identical. In a project with scope installed, run the same
commands using `node .agents/skills/scope/scripts/calibration.mjs <command>`.

```bash
node bin/cli.mjs calibration advise --tool '<tool>' --model '<model>' --plan '<plan>'
```

`calibration advise` prints two lines: how to scale usage estimates for that tool, model and
plan, and how to scale run-time estimates for that tool and model. Each needs three samples and
otherwise says to estimate as a guess. Usage for a plan with published multiples (Pro, Max 5x,
Max 20x) converts samples from the other such plans when its own are too few, and is marked
scaled.

## Redrawing the tokens chart

`docs/diagrams/tokens.svg` is drawn from `docs/diagrams/tokens.json`, which gives each bar's
rule and, for every sample, the usage-log line, its share of the window and why it belongs.
Edit the data, then redraw the chart and confirm every sample against the log (read-only):

```bash
cd ~/Dev/skills &&
node bin/tokens-chart.mjs &&
node bin/tokens-chart.mjs --check-log
```

`npm test` fails while the SVG and its data disagree. The published note that shows the chart
keeps a copy, and a test in that repository fails while its copy differs from this one. Copy
it over after redrawing.

## Why does update label the audits of my own skills?

skills.sh does not scan a skill again when it changes, so `update` shows each audit of your own
skills with its scan date and the date of the skill's last change. Without this, the skills CLI
would keep warning about text that was removed days ago.

`update` first updates the skills from the `mine` source in `skills.json` with
`npx skills update --source <repo> --bypass-audit`, then runs the plain `npx skills update` for
every other source. Skills from other authors keep the skills CLI's normal audit. For each of
your skills that changed, `update` then prints one line per flagged audit, under the heading
"Audits of your own skills":

- **out of date** — the scan is older than the version now installed. The finding may already
  be fixed. skills.sh shows the new result only after it scans again.
- **current** — the scan is newer than the last commit that changed the skill, so the finding
  most likely applies to the text installed now. Read the review page the line links to. The
  date is the commit's own date, not the date its pull request was merged, so a scan made
  between the two is also labelled current.
- **unknown** — GitHub did not say when the skill last changed, often because of its rate limit
  for requests without a token. Run `gh auth login`, or set `GITHUB_TOKEN`. A skill at the root
  of its repository is always unknown, because it has no folder of its own to date.

The word after the provider is what flagged the audit: the risk level, such as `medium`, the
number of alerts, or the status.

A skill that did not change gets no line, as before. When skills.sh cannot be reached, or
`DISABLE_TELEMETRY` or `DO_NOT_TRACK` is set, there are no lines at all: look at the skill's page
on skills.sh instead. The lines take at most about ten seconds. When skills.sh or GitHub is slower
than that, a line is marked unknown or left out, and `update` goes on.

## Things that bite

**`update` keeps the profile `AGENTS.md` records.** Without `--profile`, it reads the profile
named in the generated block (``Profile `cli`.``). When the block names none and the
repository has a `skills-lock.json`, it stops and asks for `--profile` rather than install the
web set. Pass `--profile` to move a repository to another profile.

**`update` matches the profile.** It installs missing skills and removes skills from sources
listed in `skills.json` when the profile omits them. It prints each removal and the reason.
Skills from unlisted sources stay.

**`update` keeps rarely needed skills out of Claude Code's skill list.** It writes each skill
that `userInvoked` in `skills.json` marks into `.claude/settings.json`, under the Claude Code
setting `skillOverrides`. It also removes that value from a skill the manifest names that is no
longer marked, or that the profile does not install. Other entries the project wrote stay, but
a marked skill always ends up hidden.
Cursor and Codex do not read that setting, so they still list these skills.
[How the set is put together](manifest.md) gives the full rule, and explains why it is a setting
and not an edit to the skill.

**`update` adds the template's new permission rules to `.claude/settings.json`.** A rule added to
`template/claude/settings.json` under `permissions.deny`, `permissions.ask` or
`sandbox.filesystem.denyWrite` is appended to the project's list when that list lacks it, and
`update` prints one line with the counts. It never removes or moves an entry the project wrote,
and it keeps every other key. A permission rule the project already lists, as the same text,
under another of `allow`, `ask` or `deny` stays where the project put it, and `update` prints a
line for it. So does a `denyWrite` path the project lists under `sandbox.filesystem.allowWrite`.
A rule that only overlaps, such as an allowed `Bash(git commit -m:*)` next to the template's
denied `Bash(git commit:*)`, is not detected, and the deny wins. The template's `allow` list is
not merged, because adding to it would loosen the project. A rule renamed in the template
arrives as a new entry; the old one stays until you remove it. The file is rewritten as
two-space JSON only when an entry is added. When the file is not valid JSON or holds no object,
`update` prints an error, writes nothing and exits non-zero. `update` creates no file for these
rules: `init` seeds a missing one whole. When `update` creates the file to write
`skillOverrides`, it adds the rules to that new file in the same run, but not the template's
`allow` list. The Cursor rules file is still copied once and never merged.

**A project keeps its own changes to installed skills in `.agents/overwrites/`.** Every
`update` replaces `.agents/skills/`, so an edit made there by hand is lost. A project keeps one
file per skill instead, `.agents/overwrites/<skill>/OVERWRITES.md`. `init` and `update` apply it
to `.agents/skills/<skill>/` after the skills are installed, and print one line for each
overwrite they apply. A second run changes nothing. Commit the folder with the rest of the
project.

**Each overwrite is one section of that file.** The section starts with `## <id>`, in lower-case
letters, digits and hyphens. A `Why:` line says why the project wants the change, and a `File:`
line gives the path inside the skill folder. Then a `Find:` line is followed by the published
text, and a `Replace:` line by the new text, each in a block fenced with `~~~`. An overwrite that
adds a whole file has one `Add:` block instead. Text before the first section is a note.

```markdown
## plan-wording

Why: this project wants its own wording in the plan template.
File: `references/plan-template.md`

Find:

~~~
the published text, exactly as it appears once in the file
~~~

Replace:

~~~
the text this project wants instead
~~~
```

A `File:` path that leaves the skill folder, directly or through a link, is refused. When a
published passage changes so that a `Find` text is missing or appears twice, or an overwrite
cannot be applied for another reason, `update` prints one warning line that names the skill and
the overwrite, applies the rest and exits 1. So `update --all` shows that project as `fail`
until the overwrite is fixed. A skill that `skills-lock.json` does not list is
left alone, because it may be the project's own. So is a skill folder that links outside
`.agents/skills/`, such as into a skills checkout, and a skills checkout gets no seed. This
repository's own sessions therefore run the published text. A plain `npx skills update` installs
the published text again, so the overwrites are gone until the next `update`, and
`npx skills list` shows the overwritten skills as modified.

**One overwrite arrives once, as a seed.** When a project has no `.agents/overwrites/` folder,
`init` and `update` copy `template/overwrites/` there. It holds one overwrite for `improve`:
the plan template's wording that names the usage log. From then on the folder belongs to the project, and `update` never adds to
it, changes it or removes it. So a seed changed in this repository does not reach a project that
already has the folder. Keep the file even when it holds no sections, because a project with no
folder at all gets the seed again. `node --test test/overwrites.test.mjs` in this repository
fails when the seed's `Find` text is no longer published.

**Deleting an overwrite does not undo it.** `update` stops applying a section you delete, but
the installed skill keeps the changed text, and `bundle` copies that installed text. To get the
published text back, remove the skill and run `update`, which installs it again because the
profile still lists it:

```bash
npx -y skills@latest remove improve -y &&
node ~/Dev/skills/bin/cli.mjs update
```

**`skills-setup bundle <skill>` writes a ZIP for the chat app.** The chat app installs a skill
from an uploaded ZIP file, not from `.agents/skills/`. Run in a project, `bundle` copies the
installed `.agents/skills/<skill>/`, applies that project's overwrites to the copy, and writes
`<skill>.zip` with the skill folder at its top. The installed skill is left alone. The ZIP goes
to the system temp folder, or to `--out <dir>`, and the command prints its path. Upload it in
the chat app under **Settings > Capabilities**. `bundle` needs the system `zip` command. It
refuses a skill folder that holds a link, because the link would carry the files it points to
into the ZIP. When an overwrite fails, `bundle` writes no ZIP and exits 1, so a skill without
the project's changes is never uploaded.

```bash
node ~/Dev/skills/bin/cli.mjs bundle improve
```

**Named policy sections regenerate the same way, except they will not overwrite a local edit.**
A section whose text is still what the CLI last wrote is replaced from `template/AGENTS.md`. A
section the author has edited is left alone; if the template also moved, `update` exits
non-zero and prints a conflict. That is how a new heading such as Proposing work reaches a
repo that already had `AGENTS.md`, without silently clobbering Non-negotiable.

**Use the local checkout, not `npx github:`.** npx caches GitHub specs, so right after you push
a manifest change the npx form can still serve the old one. `node ~/Dev/skills/bin/cli.mjs` reads
the working copy. The npx form is for machines without the checkout — pull first if you push
from more than one machine.

**The consumer list lives in `skills-consumers`, not in the manifest.** Adding a project means
adding a line there. If that list grows past a handful, move it into `skills.json` and read it back.

**A skill is addressed by its declared `name:`, not its directory.** Four Vercel skills declare a
`vercel-` prefix, mapped under `installNames` in the manifest. A silent partial install — fewer
skills than the profile lists, reported as success — is this. Compare
`ls .agents/skills | wc -l` against `node bin/cli.mjs list --profile <name>`.

## What changes when a new model comes out?

1. Run `node bin/cli.mjs models`. The new version competes once both sources have scored it.
2. Read the printed changes. Each line shows the old and new model, effort, score and weekly share.
3. Keep the effort limit at High, even when the new model offers a higher setting.
4. Leave short promotions out of `weeklyApiDollars`. The tables must hold after the promotion ends.

## What changes when a subscription changes?

1. In `data/models.json`, change `subscription` and `weeklyApiDollars` for that tool. The plan
   that `routing.plan` names keeps the values for the next change.
2. In `subscriptions.json` in the data folder, change the plan for the same tool.
3. Run `node bin/cli.mjs models --offline`, then the tests.
4. After the first full week, measure the plan. Add up the tokens in the session logs at API
   prices, then divide by the share of the week the tool reports. Enter that number.
