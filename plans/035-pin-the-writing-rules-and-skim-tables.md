# Plan 035: Pin the fetched writing rules, and let the skim check read tables and CRLF files

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 2a7341a..HEAD -- skills/plain-english/SKILL.md skills/plain-english/UPSTREAM.md skills/plain-english/scripts/skim.mjs test/skim.test.mjs`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Tier and model**: Standard — plan: Opus 5.5 High (Claude Code) · execute: gpt-6.2-sol Medium (Codex) · Opus 5.5 Medium (Claude Code, when Plus runs out)
- **Estimate**: execute 1 / 3 / 5 % of the Max 5x window on Opus 5.5 Medium (guess). In Codex on Plus: unknown, no rows. Run time 20 to 50 min (a 50 min to 2 h guess scaled by 0.42, the measured time factor from plan 026).
- **Risk**: LOW — one URL, one script, its tests.
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `2a7341a`, 2026-12-09

## Why this matters

`/plain-english` reviews every page, plan and report an agent writes, and two of its checks miss
what they exist to catch. Its review fetches a third-party rules file from the `main` branch every
time, so the rules can change under the overrides written against commit `11483f8b60f3`, and two
reviews a day apart can disagree. Its skim script, which flags long first sentences and regional
words, skips every table row before scanning it, and it misses the front matter of a file saved
with Windows line endings. Plans and reports in this repository carry much of their text in
tables.

This compounds on long tasks, which write many plans, handoffs and reports, each reviewed against
rules that may have moved and checked by a script that skips their tables.

## Current state

- `skills/plain-english/SKILL.md:113-116` (Review, step 3):

  ```
  3. Fetch Vercel's rules before each review, from
     `https://raw.githubusercontent.com/vercel-labs/writing-guidelines/main/command.md`, and
     check the files against every rule in them, with the repository's `docs/writing.md` on top.
     When the fetch fails, skip this step and say so in the report.
  ```

- `skills/plain-english/UPSTREAM.md:2`: "It fetches the rules from
  https://github.com/vercel-labs/writing-guidelines (MIT, Vercel), whose `command.md` was at
  11483f8b60f3 when the job moved." Its "Local changes" list records each change to the Review
  section.
- `skills/plain-english/scripts/skim.mjs`, in `skim(text, file)`: front matter is read only when
  `lines[0] === '---'` (line 105), which is false for `'---\r'`. A table row ends at a `continue`
  before `scanWords`:

  ```js
      if (/^\s*\|/.test(raw)) {
        // A table: show it as a table rather than as a sentence.
        if (!paragraph) paragraph = { line: lineNo, text: '(table)' };
        continue;
      }

      const words = plainText(raw);
      scanWords(result, words, lineNo);
  ```

- `test/skim.test.mjs` holds the script's tests; follow its existing cases.

## Decision for the author

Record the answer here, with the date, before step 1.

**Decided by the author on 2026-12-09** (the recommended option each time):

1. The review fetches the rules at the recorded commit.

1. **Where should the review read the third-party rules from?** Step 1 waits on this.
   - **The recorded commit, fetched (recommended)** — pro: the same rules every time, with a
     one-line change. Con: still needs the network, so a sandbox without it skips step 3.
   - **A copy in `skills/plain-english/references/`, taken at that commit** — pro: works offline,
     no fetch per review. Con: a third-party file ships in the published skill and must be updated
     by hand.
   - **`main`, as today** — pro: always the newest rules. Con: rules can change under the
     overrides without anyone reading them.

If the answer is the copy, replace step 1 with: save the file at the commit as
`skills/plain-english/references/vercel-command.md` with its MIT notice, point step 3 of Review at
it, and record both in `UPSTREAM.md`. If it is `main`, skip step 1.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Narrow test | `node --test test/skim.test.mjs` | `# fail 0` |
| Gate | `node .agents/skills/drive/scripts/run-log.mjs -- npm test` | one line starting `PASS npm-test` |

## Scope

**In scope**: `skills/plain-english/SKILL.md` (step 3's URL only), `skills/plain-english/UPSTREAM.md`,
`skills/plain-english/scripts/skim.mjs`, `test/skim.test.mjs`.

**Out of scope**: copying the third-party rules into this repository, and any other Review step.

## Git workflow

- Do not create or switch branches. Do not commit, push or open a pull request.
- When finished, print the branch, commit and pull request blocks that "Reporting back" in
  `AGENTS.md` shows, with the in-scope paths you changed in `git add`.

## Steps

### Step 1: Fetch the rules from the recorded commit

Find the full 40-character commit id for `11483f8b60f3`:
`curl -s https://api.github.com/repos/vercel-labs/writing-guidelines/commits/11483f8b60f3` and read
its `"sha"` field. In `SKILL.md:114`, replace `/main/` with `/<full sha>/`. In `UPSTREAM.md`, add to
"Local changes": "Review fetches `command.md` at the recorded commit, not `main`; move the commit
only after checking the overrides against the new text."

**Verify**: `grep -c "writing-guidelines/main/" skills/plain-english/SKILL.md` → `0`;
`curl -s -o /dev/null -w "%{http_code}" <the new URL>` → `200`.

### Step 2: Scan the words in table rows

In `skim.mjs`, before the `continue` in the table branch, add
`scanWords(result, plainText(raw.replace(/\|/g, ' ')), lineNo);`. Add a test to
`test/skim.test.mjs`: a table cell holding a word from the script's regional-word list is flagged
at its line. See it fail before the change.

**Verify**: `node --test test/skim.test.mjs` → `# fail 0`; the new test fails without the line.

### Step 3: Read CRLF files

At the start of `skim(text, file)`, normalise line endings:
`const lines = text.replace(/\r\n/g, '\n').split('\n');`. Add a test: a CRLF file with front
matter has its `title` read. See it fail before the change.

**Verify**: `node --test test/skim.test.mjs` → `# fail 0`; the new test fails without the change.

### Step 4: Run skim over the plans, then the gate

Run `node skills/plain-english/scripts/skim.mjs --flags plans/*.md` and record how many flags the
table text adds; do not fix them here. Run the gate. Give a fresh agent on the Standard tier the
diff and these criteria: the URL names a fixed commit; table text is scanned for words but not
counted as a sentence; CRLF and LF files give the same result.

**Verify**: `PASS npm-test`; the review lists nothing blocking.

## Test plan

Two new cases in `test/skim.test.mjs` (table word, CRLF front matter), each seen failing first.

## Done criteria

- [ ] `grep -c "writing-guidelines/main/" skills/plain-english/SKILL.md` prints `0`
- [ ] `node --test test/skim.test.mjs` exits 0 with the two new cases
- [ ] The gate prints `PASS npm-test`, and the review lists nothing blocking
- [ ] `plans/README.md` status row updated

## STOP conditions

- The quoted lines do not match the files (drift).
- The network is unavailable for step 1: do steps 2 to 4 and list step 1 under Not verified.
- The commit's `command.md` no longer exists at the pinned URL.

## Report back

Use **Needs you**, **Changed**, **Found** and **Not verified**, as `AGENTS.md` says. Under Found,
give the flag count step 4 printed.

## Maintenance notes

- Moving the pin is a deliberate update: read the new `command.md` against the overrides in
  `SKILL.md` first.
