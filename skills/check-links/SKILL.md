---
name: check-links
description: "Check links in your own output without a browser. Use before handing over anything with links, when asked to open or verify a link, or when the in-app browser is off."
---

# Check links

A link you hand over must open, and the page must say what you claim. You do not need a browser
to check that. One script checks every link in a file and prints one line per link, which costs
far fewer tokens than reading the pages.

Never tell the author that a link could not be opened because the browser is missing. Run this
skill first. Do not ask to turn the in-app browser back on to check links: this skill exists so
that it can stay off.

## How do I check that the links work?

Run the script on the files you wrote, or on the URLs from a chat reply, and read only its
output:

```bash
node "<this skill's folder>/scripts/check-links.mjs" notes/plan.md
```

```bash
node "<this skill's folder>/scripts/check-links.mjs" https://example.com/a https://example.com/b
```

Each line starts with one of these words:

- `ok`: the page loaded.
- `broken`: the page is missing (404), the server failed, or no server answered. Fix or remove
  the link before you hand it over.
- `moved`: the link sends the reader to the site's home page, so the page itself has probably
  gone. Find its new address.
- `sign-in`: the page needs an account. The script guesses this from a 401 answer or from a
  redirect to a login address, so treat it as a strong hint. See the section on links the script
  cannot open.
- `blocked`: the site refuses automated requests (403 or 429). Ask the web-fetch agent, or
  `WebFetch`, once. If that fails too, the link is not verified.

The script exits with 1 when a link is broken, or when `--expect` words are missing or could not
be checked. It exits with 2 when the command itself is wrong. So a check that runs it can fail.

## How do I check that a page says what I claim?

Add `--expect` with a few words the page must hold, such as a price, a date or a setting name:

```bash
node "<this skill's folder>/scripts/check-links.mjs" https://example.com/pricing --expect "per month"
```

The script prints `found` with the text around the words, or `missing`. It prints `not checked`
when it could not read the page, for example because the link is not `ok` or the file is not
text. Pick words that would be wrong if your claim were wrong; a word on every page proves
nothing.

When the words are missing and the script says the page has little text, a script in the page
probably builds its text. Ask the web-fetch agent one narrow question about the page instead, such as
"what is the monthly price on this page?". Never ask it to summarise the whole page.

## What do I do with links the script cannot open?

- A claude.ai artifact link: read it with the artifact tools, such as `read_artifact`.
- A github.com link marked `broken` may be private, because GitHub answers 404 to anyone signed
  out. Check it with `gh` before you call it broken.
- Any other `sign-in` page, such as a shared document or a ticket: use a connector for that
  service if one is loaded. Otherwise the link is not verified.

## What do I tell the author?

Say how the links were checked, in one line, such as "Checked 12 links: 11 ok, 1 behind a
sign-in". Then list each link that is not verified, by its full URL, so the author can open it.
Never call a link checked when the script marked it `sign-in` or `blocked`.
