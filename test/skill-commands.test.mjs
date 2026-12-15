import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DOWNLOAD_AND_RUN = /\bnpx\s+(?:--yes\b|-y\b|github:)|\bcurl\b[^|\n]*(?:\\\r?\n[^|\n]*)*\|\s*(?:sudo\s+)?(?:[\w/.-]+\/)?(?:sh|bash|zsh|dash|ksh)\b/g;

function skillFiles(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return skillFiles(path);
    return entry.isFile() ? [path] : [];
  });
}

test('skills use local commands instead of downloading code to run', () => {
  const violations = [];
  for (const file of skillFiles('skills')) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const match of text.matchAll(DOWNLOAD_AND_RUN)) {
      const line = text.slice(0, match.index).split('\n').length;
      violations.push(file + ':' + line + ': ' + match[0]);
    }
  }
  assert.deepEqual(violations, []);
});

const prompts = readFileSync(join(ROOT, 'skills/scope/references/prompts.md'), 'utf8').split(/^(?=[A-Z ]+$)/m);
for (const heading of ['PROMPTS FOR OTHER SESSIONS', 'PLAN IN CODEX', 'PLAN REVIEW']) {
  test(heading + ' reuses repository instructions already in context', () => {
    const section = prompts.find((text) => text.startsWith(heading + '\n'));
    assert.ok(section, 'Missing prompt ' + heading);
    const prompt = section.replace(/\s+/g, ' ');
    // The rule must sit in the text the receiving tool gets: the indented brief lines.
    const brief = section.split('\n').filter((line) => line.startsWith('  ')).join('\n').replace(/\s+/g, ' ');
    const rule = 'Follow the repository instructions already in your context. ' +
      'If the applicable instructions are missing, read AGENTS.md before starting.';
    assert.ok(brief.includes(rule), heading + ' must make reading AGENTS.md conditional, inside the brief');
    assert.doesNotMatch(prompt.replace(rule, ''),
      /AGENTS\.md|CLAUDE\.md|rules file|(?:re)?read (?:the )?(?:repository|project) (?:instructions|rules)/i);
  });
}

