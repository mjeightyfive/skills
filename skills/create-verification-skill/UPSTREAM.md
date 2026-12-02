Vendored from https://github.com/cursor/plugins/tree/main/pstack/skills/create-verification-skill at 398a4386fc82 (MIT, Lauren Tan).
The rest of pstack is not installed; skills.json records why.

Local changes:

- The generated skill goes in `.agents/skills/verify-<app>/`, not `.cursor/skills/`, and is named in `AGENTS.md` outside the generated blocks, since the manifest does not know it.
- Evidence covers the widths and themes of the Verifying policy, and screenshots go in `~/.ai/screenshots/<task>/`.
- Step 5 keeps the map current in the same diff as the feature change, instead of pointing at `maintain-verification-skill`, which ships its corrections as a pull request.
