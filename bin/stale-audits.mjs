// Labels the skills.sh audits of the author's own skills with how old they are.
//
// skills.sh does not scan a skill again when it changes, so the skills CLI can warn about text
// that was removed days ago. `update` updates the author's own skills with --bypass-audit, then
// prints each flagged audit with its scan date and the date of the skill's last change.
// The flag rule, the opt-out rule and the endpoints copy skills@1.10.1 (dist/cli.mjs and
// dist/_chunks/list-state.mjs); see plans/024-mark-stale-audits-on-own-skills.md.

const AUDIT_URL = 'https://www.skills.sh/tele/audit';
const AUDIT_DETAIL_URL = 'https://skills.sh/api/v1/skills/audit';
const FLAGGED_RISKS = new Set(['medium', 'high', 'critical']);
// The keys the summary endpoint uses, and the slugs the detail endpoint and review pages use.
const PROVIDERS = [
  { key: 'ath', slug: 'agent-trust-hub', label: 'Gen Agent Trust Hub' },
  { key: 'socket', slug: 'socket', label: 'Socket' },
  { key: 'snyk', slug: 'snyk', label: 'Snyk' },
];

// The skills CLI's stripTerminalEscapes and sanitizeMetadata: text from skills.sh is printed only
// after these, so it cannot move the cursor, clear the screen or hide a link.
const CSI_RE = /\x1b\[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]/g;
const OSC_RE = /\x1b\][\s\S]*?(?:\x07|\x1b\\)/g;
const DCS_PM_APC_RE = /\x1b[P^_][\s\S]*?(?:\x1b\\)/g;
const SIMPLE_ESC_RE = /\x1b[\x20-\x7e]/g;
const C1_RE = /[\x80-\x9f]/g;
const CONTROL_RE = /[\x00-\x08\x0b-\x1f\x7f]/g;
const clean = (value) => String(value)
  .replace(OSC_RE, '').replace(DCS_PM_APC_RE, '').replace(CSI_RE, '').replace(SIMPLE_ESC_RE, '')
  .replace(C1_RE, '').replace(CONTROL_RE, '').replace(/[\r\n]+/g, ' ').trim();

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const day = (iso) => new Date(Date.parse(iso)).toISOString().slice(0, 10);

/** The skills CLI's isFlaggedAudit, compared exactly as it does. */
export function isFlagged(audit) {
  if (!isObject(audit)) return false;
  return audit.status === 'warn' || audit.status === 'fail' || (audit.alerts ?? 0) > 0 || FLAGGED_RISKS.has(audit.risk);
}

/** The skills CLI's isOptOutEnv, for DISABLE_TELEMETRY and DO_NOT_TRACK. */
export function isOptOutEnv(value) {
  if (!value) return false;
  const normalized = String(value).trim().toLowerCase();
  return normalized !== '0' && normalized !== 'false';
}

/** What flagged the audit, in the order the skills CLI's short summary uses. */
function level(audit) {
  if (FLAGGED_RISKS.has(audit.risk)) return audit.risk;
  const alerts = Number(audit.alerts ?? 0);
  if (alerts > 0) return `${alerts} alert${alerts === 1 ? '' : 's'}`;
  return audit.status;
}

/**
 * @param {object} input
 * @param {string} input.skill        the skill's name
 * @param {string} input.repo         owner/repo
 * @param {Array<{provider:string, slug:string, status?:string, risk?:string, alerts?:number,
 *                summary?:string, auditedAt:string}>} input.audits
 * @param {string|null} input.changedAt  ISO date of the last commit that changed the skill's
 *                                       folder, or null when it could not be found
 * @returns {string[]} one line per flagged audit; an empty array when none is flagged
 */
