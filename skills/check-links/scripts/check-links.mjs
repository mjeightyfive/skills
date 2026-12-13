#!/usr/bin/env node
// Checks every link in the given files or URLs and prints one line per link, so an agent can
// confirm its own links without a browser. With --expect it also checks that each page holds
// the given words. Exit code: 0 when nothing is broken, 1 when a link is broken or the words are
// missing or could not be checked, 2 on a usage error.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = `Usage: node check-links.mjs <file|url>... [--expect "<words>"] [--timeout <seconds>]

Prints one line per link: ok, broken, moved, sign-in or blocked.
--expect checks that every page given holds the words, ignoring case and spacing.
--timeout is the most seconds one link may take, 15 by default and 600 at most.`;

const URL_IN_TEXT = /https?:\/\/[^\s<>"'`]+/gi;
const IS_URL = /^https?:\/\//i;
const TRAILING = /[.,;:!?*_'"]$/;
const OPENER = { ')': '(', ']': '[', '}': '{' };
const SIGN_IN_HOST = /^(login|signin|auth|sso|accounts|id|idp)\./i;
const SIGN_IN_PATH = /\/(login|log-in|signin|sign-in|sso|auth|oauth2?|authorize|saml)(\/|$)/i;
const BLOCKED_STATUS = new Set([403, 429, 999]);
const TEXT_TYPE = /^text\/|html|xml|json|javascript/i;
const ATTRIBUTES = `(?:[^>"']|"[^"]*"|'[^']*')*`;
const INLINE_TAG = new RegExp(
  `<\\/?(?:a|abbr|b|bdi|bdo|cite|code|data|del|dfn|em|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr)\\b${ATTRIBUTES}>`,
  'gi',
);
const ANY_TAG = new RegExp(`<${ATTRIBUTES}>`, 'g');
const HIDDEN_ELEMENT = /<([a-z][\w-]*)\b[^>]*\shidden\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const NAMED_ENTITY = { nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const PARALLEL = 8;
const MAX_BODY = 5_000_000;
const MAX_TIMEOUT = 600;
const SNIPPET = 40;

/** Parses the command line into inputs and options, or returns an error string. */
export function parseArgs(argv) {
  const inputs = [];
  let expect = null;
  let timeout = 15;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--expect' || arg === '--timeout') {
      const value = argv[++i];
      if (value === undefined || value.trim() === '' || value.startsWith('--')) return { error: `${arg} needs a value` };
      if (arg === '--expect') expect = value;
      else timeout = Number(value);
      if (!(timeout > 0 && timeout <= MAX_TIMEOUT)) return { error: `--timeout must be a number of seconds from above 0 to ${MAX_TIMEOUT}` };
      continue;
    }
    if (arg.startsWith('--')) return { error: `unknown option ${arg}` };
    inputs.push(arg);
  }
  if (inputs.length === 0) return { error: 'give at least one file or URL' };
  return { inputs, expect, timeout };
}

