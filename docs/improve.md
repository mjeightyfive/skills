# Using improve

`improve` is in every profile. An expensive model audits the repo and writes plan files; a
cheaper one executes them in a later session. The advisor never edits source — the plan is
the product.

This is a patched fork of [shadcn/improve](https://github.com/shadcn/improve); its
[`UPSTREAM.md`](../skills/improve/UPSTREAM.md) lists every change. The upstream README is the
original guide; this is the subset that actually applies here. `execute` and `--issues`
are removed (diffs, never history), the default effort is `quick` not `standard`, and the skill
only fires when you name it.

`quick` / `deep` is audit coverage, not model quality. Only `/improve deep` uses the ceiling
knobs. Names below come from [models.md](models.md) and refresh with
`skills-setup models`.

<!-- skills:models:improve-runs:begin -->
| Command | What | Run as |
|---|---|---|
| `/improve` | cheap pass, hotspots, top findings (default) | Opus 5.5 High · GPT-6.3 Astra High |
| `/improve deep` | every package, every category | Opus 5.5 High · GPT-6.3 Astra Max |
| `/improve security` | one category (also: perf, tests, bugs, …) | Opus 5.5 High · GPT-6.3 Astra High |
| `/improve branch` | only what the current branch changes | Opus 5.5 High · GPT-6.3 Astra High |
| `/improve next` | feature suggestions | Opus 5.5 High · GPT-6.3 Astra High |
| `/improve plan <description>` | skip the audit, spec one thing | Opus 5.5 High · GPT-6.3 Astra High |
| `/improve review-plan <file>` | critique and tighten an existing plan | Opus 5.5 Medium · GPT-6.3 Astra Medium |
| `/improve reconcile` | refresh the backlog | Opus 5.5 Medium · GPT-6.3 Astra Medium |
<!-- skills:models:improve-runs:end -->

A written plan runs on the Mechanical row of the effort table in [agents.md](agents.md#model-and-effort).

1. **(optional) Plan mode** — `Shift+Tab` (Claude: `/plan`). Recon, questions, findings
   table. Do not **Build**, do not approve-as-implement. Claude Plan mode blocks source
   edits. Cursor's plan file is a this-session artifact, not `plans/*.md`. Skip when already
   in Agent.
2. **Write the handoff** — Agent,
   <!-- skills:models:role-high:begin -->Opus 5.5 High · GPT-6.3 Astra High<!-- skills:models:role-high:end -->.
   `/improve plan add a --json flag to the list command, matching existing output flags` —
   or, after a bare `/improve` findings table, "plan 1, 3 and 5". Leave Plan mode first; it
   blocks the writes. Skip only when this same capable session should implement after Plan
   mode.
3. **(optional) Review** —
   <!-- skills:models:role-medium:begin -->Opus 5.5 Medium · GPT-6.3 Astra Medium<!-- skills:models:role-medium:end -->.
   `/improve review-plan plans/001-json-list-flag.md`. Skip if the file already looks tight.
4. **Implement** — **new session**, Agent (not Plan mode),
   <!-- skills:models:role-mechanical:begin -->gpt-6.3-astra Low (Codex) · Haiku 5.5 (Claude Code)<!-- skills:models:role-mechanical:end -->.
   `implement plans/001-json-list-flag.md`. Plan mode here would re-plan a spec that is
   already written.
5. **(optional) Reconcile** — later, same models as review. `/improve reconcile`. Skip
   until something has landed or stuck.

A full audit is the same loop with `/improve` (or `/improve deep` / `/improve branch`) at
step 2 instead of `/improve plan`. `/improve deep` uses
<!-- skills:models:role-ceiling:begin -->Opus 5.5 High · GPT-6.3 Astra Max<!-- skills:models:role-ceiling:end -->.
`/improve branch` before a PR.

## Plans as a record

Plans are numbered, and `plans/README.md` indexes them with their status. That makes the folder
a record of past decisions: point an agent at a plan when something is unclear, rather than
explaining it again. The Working by task size section of `AGENTS.md` has agents offer a plan
for any new idea or feature, written from [`plan-template.md`](../skills/improve/references/plan-template.md),
so the record grows without running an audit.

