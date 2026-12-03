# Writing

Agents tend to write dense, abstract sentences that a reader has to read twice. This page
explains the writing style the set uses instead, which styles were considered and why most
were rejected, and where the rules live so one change reaches every repository and tool.

## What should a reader get from a glance?

A reader who reads only the title, the headings and the first sentence under each heading
should know what the piece covers and the answer to every heading. The readers are
international first: many read English as a second language, and some are not technical.

## Which styles does the set use?

Three openings, each where it fits best:

| Style | Where it fits | Shape |
|---|---|---|
| Problem first | A page's opening paragraph, and sections about something that goes wrong | What goes wrong, then the fix, then what the page covers |
| Question first | Headings in essays, explanations and the "why" parts of guides | The heading is the reader's question, and the first sentence answers it |
| Plain explanation | Any term, tool or mechanism the reader may not know | What it is in everyday words, with one example, before it is used |

Steps and reference sections keep task headings, such as "Install a profile".

Four habits support them:

- **Answer first.** The sentence under a heading answers it at once, as news writing and
  military briefings put the conclusion first.
- **Plain language.** Use common words, active voice and sentences of about 20 words, as
  government plain-language guides recommend.
- **Global English.** No idioms, no regional words such as "dearer" or "whilst", and no
  pronoun that reaches back further than the sentence before. These come from the
  global-audience sections of the large developer-documentation style guides.
- **One idea per paragraph,** with a first sentence that states it.

## Which styles were rejected, and why?

| Style | Why not |
|---|---|
| The bottom line as an order ("Make the agent run checks.") | It tells the reader what to do before saying why, and reads as bossy |
| Story first | It is slow to reach the point. A story works as evidence inside a section, not as the opening |
| Numbers first | A number means little before the reader knows what it measures. Numbers go in the second or third sentence |
| Talking to the reader as "you" | It suits docs and guides. A first-person essay keeps "I", and the repository decides |
| Example first | It is good inside a plain explanation, but the example must be the author's own, so it cannot be the default |
| Labelled news style ("Why it matters:") | It is easy to skim, but formulaic, and it reads as marketing |
| Compressed, aphoristic sentences | They pack two ideas into one sentence and need a second read |
| Clipped fragments ("Five breath holds, lying down.") | Readers of English as a second language need complete sentences |
| Strict Simplified Technical English | It is too rigid for essays. Only its sentence-length limits are borrowed |

## How does it fit Vercel's writing rules?

`vercel/writing-guidelines` fetches Vercel's rules on every review. They stay the base, and
they hold wherever `plain-english` says nothing. Where the two conflict, the style wins in two
places:

- A question in body text is allowed when the next sentence answers it.
- Imperatives are for steps only.

Everything else in Vercel's rules holds, including the one-paragraph summary at the top of a
page, a summary sentence at the start of each section, and defining terms on first use.

## Where do the rules live?

| Copy | Reaches | How it is updated |
|---|---|---|
| The Writing section of `template/AGENTS.md` | Every agent in every repository, on every turn | `update` rewrites it between its markers |
| `skills/plain-english/` | Agents drafting or reviewing a page | `update` in a repository; `global` at user level |
| A repository's `docs/writing.md` | That repository only, and it outranks both | Edited in that repository |
| Each tool's user-level rules | Chats outside any repository | Pasted by hand (see below) |

Order of precedence: the repository's `docs/writing.md`, then `plain-english`, then Vercel.

### How do I change a rule?

1. Edit the Writing section of `template/AGENTS.md` and `skills/plain-english/SKILL.md`.
2. Run `npm test`, then push.
3. Run `update` in each repository, and `global` once.
4. Paste the Writing section again wherever it is pasted at user level.

### Where is the user-level copy pasted?

The text is the body of the Writing section in `template/AGENTS.md`.

- **Claude Code:** `~/.claude/CLAUDE.md`, which every session reads.
- **Codex:** `~/.codex/AGENTS.md`.
- **Cursor:** **Settings > Rules > User Rules**.
- **Chat apps:** the app's personal preferences or custom instructions.

## How is a page checked?

`node .agents/skills/plain-english/scripts/skim.mjs <file>` prints the glance view: the title,
the summary, the opening sentence, and each heading with the sentence under it. It flags first
sentences and summary sentences over 25 words, and regional words, and exits 1 while anything is flagged. Reading its
output is the glance test.
