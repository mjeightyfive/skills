// The link checker reads files or URLs, requests each link, and prints one line per link with
// an exit code an agent can act on. These tests serve pages from a local server, run the script
// as an agent would, and assert what it prints and its exit code.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, extractUrls, pageText, parseArgs } from '../skills/check-links/scripts/check-links.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = join(ROOT, 'skills/check-links');
const SCRIPT = join(SKILL, 'scripts/check-links.mjs');
const DIR = mkdtempSync(join(tmpdir(), 'check-links-test-'));
const HTML = 'text/html; charset=utf-8';

const PAGES = {
  '/guide': [200, '<html><head><style>p{}</style></head><body><p>The default&nbsp;timeout is 30 seconds.</p></body></html>'],
  '/gone': [404, 'Not found'],
  '/private': [401, 'Sign in'],
  '/forbidden': [403, 'No robots'],
  '/busy': [429, 'Slow down'],
  '/app': [200, '<html><body><div id="root"></div><script>render()</script></body></html>'],
  '/': [200, '<html><body>Home</body></html>'],
  '/login': [200, '<html><body>Sign in</body></html>'],
  '/file': [200, 'per month', 'application/octet-stream'],
  '/big': [200, `${'x'.repeat(5_000_000)} per month`, 'text/plain'],
};
const REDIRECTS = { '/old-guide': '/', '/doc': '/login?next=/doc', '/auth/report': '/login' };

const server = createServer((request, response) => {
  if (REDIRECTS[request.url]) {
    response.writeHead(302, { location: REDIRECTS[request.url] });
    return response.end();
  }
  if (request.url === '/nowhere') {
    response.writeHead(302);
    return response.end();
  }
  if (request.url === '/slow') {
    response.writeHead(200, { 'content-type': HTML });
    return response.write('<p>The body starts and never ends');
  }
  const [status, body, type = HTML] = PAGES[request.url.split('?')[0]] ?? [404, 'Not found'];
  response.writeHead(status, { 'content-type': type });
  response.end(body);
});
let base;
before(() => new Promise((done) => server.listen(0, '127.0.0.1', () => {
  base = `http://127.0.0.1:${server.address().port}`;
  done();
})));
after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(DIR, { recursive: true, force: true });
});

/** Runs the script with the arguments and resolves to { code, out }. */
function run(args, script = SCRIPT) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: ROOT });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => done({ code, out }));
  });
}

const lineFor = (out, path) => out.split('\n').find((line) => line.includes(`${base}${path}`) && !line.startsWith(' '));

test('links in a file get one line each, and a broken one fails the run', async () => {
  const file = join(DIR, 'notes.md');
  writeFileSync(file, `See [the guide](${base}/guide). Old: ${base}/gone, and ${base}/guide again.\n`);
  const { code, out } = await run([file]);
  assert.match(lineFor(out, '/guide'), /^ok\s+200/);
  assert.match(lineFor(out, '/gone'), /^broken\s+404/);
  assert.match(out, /2 links: 1 ok, 1 broken/);
  assert.equal(code, 1);
});

test('sign-in, blocked and moved pages are named, and they do not fail the run', async () => {
  const paths = ['/private', '/forbidden', '/busy', '/old-guide', '/doc', '/auth/report', '/guide#part'];
  const { code, out } = await run(paths.map((path) => `${base}${path}`));
  assert.match(lineFor(out, '/private'), /^sign-in\s+401/);
  assert.match(lineFor(out, '/forbidden'), /^blocked\s+403/);
  assert.match(lineFor(out, '/busy'), /^blocked\s+429/);
  assert.match(lineFor(out, '/old-guide'), /^moved\s+200 .* -> /);
  assert.match(lineFor(out, '/doc'), /^sign-in\s+200 .*\/login/);
  assert.match(lineFor(out, '/auth/report'), /^sign-in\s+200 .*\/login/);
  assert.match(lineFor(out, '/guide#part'), /^ok\s+200\s+\S+$/);
  assert.equal(code, 0);
});

