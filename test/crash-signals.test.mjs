// On macOS, a process killed by a signal such as SIGSEGV, SIGABRT or SIGEMT makes the system write a
// crash report, which can show a "quit unexpectedly" pop-up on the author's screen. Tests and
// scripts here run on every npm test, so none of them may send such a signal to a real process.
// This is a text search, one line at a time: it catches the usual ways to send one from a shell or
// from Node, but not a call split over several lines or a signal held in a variable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// This file holds samples that must match, so the search leaves it out.
const SELF = relative(ROOT, fileURLToPath(import.meta.url));
const SKIP_DIRS = new Set(['.git', 'node_modules', '.agents', '.claude']);

// The signals whose default action writes a crash report, by name and by their numbers on macOS.
const NAMES = 'QUIT|ILL|TRAP|ABRT|IOT|EMT|FPE|BUS|SEGV|SYS';
const NUMBERS = '3|4|5|6|7|8|10|11|12';
// The arguments of one call: no semicolon, and brackets only in nested calls such as Number(pid).
const ARGS = '[^;()]*(?:\\([^()]*\\)[^;()]*)*?';
const SENDS = [
  // kill -SEGV, kill -SIGSEGV, kill -11, kill -s SEGV, kill -n 11, pkill and killall, options first.
  new RegExp(`\\b(?:p?kill|killall)\\s+(?:-[a-z]+\\s+)*?['"]?(?:-[sn]\\s*['"]?|-)(?:SIG)?(?:${NAMES}|${NUMBERS})\\b`, 'gi'),
  // process.kill(pid, 'SIGSEGV'), child.kill('SIGSEGV'), os.kill(pid, signal.SIGSEGV).
  new RegExp(`\\.kill\\s*\\(${ARGS}\\bSIG(?:${NAMES})\\b`, 'g'),
  // process.kill(pid, 11), child.kill(11).
  new RegExp(`\\.kill\\s*\\((?:${ARGS},)?\\s*(?:${NUMBERS})\\s*\\)`, 'g'),
  /\b(?:process|os)\.abort\s*\(\s*\)/g,
];

// Commands that send a crash-type signal on purpose, and why no process dies by it.
const IGNORED_AND_TRAPPED = "the command ignores SIGEMT first, and the runner's leading shell traps it and exits 135";
const ALLOWED = [
  { file: 'test/preflight.test.mjs', command: 'trap "" EMT; kill -EMT 0; sleep 1; exit 0', why: IGNORED_AND_TRAPPED },
  { file: 'test/preflight.test.mjs', command: 'trap "" EMT; echo 40% used; kill -EMT 0; sleep 1', why: IGNORED_AND_TRAPPED },
];
const FIX = 'a process this kills makes macOS write a crash report and can show a pop-up; test the exit code a shell gives for the signal instead, or list the command in ALLOWED in test/crash-signals.test.mjs with the reason no process dies by it';

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Every UTF-8 text file under ROOT, whatever its extension, as [path, text]. */
function textFiles(dir = ROOT) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      out.push(...textFiles(path));
      continue;
    }
    const bytes = readFileSync(path);
    if (bytes.includes(0)) continue;
    try {
      out.push([relative(ROOT, path), utf8.decode(bytes)]);
    } catch {
      // Not UTF-8, so a binary file such as an image or a PDF.
    }
  }
  return out;
}

/** True when the match lies inside a command that ALLOWED lists for this file. */
const allowed = (file, line, match) =>
  ALLOWED.some(({ file: allowedFile, command }) => {
    const at = line.indexOf(command);
    return allowedFile === file && at !== -1 && match.index >= at && match.index + match[0].length <= at + command.length;
  });

/** Each crash-type signal that a line of `text` sends, as `line: found`, unless ALLOWED covers it. */
function crashSignalSends(file, text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    for (const re of SENDS) {
      for (const m of line.matchAll(re)) if (!allowed(file, line, m)) hits.push(`${i + 1}: ${m[0]}`);
    }
  });
  return hits;
}

test('no test, script or doc sends a signal that makes macOS write a crash report', () => {
  const hits = textFiles()
    .filter(([file]) => file !== SELF)
    .flatMap(([file, text]) => crashSignalSends(file, text).map((hit) => `${file}:${hit} -> ${FIX}`));
  assert.deepEqual(hits, []);
});

test('the search finds each usual way to send a crash-type signal', () => {
  const samples = [
    'kill -EMT $$; exit 0',
    'kill -s SEGV "$pid"',
    'kill -s "SEGV" "$pid"',
    'kill -SIGBUS 0',
    'kill -11 "$pid"',
    'kill -n 11 $$',
    'pkill -ABRT node',
    'killall -v -SEGV example',
    "process.kill(pid, 'SIGQUIT')",
    "process.kill(Number(pid), 'SIGQUIT')",
    'child.kill("SIGILL")',
    'process.kill(process.pid, 6)',
    'process.kill(Number(pid), 11)',
    'child.kill(11)',
    'os.kill(pid, signal.SIGFPE)',
    'process.abort()',
    'process.abort( )',
    'kill -TERM "$a"; kill -SEGV "$b"',
    'kill "-SIGSEGV" "$pid"',
    "pkill '-6' node",
    'process.kill (pid, "SIGABRT")',
    'process.abort ()',
    'trap "" EMT; kill -EMT 0',
  ];
  for (const sample of samples) assert.equal(crashSignalSends('scripts/example.sh', sample).length, 1, sample);
});

test('the search counts each send on a line on its own', () => {
  assert.equal(crashSignalSends('scripts/example.sh', 'kill -SEGV "$a"; kill -ABRT "$b"').length, 2);
  assert.equal(crashSignalSends('scripts/example.sh', 'child.kill(11) && process.kill(pid, 6)').length, 2);
});

test('the search passes signals that leave no crash report', () => {
  const samples = [
    'kill -TERM $$',
    'kill -9 "$pid"',
    'kill -15 "$pid"',
    'kill -l 11',
    'kill -s USR1 $$',
    "process.kill(pid, 'SIGINT')",
    'process.kill(pid, 15)',
    'child.kill(15)',
    'process.kill(process.pid, signal)',
    "process.kill(resolvePid('SIGABRT'), 'SIGTERM')",
    "child.kill('SIGTERM') && record(0, 11)",
    'trap "exit 135" EMT; /bin/sh -c "$1"',
    'A crash report follows SIGSEGV, SIGABRT or SIGEMT.',
  ];
  for (const sample of samples) assert.deepEqual(crashSignalSends('scripts/example.sh', sample), [], sample);
});

test('an allowed command passes only in its own file, and other sends on its line still count', () => {
  const file = 'test/preflight.test.mjs';
  const allowed = `probe({ gate: '${ALLOWED[0].command}' })`;
  assert.deepEqual(crashSignalSends(file, allowed), []);
  assert.equal(crashSignalSends('test/other.test.mjs', allowed).length, 1);
  assert.equal(crashSignalSends(file, `${allowed}; process.kill(pid, 'SIGEMT')`).length, 1);
  assert.equal(crashSignalSends(file, "probe({ gate: 'trap \"\" EMT; kill -EMT $$' })").length, 1);
});
