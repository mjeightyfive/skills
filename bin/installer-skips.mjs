// The skills installer can skip a skill and still exit 0: a SKILL.md whose frontmatter YAML
// cannot parse is printed as `[SKILLS_SKILL_SKIPPED] ⚠ Skipped <path>/SKILL.md — <reason>`, and the
// installer may then say the skill appears "deleted upstream". The project keeps its old copy.
// `update` reads the installer's output with this module, so a skip of an own skill fails it.
import { basename, dirname } from 'node:path';
import { isOwnSource } from './stale-audits.mjs';

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const MARKER = /SKILLS_SKILL_SKIPPED\]?\s*(?:⚠\s*)?(?:Skipped:?\s+)?(.*)$/;
const PATH_AND_REASON = /^(.+?SKILL\.md|.+?)\s+[—–-]+\s+(.*)$/i;
const DELETED = /skills from (\S+?) appear to have been deleted upstream/i;
const BULLET = /^\s*[•*-]\s+(\S+)\s*$/;

/** The skill a skipped path names: the folder that holds SKILL.md, or the last part of the path. */
function skillName(path) {
  const clean = path.replace(/[\\/]+$/, '');
  return /(^|[\\/])SKILL\.md$/i.test(clean) ? basename(dirname(clean)) : basename(clean);
}

/**
 * Every skill the installer's output says it skipped or found deleted upstream, as
 * { name, reason, repo }. `repo` is the source the line names, or null when it names none.
 */
export function findSkips(output) {
  const found = [];
  let deletedRepo = null;
  for (const raw of output.replace(ANSI, '').split(/\r?\n|\r/)) {
    const marker = raw.match(MARKER);
    if (marker) {
      // A line with the marker but no " — reason" part still counts, with the whole rest as its path.
      const rest = marker[1].trim();
      const [, path, reason] = rest.match(PATH_AND_REASON) ?? [null, rest, 'no reason given'];
      found.push({ name: skillName(path.trim()) || '(unnamed)', reason: reason.trim() || 'no reason given', repo: null });
      deletedRepo = null;
      continue;
    }
    const deleted = raw.match(DELETED);
    if (deleted) {
      deletedRepo = deleted[1].replace(/[.:]+$/, '');
      continue;
    }
    const bullet = deletedRepo && raw.match(BULLET);
    if (bullet) {
      found.push({ name: bullet[1], reason: `appears deleted upstream in ${deletedRepo}`, repo: deletedRepo });
    } else if (raw.trim()) {
      deletedRepo = null;
    }
  }
  return found;
}

/**
 * Splits skips into the author's own and third-party ones, each name once. A skip belongs to the
 * own source when the line names that source, or when it names no source and the lock records
 * the skill under it. Lock keys are unique, so a name cannot belong to two sources in one project.
 */
export function classifySkips(skips, { lock, ownRepo }) {
  const own = new Map();
  const other = new Map();
  for (const skip of skips) {
    const isOwn = skip.repo
      ? isOwnSource({ source: skip.repo, sourceType: 'github' }, ownRepo)
      : isOwnSource(lock[skip.name], ownRepo);
    const into = isOwn ? own : other;
    if (!into.has(skip.name)) into.set(skip.name, skip);
  }
  for (const name of own.keys()) other.delete(name);
  return { own: [...own.values()], other: [...other.values()] };
}