test('a host that does not answer, and a redirect with no target, are broken', async () => {
  const closed = createServer();
  await new Promise((done) => closed.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${closed.address().port}/`;
  await new Promise((done) => closed.close(done));
  const { code, out } = await run([url, `${base}/nowhere`]);
  assert.match(out, /^broken\s+-\s+.*\(connection refused\)/m);
  assert.match(lineFor(out, '/nowhere'), /^broken\s+302 .*\(redirect with no target\)/);
  assert.equal(code, 1);
});

test('--expect prints the words in context when the page holds them', async () => {
  const { code, out } = await run([`${base}/guide`, '--expect', 'default  TIMEOUT']);
  assert.match(out, /found "default {2}TIMEOUT": …The default timeout is 30 seconds\.…/);
  assert.equal(code, 0);
});

test('--expect fails the run when the words are missing, and points a script-built page to web-fetch', async () => {
  const { code, out } = await run([`${base}/app`, '--expect', 'pricing']);
  assert.match(out, /missing "pricing" \(the page has only 0 characters of text.*web-fetch/);
  assert.match(out, /1 missing the words/);
  assert.equal(code, 1);
});

test('--expect is never skipped in silence: a page it cannot read fails the run', async () => {
  const { code, out } = await run([`${base}/old-guide`, `${base}/file`, '--expect', 'per month']);
  assert.match(out, /not checked "per month": the page did not load as ok/);
  assert.match(out, /not checked "per month": the page is application\/octet-stream, not text/);
  assert.match(out, /2 not checked for the words/);
  assert.equal(code, 1);
});

test('a page body that stops coming costs only its own line, not the report', async () => {
  const { code, out } = await run(['--timeout', '1', `${base}/slow`, `${base}/guide`, '--expect', 'default timeout']);
  assert.match(out, /not checked "default timeout": no answer in 1 s while reading the page/);
  assert.match(out, /found "default timeout"/);
  assert.match(out, /2 links: 2 ok, 1 not checked for the words/);
  assert.equal(code, 1);
});

test('a page past the size limit says that only part of it was read', async () => {
  const { code, out } = await run([`${base}/big`, '--expect', 'per month']);
  assert.match(out, /missing "per month" \(only the first 5 MB were read\)/);
  assert.equal(code, 1);
});

test('the script runs when its skill folder is reached through a link', async () => {
  const linked = join(DIR, 'linked-skill');
  symlinkSync(SKILL, linked);
  const { code, out } = await run([`${base}/guide`], join(linked, 'scripts/check-links.mjs'));
  assert.match(lineFor(out, '/guide'), /^ok\s+200/);
  assert.equal(code, 0);
});

test('a usage error exits 2 and prints the usage', async () => {
  const { code, out } = await run(['--expect']);
  assert.match(out, /--expect needs a value/);
  assert.match(out, /Usage:/);
  assert.equal(code, 2);
});

test('parseArgs refuses values that would make the check meaningless', () => {
  assert.match(parseArgs(['--timeout', 'Infinity', 'https://a.example']).error, /--timeout must be/);
  assert.match(parseArgs(['--timeout', '0', 'https://a.example']).error, /--timeout must be/);
  assert.match(parseArgs(['--expect', '  ', 'https://a.example']).error, /--expect needs a value/);
  assert.match(parseArgs(['--expect', '--timeout', '5', 'https://a.example']).error, /--expect needs a value/);
  assert.deepEqual(parseArgs(['--expect', 'per month', 'https://a.example']), { inputs: ['https://a.example'], expect: 'per month', timeout: 15 });
});

test('extractUrls trims sentence marks and keeps brackets the URL opened', () => {
  const text = [
    'Read https://a.example/x. Then (https://a.example/y), [z](https://a.example/Foo_(bar)) and',
    'https://a.example/q?a=1&amp;b=2 or <a href="https://a.example/r?x=1&#38;y=2">r</a>.',
    '[ref](https://a.example/a[b]) {https://a.example/braced} HTTP://A.example/upper',
    'http://[::1]:3000/v6 [https://a.example/self](https://a.example/self) https://',
  ].join('\n');
  assert.deepEqual(extractUrls(text), [
    'https://a.example/x',
    'https://a.example/y',
    'https://a.example/Foo_(bar)',
    'https://a.example/q?a=1&b=2',
    'https://a.example/r?x=1&y=2',
    'https://a.example/a[b]',
    'https://a.example/braced',
    'HTTP://A.example/upper',
    'http://[::1]:3000/v6',
    'https://a.example/self',
  ]);
});

test('classify reads redirects by where they land, not by the words in the first address', () => {
  assert.equal(classify('https://a.example/author/x', 200, 'https://a.example/author/x'), 'ok');
  assert.equal(classify('https://docs.example/d/1', 200, 'https://accounts.example/signin?next=1'), 'sign-in');
  assert.equal(classify('https://a.example/auth/report', 200, 'https://a.example/login'), 'sign-in');
  assert.equal(classify('https://a.example/old', 200, 'https://a.example/accounts/report'), 'ok');
  assert.equal(classify('https://a.example/old', 200, 'https://a.example/author/x'), 'ok');
  assert.equal(classify('http://a.example:8080/deep', 200, 'http://a.example:8081/'), 'moved');
  assert.equal(classify('https://a.example', 200, 'https://a.example/'), 'ok');
  assert.equal(classify('https://a.example/p#part', 200, 'https://a.example/p'), 'ok');
  assert.equal(classify('https://a.example/page', 500, 'https://a.example/page'), 'broken');
  assert.equal(classify('https://a.example/page', 302, 'https://a.example/page'), 'broken');
});

test('pageText keeps what a reader sees and nothing else', () => {
  assert.equal(pageText('<p>A&amp;B&#33;</p><script>var x = "hidden"</script><style>.c{}</style>', 'text/html'), 'A&B!');
  assert.equal(pageText('<p>dis<strong>count</strong> per&#x20;month</p>', 'text/html'), 'discount per month');
  assert.equal(pageText('<p hidden>special offer</p><p>visible</p>', 'text/html'), 'visible');
  assert.equal(pageText('<p title="1 > 0">real text</p>', 'text/html'), 'real text');
  assert.equal(pageText('<p>&#9999999; per month</p>', 'text/html'), '&#9999999; per month');
  assert.equal(pageText('plain  <b>text</b>', 'text/plain'), 'plain <b>text</b>');
});
