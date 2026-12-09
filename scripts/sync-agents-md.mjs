// Sync this repository's AGENTS.md with template/AGENTS.md and the routing block, without the
// network. `update` does the same in a consumer project but runs `npx skills` first.
//
//   node scripts/sync-agents-md.mjs           write the synced AGENTS.md
//   node scripts/sync-agents-md.mjs --check   write nothing; exit 1 when AGENTS.md is out of sync
//
// Any conflict exits 1 without writing.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePolicySections, syncAgentsMd } from '../bin/agents-md.mjs';
import { recordedProfile, routingBlock } from '../bin/cli.mjs';

const templatePath = fileURLToPath(new URL('../template/AGENTS.md', import.meta.url));
const agentsPath = fileURLToPath(new URL('../AGENTS.md', import.meta.url));
const checkOnly = process.argv.includes('--check');

const templateText = readFileSync(templatePath, 'utf8');
const agentsText = readFileSync(agentsPath, 'utf8');
const { body, notes, conflicts } = syncAgentsMd(agentsText, {
  sections: parsePolicySections(templateText),
  routing: routingBlock(recordedProfile(agentsText) ?? 'core'),
});

for (const note of notes) console.log(`AGENTS.md ${note}`);
for (const conflict of conflicts) console.log(`conflict: AGENTS.md ${conflict}`);

if (conflicts.length) {
  console.log('Not written: resolve the conflicts first.');
  process.exitCode = 1;
} else if (body === agentsText) {
  console.log('AGENTS.md is in sync with the template.');
} else if (checkOnly) {
  console.log('AGENTS.md is out of sync with the template. Run node scripts/sync-agents-md.mjs to write it.');
  process.exitCode = 1;
} else {
  writeFileSync(agentsPath, body);
  console.log('AGENTS.md written.');
}
