# How the set is put together

Three kinds of skill, three mechanisms:

1. **Mine** live in [`skills/`](../skills/) — forks I patched, and skills I wrote. A fork carries
   an `UPSTREAM.md` saying what it came from and what I changed, so the patch is never
   mistaken for the original.
2. **Everyone else's** stay at their source. [`skills.json`](../skills.json) records which ones,
   and `skills update` pulls newer content from upstream. Nothing is mirrored into this repo,
   so nothing here goes stale.
3. **Policy** is not a skill at all. Skills load conditionally on a description match, so a
   rule that must hold on every turn cannot be one. Policy lives in
   [`template/`](../template/) — `AGENTS.md` for the prose, and the per-agent config that
   actually enforces it. Marked sections in that file sync on `update`; unmarked prose is
   seed-only. The deny, ask and sandbox write rules in `claude/settings.json` are added to a
   project's existing file on `init` and `update`. See [agents.md](agents.md) and
   [updating.md](updating.md).

## The manifest is the decision

[`skills.json`](../skills.json) is the whole system. It records the source of every skill, which
profile installs it, and — for everything not installed — why not.

When two skills compete for the same trigger, precedence runs mine, then Vercel, then everyone
else — and within that bottom tier, one owner per domain: the motion skills own motion, the
interface skills own static interface, and the coding guidelines own coding behaviour. Policy beats precedence:
`deploy-to-vercel` is tier 2 and still excluded, because it instructs the agent to run
`git commit` and `git push`.

Skills with `disable-model-invocation: true` never compete, because the model cannot fire them
— only you can, by name. That is why `prototype` and `variant` both stay despite doing the same
job, and it is why `improve` was patched to add the flag: without it, its prose narrowing was
advisory and it collided with `improve-animations`.

## How is a skill installed but kept out of every request?

`userInvoked` in [`skills.json`](../skills.json) marks it, with a reason. Every skill the model
may invoke puts its name and description into every request, and some skills from other sources
are needed only now and then. A marked skill is still installed, and it still runs when someone
types its name, but Claude Code leaves it out of the skill list it loads.

`init` and `update` write each marked skill into the project's `.claude/settings.json`. It goes
under `skillOverrides`, a Claude Code setting that says how each skill is shown to the model. The
value is `user-invocable-only`, and the key is the name the skill installs as.

The manifest owns that one value for every skill it declares, that is, every skill a profile, the
`exclude` list or the global list names. So `update` also removes the value from a declared skill
that is no longer marked, or that this project's profile does not install. Two kinds of entry
stay. The first is `off` on a marked skill, which also hides the skill from the menu of commands.
The second is any other entry for a skill that is not marked, or not declared at all.

To hide a declared skill in one project only, set it in `.claude/settings.local.json`. Claude
Code's own skills menu saves its choices there, and Claude Code combines that file with
`.claude/settings.json`.

The setting lives outside the skill folder on purpose. `npx skills update` replaces a skill's
folder whenever upstream changes it, so an edit to the installed `SKILL.md` would be lost
without warning. Until then, `npx skills list` reports the edited skill as modified. A deny rule
such as `Skill(name)` does not help either: it blocks the call, but the description stays in
the list.

Cursor and Codex do not read `skillOverrides`, so they still list these skills. Own skills do
not need the field: they set `disable-model-invocation: true` in their own `SKILL.md`.
