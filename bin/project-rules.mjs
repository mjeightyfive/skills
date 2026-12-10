import { existsSync, lstatSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { POLICY_BEGIN, POLICY_END, ROUTING_BEGIN, ROUTING_END } from './agents-md.mjs';

// Measured on 2026-12-07: Claude Code's context report put 26,345 characters of instruction files at 8,719 tokens.
export const CHARS_PER_TOKEN = 3;
export const tokens = (chars) => Math.round(chars / CHARS_PER_TOKEN);

/** Tokens of a project's own rules above which `update` warns. */
export const PROJECT_RULES_BUDGET = 3000;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Built from POLICY_BEGIN, so the markers' text lives only in agents-md.mjs.
const [BEGIN_HEAD, BEGIN_TAIL] = POLICY_BEGIN('\0').split('\0');
const POLICY_BEGIN_RE = new RegExp(
  `${escapeRe(BEGIN_HEAD)}([a-z0-9-]+)${escapeRe(BEGIN_TAIL)}(?:\\s+hash="[a-f0-9]+")? -->`,
  'g',
);

/** Remove the routing block and every policy section, markers included. */
function withoutGeneratedBlocks(text) {
  let out = text;
  const routingStart = out.indexOf(ROUTING_BEGIN);
  const routingEnd = routingStart === -1 ? -1 : out.indexOf(ROUTING_END, routingStart);
  if (routingEnd !== -1) {
    out = out.slice(0, routingStart) + out.slice(routingEnd + ROUTING_END.length);
  }
  let result = '';
  let from = 0;
  POLICY_BEGIN_RE.lastIndex = 0;
  let m;
  while ((m = POLICY_BEGIN_RE.exec(out))) {
    const end = out.indexOf(POLICY_END(m[1]), POLICY_BEGIN_RE.lastIndex);
    if (end === -1) continue;
    result += out.slice(from, m.index);
    from = end + POLICY_END(m[1]).length;
    POLICY_BEGIN_RE.lastIndex = from;
  }
  return result + out.slice(from);
}

/** True when CLAUDE.md is a symlink to AGENTS.md, the same test as warnClaudeLink in cli.mjs. */
function claudeLinksAgents(path) {
  if (!lstatSync(path).isSymbolicLink()) return false;
  const target = readlinkSync(path);
  return target === 'AGENTS.md' || target.endsWith('/AGENTS.md');
}

function splitSections(file, text) {
  const sections = [];
  let heading = file;
  let lines = [];
  const flush = () => {
    const body = lines.join('\n');
    if (body.trim()) sections.push({ file, heading, tokens: tokens(body.length) });
  };
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      flush();
      heading = line.trim();
      lines = [line];
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

/** Count the tokens of a project's own rules: AGENTS.md and CLAUDE.md outside the generated blocks. Reads only. */
export function projectRules(cwd) {
  const sections = [];
  // existsSync and statSync follow symlinks, so a link to a folder or a missing file is skipped.
  const isFile = (path) => existsSync(path) && statSync(path).isFile();
  const agents = join(cwd, 'AGENTS.md');
  if (isFile(agents)) {
    const text = withoutGeneratedBlocks(readFileSync(agents, 'utf8').replace(/\r\n/g, '\n'));
    sections.push(...splitSections('AGENTS.md', text));
  }
  const claude = join(cwd, 'CLAUDE.md');
  if (isFile(claude) && !claudeLinksAgents(claude)) {
    const text = readFileSync(claude, 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((line) => line.trim() !== '@AGENTS.md')
      .join('\n');
    sections.push(...splitSections('CLAUDE.md', text));
  }
  sections.sort((a, b) => b.tokens - a.tokens);
  return { total: sections.reduce((sum, s) => sum + s.tokens, 0), sections };
}

/** The lines `rules` and `update` print: the total, and above the budget the largest sections. */
export function projectRulesReport(cwd, budget = PROJECT_RULES_BUDGET) {
  const { total, sections } = projectRules(cwd);
  const lines = [`project rules: ${total} tokens outside the generated blocks (budget ${budget})`];
  if (total > budget) {
    const largest = sections.slice(0, 3).map((s) => `${s.heading} ${s.tokens}`).join(', ');
    lines.push(`largest: ${largest}. Move rarely needed sections into a skill that loads only when called.`);
  }
  return lines;
}