/** Returns the URLs in a text, once each, in the order they first appear. */
export function extractUrls(text) {
  const seen = new Set();
  const plain = text.replace(/&(?:amp|#38|#x26);/gi, '&');
  for (const match of plain.matchAll(URL_IN_TEXT)) {
    // A Markdown link whose text is its own address, [url](url), matches as one run.
    for (const piece of match[0].split('](')) {
      const url = trimEnd(piece);
      if (IS_URL.test(url) && hasHost(url)) seen.add(url);
    }
  }
  return [...seen];
}

/** Drops sentence marks and closing brackets that the URL did not open. */
function trimEnd(url) {
  for (;;) {
    const last = url.at(-1);
    if (TRAILING.test(url)) url = url.slice(0, -1);
    else if (OPENER[last] && count(url, OPENER[last]) < count(url, last)) url = url.slice(0, -1);
    else return url;
  }
}

const count = (text, char) => text.split(char).length - 1;

function hasHost(url) {
  try {
    return new URL(url).hostname !== '';
  } catch {
    return false;
  }
}

const withoutHash = (url) => {
  const parsed = new URL(url);
  parsed.hash = '';
  return parsed;
};

/** Names what a response means for the link: ok, broken, moved, sign-in or blocked. */
export function classify(original, status, finalUrl) {
  if (status === 401) return 'sign-in';
  if (BLOCKED_STATUS.has(status)) return 'blocked';
  // A 3xx left after following redirects is a redirect with no target.
  if (status >= 300) return 'broken';
  const from = withoutHash(original);
  const to = withoutHash(finalUrl);
  if (to.href === from.href) return 'ok';
  const signIn = SIGN_IN_HOST.test(to.hostname) || SIGN_IN_PATH.test(to.pathname);
  if (signIn && (to.hostname !== from.hostname || to.pathname !== from.pathname)) return 'sign-in';
  if (from.pathname.length > 1 && to.pathname === '/' && to.hostname === from.hostname) return 'moved';
  return 'ok';
}

/** Returns the readable text of a page: no tags, scripts, styles or hidden parts, single spaces. */
export function pageText(body, contentType) {
  if (!/html|xml/i.test(contentType)) return body.replace(/\s+/g, ' ').trim();
  const text = body
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(HIDDEN_ELEMENT, ' ')
    .replace(INLINE_TAG, '')
    .replace(ANY_TAG, ' ');
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}

function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name) => {
    if (name[0] !== '#') return NAMED_ENTITY[name.toLowerCase()] ?? entity;
    const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** Looks for the words in the page text and returns a line that says what was found. */
export function expectLine(text, words, { html = false, cut = false } = {}) {
  const wanted = words.replace(/\s+/g, ' ').trim();
  const at = text.toLowerCase().indexOf(wanted.toLowerCase());
  if (at >= 0) {
    const start = Math.max(0, at - SNIPPET);
    const end = Math.min(text.length, at + wanted.length + SNIPPET);
    return { found: true, line: `  found "${words}": …${text.slice(start, end)}…` };
  }
  const notes = [];
  if (cut) notes.push(`only the first ${MAX_BODY / 1_000_000} MB were read`);
  if (html && text.length < 500) {
    notes.push(`the page has only ${text.length} characters of text, so a script probably builds it: ask web-fetch instead`);
  }
  return { found: false, line: `  missing "${words}"${notes.length ? ` (${notes.join('; ')})` : ''}` };
}

/** Reads at most `limit` bytes of the body as text, and says whether it stopped early. */
async function readText(response, limit) {
  if (!response.body) return { text: '', cut: false };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return { text: text + decoder.decode(), cut: false };
    const room = limit - bytes;
    if (value.byteLength > room) {
      await reader.cancel().catch(() => {});
      return { text: text + decoder.decode(value.subarray(0, room)), cut: true };
    }
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
}

/** Checks one URL. Returns its lines, its kind, and whether the words were found. */
async function check(url, { expect, timeout }) {
  let response;
  try {
    response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeout * 1000) });
  } catch (error) {
    return notChecked({ kind: 'broken', line: row('broken', '-', url, reason(error, timeout)) }, expect, 'the page did not load');
  }
  const kind = classify(url, response.status, response.url);
  const arrow = response.url !== withoutHash(url).href ? ` -> ${response.url}` : '';
  const note = response.status >= 300 && response.status < 400 ? 'redirect with no target' : '';
  const result = { kind, line: row(kind, response.status, url + arrow, note) };
  const type = response.headers.get('content-type') ?? '';
  if (expect === null || kind !== 'ok' || (type && !TEXT_TYPE.test(type))) {
    await response.body?.cancel().catch(() => {});
    return notChecked(result, expect, kind !== 'ok' ? 'the page did not load as ok' : `the page is ${type}, not text`);
  }
  let body;
  try {
    body = await readText(response, MAX_BODY);
  } catch (error) {
    return notChecked(result, expect, `${reason(error, timeout)} while reading the page`);
  }
  const words = expectLine(pageText(body.text, type), expect, { html: /html/i.test(type), cut: body.cut });
  return { ...result, words: words.found ? 'found' : 'missing', line: `${result.line}\n${words.line}` };
}

/** Marks a result whose words could not be checked; without --expect it is left as it is. */
function notChecked(result, expect, why) {
  if (expect === null) return result;
  return { ...result, words: 'not checked', line: `${result.line}\n  not checked "${expect}": ${why}` };
}

const row = (kind, status, url, note) => `${kind.padEnd(8)}${String(status).padEnd(5)}${url}${note ? `  (${note})` : ''}`;

function reason(error, timeout) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return `no answer in ${timeout} s`;
  const code = error?.cause?.code;
  if (code === 'ENOTFOUND') return 'no such host';
  if (code === 'ECONNREFUSED') return 'connection refused';
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET') return 'connection closed';
  return code ?? error?.cause?.message ?? error?.message ?? 'request failed';
}

/** Turns the inputs into URLs: a URL stays as it is, and a file gives the URLs it holds. */
function urlsFrom(inputs) {
  const urls = new Set();
  for (const input of inputs) {
    if (IS_URL.test(input)) urls.add(input);
    else for (const url of extractUrls(readFileSync(input, 'utf8'))) urls.add(url);
  }
  return [...urls];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return console.log(USAGE);
  if (args.error) {
    console.error(`check-links: ${args.error}\n\n${USAGE}`);
    process.exit(2);
  }
  let urls;
  try {
    urls = urlsFrom(args.inputs);
  } catch (error) {
    console.error(`check-links: cannot read ${error.path ?? 'input'}: ${error.code ?? error.message}`);
    process.exit(2);
  }
  if (urls.length === 0) return console.log('No links found.');

  const results = new Array(urls.length);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const index = next++;
      try {
        results[index] = await check(urls[index], args);
      } catch (error) {
        // One link's failure must never cost the report for the others.
        results[index] = notChecked({ kind: 'broken', line: row('broken', '-', urls[index], reason(error, args.timeout)) }, args.expect, 'the check failed');
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, urls.length) }, worker));

  for (const result of results) console.log(result.line);
  const tally = {};
  for (const { kind } of results) tally[kind] = (tally[kind] ?? 0) + 1;
  const parts = Object.entries(tally).map(([kind, n]) => `${n} ${kind}`);
  const missing = results.filter((r) => r.words === 'missing').length;
  const unchecked = results.filter((r) => r.words === 'not checked').length;
  if (missing) parts.push(`${missing} missing the words`);
  if (unchecked) parts.push(`${unchecked} not checked for the words`);
  console.log(`\n${urls.length} links: ${parts.join(', ')}`);
  if (tally.broken || missing || unchecked) process.exitCode = 1;
}

// Node runs a script through its real path, so a skill folder reached by a link still matches.
const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