// A pasted block runs one command per line, and a line ending in `&&` stops the
// rest when it fails. Two commands joined on one line are hard to read, so the
// examples agents copy keep to one per line. `&&` inside `( ... )` stays one command.
function chainedLines(text, file) {
  const found = [];
  let inShell = false;
  let depth = 0;
  text.split('\n').forEach((line, i) => {
    const fence = line.match(/^\s*```(\w*)/);
    if (fence) {
      inShell = !inShell && /^(bash|sh|zsh|shell)$/.test(fence[1]);
      depth = 0;
      return;
    }
    if (!inShell) return;
    let flat = line;
    while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, 'group');
    const opens = (flat.match(/\(/g) || []).length;
    const next = Math.max(0, depth + opens - (flat.match(/\)/g) || []).length);
    // A line that opens a bracket chains before it; any other line chains after its closing brackets.
    const chainDepth = opens > 0 ? depth : next;
    if (chainDepth === 0 && /&&\s*\S/.test(flat)) found.push(file + ':' + (i + 1) + ': ' + line.trim());
    depth = next;
  });
  return found;
}

test('the one-command check flags chains, not groups', () => {
  const block = (lines) => ['```bash', ...lines, '```'].join('\n');
  assert.equal(chainedLines(block(['cd x && node y']), 'f').length, 1);
  assert.equal(chainedLines(block(['cd x && (node y)']), 'f').length, 1);
  assert.equal(chainedLines(block(['(cd x && node y)']), 'f').length, 0);
  assert.equal(chainedLines(block(['(', 'cd x && node y', ')']), 'f').length, 0);
  assert.equal(chainedLines(block(['cd x &&', 'node y']), 'f').length, 0);
  assert.equal(chainedLines(['```js', 'a && b()', '```'].join('\n'), 'f').length, 0);
  // A chain after the line that closes a multi-line block is at the top level again.
  assert.equal(chainedLines(block(['git commit -m "$(cat <<\'EOF\'', 'm', 'EOF', ')" && git push -u origin HEAD']), 'f').length, 1);
  assert.equal(chainedLines(block(['(', 'cd x', ') && node y']), 'f').length, 1);
});

const EXAMPLE_FILES = [...skillFiles('skills'), ...skillFiles('template'), ...skillFiles('docs'), 'README.md']
  .filter((file) => file.endsWith('.md'));

test('shell examples put one command on each line', () => {
  assert.deepEqual(EXAMPLE_FILES.flatMap((file) => chainedLines(readFileSync(join(ROOT, file), 'utf8'), file)), []);
});

// The author picks which blocks to paste: the commit block alone commits on the
// current branch, and the branch and pull request blocks around it are optional.
// So a branch switch and a pull request never share a block with anything else.
// A heredoc body is text, not commands, so it is folded into the line that opens it.
function shellBlocks(text) {
  const blocks = [];
  let fence = null;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) {
      if (fence) fence = null;
      else {
        fence = /^\s*```(bash|sh|zsh|shell)\s*$/.test(line) ? 'shell' : 'other';
        if (fence === 'shell') blocks.push([]);
      }
      continue;
    }
    if (fence === 'shell') blocks.at(-1).push(line);
  }
  return blocks.map((lines) => lines.join('\n')
    .replace(/<<-?\s*['"]?(\w+)['"]?\n[\s\S]*?\n\1(?:\n|$)/g, '<<$1 ')
    .split('\n').filter((line) => line.trim()));
}

function blockProblems(text, file) {
  return shellBlocks(text).flatMap((lines) => {
    const all = lines.join('\n');
    const found = [];
    if (/\bgh pr create\b/.test(all) && /\bgit (?:commit|push)\b/.test(all)) {
      found.push(file + ': the pull request shares a block with a commit or push: ' + lines[0]);
    }
    if (/\bgit (?:switch|checkout -b)\b/.test(all)
      && lines.some((line) => !/^\s*(?:cd\s|git (?:switch|checkout -b)\b)/.test(line))) {
      found.push(file + ': the branch switch shares a block: ' + lines[0]);
    }
    return found;
  });
}

test('the block check flags a merged pull request or branch switch', () => {
  const block = (lines) => ['```bash', ...lines, '```'].join('\n');
  const commit = ['cd /r &&', 'npm test &&', 'git add a &&', 'git commit -m "$(cat <<\'EOF\'', 'm', 'EOF', ')" &&', 'git push -u origin HEAD'];
  const pr = ['gh pr create --title "t" --body "$(cat <<\'EOF\'', 'Run git push first.', 'EOF', ')"'];
  assert.equal(blockProblems(block([...commit.slice(0, -1), 'git push -u origin HEAD &&', ...pr]), 'f').length, 1);
  assert.equal(blockProblems(block(['cd /r &&', 'git switch -c b &&', ...commit.slice(1)]), 'f').length, 1);
  assert.equal(blockProblems([block(['cd /r &&', 'git switch -c b']), block(commit), block(['cd /r &&', ...pr])].join('\n'), 'f').length, 0);
});

test('shell examples keep the branch switch and the pull request in blocks of their own', () => {
  assert.deepEqual(EXAMPLE_FILES.flatMap((file) => blockProblems(readFileSync(join(ROOT, file), 'utf8'), file)), []);
});

test('the policy shows the branch, commit and pull request blocks, each line chained to the next', () => {
  const policy = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const section = policy.slice(policy.indexOf('## Reporting back'), policy.indexOf('<!-- skills:policy:reporting-back:end -->'));
  const blocks = shellBlocks(section);
  assert.equal(blocks.length, 3);
  const [branch, commit, pr] = blocks.map((lines) => lines.join('\n'));
  assert.match(branch, /^cd .* &&\ngit switch -c \S+$/);
  assert.match(commit, /git add .*&&[\s\S]*git commit[\s\S]*git push -u origin HEAD$/);
  assert.match(pr, /^cd .* &&\ngh pr create /);
  for (const lines of blocks) for (const line of lines.slice(0, -1)) assert.match(line, /&&$/);
});

test('the policy says how to split a diff that is part branch, part current branch', () => {
  const policy = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const section = policy.slice(policy.indexOf('## Reporting back'), policy.indexOf('<!-- skills:policy:reporting-back:end -->'));
  assert.match(section, /three blocks, filled in, each in its own fence/);
  assert.match(section, /The second alone commits on the current branch\. Files that belong there[^.]*, get the second block first, then blocks 1 to 3 for the rest\./);
});

test('the policy starts a plan step whose executor runs in another tool from chat, as executors.md says', () => {
  const policy = readFileSync(join(ROOT, 'template/AGENTS.md'), 'utf8');
  const section = policy.slice(policy.indexOf('## Working by task size'), policy.indexOf('<!-- skills:policy:task-size:end -->'));
  assert.match(section, /executor runs in another tool, start it from this chat[^\n]*`\.agents\/skills\/scope\/references\/executors\.md`/);
});

const handoff = readFileSync(join(ROOT, 'skills/scope/references/executors.md'), 'utf8');

test('Codex handoffs use only the CLI', () => {
  assert.doesNotMatch(handoff, /plugin|codex-rescue|--write\b|--wait\b/i);
});

test('each handoff checks its own thread and turn', () => {
  assert.doesNotMatch(handoff, /newest|latest|most recent/i);
  assert.match(handoff, /check-executor\.mjs check /);
  assert.match(handoff, /thread\.started/);
});

test('drafts, resumes and executor commands run through the runner with JSON events', () => {
  const commands = handoff.split('\n').filter(line => /\bcodex exec\b/.test(line));
  for (const pattern of [/\bresume\b/, /-s read-only/, /-s workspace-write -C <repo> /]) {
    assert.ok(commands.some(line => pattern.test(line)), String(pattern));
  }
  for (const line of commands) {
    assert.match(line, /^\s*node <drive>\/scripts\/run-log\.mjs .* -- codex exec .*--json /);
    assert.doesNotMatch(line, / - < /);
  }
});

const launches = handoff.split('\n').filter(line => /\bcodex exec\b/.test(line));

test('each runner reads a brief before the command separator', () => {
  for (const line of launches) {
    const runner = line.split(' -- ')[0];
    assert.match(runner, / --stdin <temp>\/\S+(?: |$)/, line);
  }
});

test('each Codex command takes standard input as its last argument', () => {
  for (const line of launches) assert.match(line, / -$/, line);
});

test('answers and review findings resume the same thread with separate inputs and reports', () => {
  const resumes = launches.filter(line => /\bresume\b/.test(line));
  assert.equal(resumes.length, 2);
  for (const line of resumes) assert.match(line, / <thread-id> -$/);
  for (const [lines, flag] of [[resumes, '--stdin'], [launches, '--name'], [launches, '-o']]) {
    const values = lines.map(line => {
      const args = line.split(' ');
      const index = args.indexOf(flag);
      assert.ok(index >= 0 && args[index + 1], line);
      return args[index + 1];
    });
    assert.equal(new Set(values).size, lines.length, flag);
  }
});
