import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePolicySections } from '../bin/agents-md.mjs';
import { resolveProfile, routingBlock } from '../bin/cli.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../skills.json'));
const policyText = parsePolicySections(read('../template/AGENTS.md'))
  .map(({ inner }) => inner).join('\n');
const tokens = (text) => Math.round(text.length / 4);

function skillMetadata(skill) {
  const frontMatter = read(`../skills/${skill}/SKILL.md`).split(/^---\s*$/m)[1];
  return [...frontMatter.matchAll(/^(?:name|description):[ \t]*(.*(?:\n[ \t]+.*)*)/gm)]
    .map(([, value]) => value.trim().replace(/^(["'])(.*)\1$/s, '$2'))
    .join('\n');
}

export function sessionCost(profile) {
  const refs = resolveProfile(profile);
  const metadata = refs.filter((ref) => ref.startsWith('mine/'))
    .map((ref) => skillMetadata(ref.split('/')[1])).join('\n');
  const policy = tokens(policyText);
  const routing = tokens(routingBlock(profile));
  const descriptions = tokens(metadata);
  return { policy, routing, descriptions, skills: refs.length, total: policy + routing + descriptions };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const profile of Object.keys(manifest.profiles)) {
    const { policy, routing, descriptions, skills, total } = sessionCost(profile);
    console.log(`${profile}: ${total} tokens (${policy} policy, ${routing} routing, ${descriptions} descriptions; ${skills} skills)`);
  }
}
