import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePolicySections, syncAgentsMd } from '../bin/agents-md.mjs';
import { DESCRIPTIONS_FILE, resolveProfile, routingBlock, skillEntry, userInvokedRefs } from '../bin/cli.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../skills.json'));

// Measured on 2026-12-07: Claude Code's context report put 26,345 characters of instruction files at 8,719 tokens.
const CHARS_PER_TOKEN = 3;
// Claude Code cuts each entry of its skill list at this many characters.
const ENTRY_CAP = 1536;
const tokens = (chars) => Math.round(chars / CHARS_PER_TOKEN);

const defaults = {
  template: () => read('../template/AGENTS.md'),
  snapshot: () => JSON.parse(read(`../${DESCRIPTIONS_FILE}`)).skills,
  readSkill: (name) => read(`../skills/${name}/SKILL.md`),
};

/** The skill-list entry of one skill: its own SKILL.md for this repo's skills, the snapshot for the rest. */
function entry(ref, { snapshot, readSkill }) {
  const [source, name] = ref.split('/');
  if (source === 'mine') return skillEntry(readSkill(name));
  const found = snapshot[ref];
  if (!found) {
    throw new Error(`${ref} is not in ${DESCRIPTIONS_FILE}. Refresh the snapshot with \`skills-setup descriptions\`.`);
  }
  return found;
}

/**
 * Tokens a profile adds to every request in Claude Code: the AGENTS.md a new project
 * receives, its routing block, and the skill-list entry of each skill the model may invoke.
 * A skill the manifest marks user-invoked is hidden through `skillOverrides`, so it adds nothing.
 */
export function sessionCost(profile, options = {}) {
  const template = options.template ?? defaults.template();
  const snapshot = options.snapshot ?? defaults.snapshot();
  const readSkill = options.readSkill ?? defaults.readSkill;
  const userInvoked = new Set(options.userInvoked ?? userInvokedRefs());

  const refs = resolveProfile(profile);
  const routing = routingBlock(profile);
  const { body } = syncAgentsMd(template, { sections: parsePolicySections(template), routing });
  const listed = [...new Set([...refs, ...(manifest.global?.skills ?? [])])]
    .filter((ref) => !userInvoked.has(ref))
    .map((ref) => entry(ref, { snapshot, readSkill }))
    .filter(({ invocable }) => invocable);

  const agentsMd = tokens(body.length - routing.length);
  const routingTokens = tokens(routing.length);
  const descriptions = tokens(listed.reduce((sum, { chars }) => sum + Math.min(chars, ENTRY_CAP), 0));
  return {
    agentsMd,
    routing: routingTokens,
    descriptions,
    skills: refs.length,
    listed: listed.length,
    total: agentsMd + routingTokens + descriptions,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const profile of Object.keys(manifest.profiles)) {
    const { agentsMd, routing, descriptions, skills, listed, total } = sessionCost(profile);
    console.log(`${profile}: ${total} tokens (${agentsMd} AGENTS.md, ${routing} routing, ${descriptions} descriptions; ${skills} skills, ${listed} listed)`);
  }
}
