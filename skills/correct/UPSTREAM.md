Vendored from https://github.com/cursor/plugins/tree/main/pstack/skills/correct at 398a4386fc82 (MIT, Lauren Tan).
The rest of pstack is not installed; skills.json records why.

Local changes:

- One diff per mistake class with the commit commands printed, instead of one commit each.
- The rule table lives outside the generated blocks of `AGENTS.md`.
- A rule is added only after the same correction comes twice, or when the author asks, instead of after every correction.
- The reply uses the repository's report headings.
