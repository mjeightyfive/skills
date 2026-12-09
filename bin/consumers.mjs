// The list of consumer projects, `skills-consumers` in the data folder, and the run that
// updates each of them. `update --all` in cli.mjs calls this.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { dataDir } from './calibration.mjs';

export const consumersFile = (env = process.env) => join(dataDir(env), 'skills-consumers');

/**
 * Parse the list: one `path:profile` per line, such as `/srv/code/shop:web`. Blank lines are
 * skipped. The profile is what follows the last colon, so a path may hold a colon. The whole
 * list is checked before any project is touched, and the error names the line.
 */
export function parseConsumers(text, { file = 'skills-consumers', profiles } = {}) {
  const projects = [];
  const seen = new Map();
  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const bad = (why) => new Error(`${file} line ${index + 1}: ${why}. Write one path:profile per line, such as /srv/code/shop:web. Got "${line}".`);
    const colon = line.lastIndexOf(':');
    if (colon === -1) throw bad('there is no colon between the path and the profile');
    const dir = line.slice(0, colon).trim();
    const profile = line.slice(colon + 1).trim();
    if (!dir) throw bad('the path is empty');
    if (!profile) throw bad('the profile is empty');
    if (!isAbsolute(dir)) throw bad('the path is not absolute');
    if (profiles && !profiles.includes(profile)) throw bad(`"${profile}" is not a known profile (${profiles.join(', ')})`);
    const folder = resolve(dir);
    if (seen.has(folder)) throw bad(`this folder is already listed on line ${seen.get(folder)}`);
    seen.set(folder, index + 1);
    projects.push({ dir, profile });
  }
  return projects;
}

/** Read and parse the list. Throws an Error with a message fit to print. */
export function readConsumers({ env = process.env, profiles } = {}) {
  const file = consumersFile(env);
  if (!existsSync(file)) {
    throw new Error(`${file} does not exist. Create it with one path:profile per line, such as /srv/code/shop:web.`);
  }
  const projects = parseConsumers(readFileSync(file, 'utf8'), { file, profiles });
  if (!projects.length) throw new Error(`${file} lists no projects. Add one path:profile per line, such as /srv/code/shop:web.`);
  return projects;
}

/**
 * Run `update --profile <profile>` in each project, one at a time, in a child process so the
 * project's folder is its working directory. A project with no skills-lock.json is not run and
 * counts as failed, because `init` has not set it up. A failure does not stop the run. Returns one
 * { dir, profile, ok, reason } per project.
 */
export function updateProjects(projects, { cli, log = console.log, header = (dir) => dir } = {}) {
  const results = [];
  for (const { dir, profile } of projects) {
    log(header(dir, profile));
    // A project with no skills-lock.json has no skills yet; `update` would pass there and hide it.
    const problem = !existsSync(dir) ? 'folder not found'
      : !statSync(dir).isDirectory() ? 'not a folder'
        : !existsSync(join(dir, 'skills-lock.json')) ? 'skip: no skills-lock.json, run init'
          : '';
    if (problem) {
      log(`  ${problem}`);
      results.push({ dir, profile, ok: false, reason: problem });
      continue;
    }
    const run = spawnSync(process.execPath, [cli, 'update', '--profile', profile], {
      cwd: dir,
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    const ok = run.status === 0;
    const reason = ok ? '' : run.error ? run.error.message : `exit ${run.status ?? run.signal}`;
    results.push({ dir, profile, ok, reason });
  }
  return results;
}