export function auditLines({ skill, repo, audits, changedAt }) {
  return audits.filter(isFlagged).map((audit) => {
    const url = `https://skills.sh/${repo}/${encodeURIComponent(skill)}/security/${encodeURIComponent(audit.slug)}`;
    const scanned = isDate(audit.auditedAt) ? `scanned ${day(audit.auditedAt)}` : 'scan date unknown';
    let age;
    if (!isDate(changedAt)) {
      age = `${scanned}; the date of this version is unknown`;
    } else if (!isDate(audit.auditedAt)) {
      age = `${scanned}, this version of ${day(changedAt)}: unknown`;
    } else if (Date.parse(audit.auditedAt) < Date.parse(changedAt)) {
      age = `${scanned}, before this version of ${day(changedAt)}: out of date`;
    } else {
      age = `${scanned}, after this version of ${day(changedAt)}: current`;
    }
    return `${skill} · ${clean(audit.provider)} ${clean(level(audit))} · ${age} · ${url}`;
  });
}

// The skills CLI's normalizeGitHubSource: owner/repo in lower case, or undefined.
const GITHUB_FULL_NAME = /^[A-Za-z0-9-]+\/(?!\.\.?$)[A-Za-z0-9._-]+$/;
// URL.parse needs Node 22.1, and package.json allows Node 20, so a failed `new URL` stands in.
const parseUrl = (text) => {
  try {
    return new URL(text);
  } catch {
    return null;
  }
};
function normalizeGitHubSource(source, allowShorthand = true) {
  const url = parseUrl(source.replace(/^git@github\.com:/i, 'ssh://git@github.com/').replace(/^(?:www\.)?github\.com\//i, 'https://github.com/'));
  let path = source;
  if (url) {
    const host = url.hostname.toLowerCase();
    const githubSshOverHttps = url.protocol === 'ssh:' && host === 'ssh.github.com' && url.port === '443';
    const githubHost = ['github.com', 'www.github.com'].includes(host) && ['http:', 'https:', 'ssh:'].includes(url.protocol)
      && (!url.port || (url.protocol === 'ssh:' && url.port === '22'));
    if ((!githubHost && !githubSshOverHttps) || url.search || url.hash) return undefined;
    path = url.pathname.slice(1);
  } else if (!allowShorthand) return undefined;
  const name = path.replace(/\/$/, '').replace(/\.git$/i, '');
  return GITHUB_FULL_NAME.test(name) ? name.toLowerCase() : undefined;
}

/**
 * True when `npx skills update --source <repo>` would update this skills-lock.json entry: the
 * skills CLI's matchesUpdateSource for an owner/repo source. Its last branch, for a source that
 * is an http URL, cannot apply to owner/repo and is left out.
 */
export function isOwnSource(entry, repo) {
  if (!isObject(entry) || typeof repo !== 'string') return false;
  if (repo === entry.sourceUrl || repo === entry.sourceBaseUrl) return true;
  const bareShorthand = !repo.includes(':') && !repo.startsWith('.') && !repo.startsWith('/');
  if (!((entry.sourceType === 'git' || entry.sourceType === 'gitlab') && bareShorthand) && repo === entry.source) return true;
  if ((entry.sourceType === 'github' || entry.sourceType === 'git') && typeof entry.source === 'string' && entry.source) {
    const own = normalizeGitHubSource(entry.sourceUrl || entry.source, entry.sourceType === 'github');
    if (own) return own === normalizeGitHubSource(repo);
  }
  return false;
}

/**
 * Date of the last commit that changed the skill's folder at the installed commit, or null.
 * A skill at the root of its repository has no folder of its own, so any commit would count.
 */
async function lastChange(repo, entry, ghJson, signal) {
  if (typeof entry?.skillPath !== 'string' || typeof entry?.commit !== 'string') return null;
  const folder = entry.skillPath.split('/').slice(0, -1).join('/');
  if (folder === '' || signal?.aborted) return null;
  const query = new URLSearchParams({ path: folder, sha: entry.commit, per_page: '1' });
  try {
    const date = (await ghJson(`/repos/${repo}/commits?${query}`, signal))?.[0]?.commit?.committer?.date;
    return isDate(date) ? date : null;
  } catch {
    return null;
  }
}

/** The lines for one skill, or none when nothing flagged it. */
async function skillLines({ repo, skill, byProvider, lock, fetchJson, ghJson, signal }) {
  if (!isObject(byProvider) || !PROVIDERS.some(({ key }) => isFlagged(byProvider[key]))) return [];
  let details = [];
  try {
    const body = await fetchJson(`${AUDIT_DETAIL_URL}/${encodeURIComponent(repo)}/${encodeURIComponent(skill)}`, signal);
    if (Array.isArray(body?.audits)) details = body.audits.filter(isObject);
  } catch {
    // The summary alone still says which provider flagged the skill.
  }
  // As the skills CLI does, a detail entry overrides the summary's provider and status.
  const audits = PROVIDERS.filter(({ key }) => isObject(byProvider[key])).map(({ key, slug, label }) => {
    const brief = byProvider[key];
    const full = details.find((audit) => audit.slug === slug) ?? {};
    return {
      provider: String(full.provider ?? label),
      slug,
      status: full.status ?? brief.status,
      risk: brief.risk,
      alerts: brief.alerts,
      summary: full.summary,
      auditedAt: full.auditedAt ?? brief.analyzedAt,
    };
  });
  if (!audits.some(isFlagged)) return [];
  return auditLines({ skill, repo, audits, changedAt: await lastChange(repo, lock?.[skill], ghJson, signal) });
}

/**
 * A deadline in milliseconds from `env[name]` when it is a positive integer, else `fallback`.
 * Only the tests set these variables, so they can wait out a short deadline instead of the real one.
 */
export function deadlineFromEnv(env, name, fallback) {
  const value = env?.[name];
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : fallback;
}

/**
 * The audit lines for the author's skills that this update changed. Never throws: skills.sh or
 * GitHub being down, slow, or answering in an unexpected shape gives fewer lines, never a failed
 * or stuck update. When the summary request fails, answers with something that is not an
 * object, or misses the deadline, it resolves null, so the caller can say the lookup failed. At `deadlineMs` every open request is aborted through the signal passed to
 * `fetchJson` and `ghJson`; the lines that can still be made are returned within a second, and
 * none when a request ignores the abort.
 * @param {object} input
 * @param {string} input.repo        owner/repo of the author's own source
 * @param {string[]} input.skills    names of the skills the update changed
 * @param {object} input.lock        the `skills` object of skills-lock.json
 * @param {(url: string, signal: AbortSignal) => Promise<any>} input.fetchJson
 * @param {(path: string, signal: AbortSignal) => Promise<any>} input.ghJson
 * @param {Record<string, string|undefined>} [input.env]
 * @param {number} [input.deadlineMs]  the time the whole report may take: 10 s, or SKILLS_SETUP_AUDIT_DEADLINE_MS in `env`
 * @returns {Promise<string[]|null>} the lines, [] when none is flagged, or null when the lookup failed
 */
export async function staleAuditReport({ repo, skills, lock, fetchJson, ghJson, env = process.env, deadlineMs = deadlineFromEnv(env, 'SKILLS_SETUP_AUDIT_DEADLINE_MS', 10000) }) {
  if (!repo || !Array.isArray(skills) || skills.length === 0) return [];
  if (isOptOutEnv(env.DISABLE_TELEMETRY) || isOptOutEnv(env.DO_NOT_TRACK)) return [];
  const controller = new AbortController();
  const { signal } = controller;
  let grace;
  const deadline = setTimeout(() => controller.abort(new Error('the audit report ran out of time')), deadlineMs);
  // null means the lookup failed, so the caller can say so; [] means nothing to show.
  const work = (async () => {
    const summary = await fetchJson(`${AUDIT_URL}?${new URLSearchParams({ source: repo, skills: skills.join(',') })}`, signal);
    if (!isObject(summary)) return null;
    const perSkill = await Promise.all(skills.map((skill) =>
      skillLines({ repo, skill, byProvider: summary[skill], lock, fetchJson, ghJson, signal }).catch(() => [])));
    return perSkill.flat();
  })().catch(() => null);
  // After the abort, requests that honour it settle at once; one that ignores it gives up its lines.
  const late = new Promise((resolve) => {
    signal.addEventListener('abort', () => {
      grace = setTimeout(() => resolve(null), 1000);
    }, { once: true });
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(deadline);
    clearTimeout(grace);
  }
}
