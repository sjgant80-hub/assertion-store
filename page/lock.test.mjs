// lock.test.mjs — node --test page/lock.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import L, { locked, ruleOf, scriptsOf, seal, bound } from './lock.mjs';

const PAGE = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>A page</title>\n<script type="importmap">{"imports":{}}</script>\n</head>\n<body>\n<script type="application/json" id="data">{"a":1}</script>\n<script type="module" src="./page/app.js"></script>\n<script type="module">\nconst a = 1;\n</script>\n<SCRIPT>old()</SCRIPT>\n</body>\n</html>\n`;
const node = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const part = (rule, name) => rule.split('; ').find((r) => r.startsWith(`${name} `));

test('a script is called what a browser calls it, whatever ends its lines', () => {
  for (const s of ['', 'const a = 1;', '\nconst a = "é";\n']) assert.equal(seal(s), node(s));
  assert.equal(seal('a\r\nb\rc\n'), node('a\nb\nc\n')); assert.equal(seal(null), node(''));
});

test('the scripts written into a page are found: not the ones it fetches, and not its stores of text', () => {
  assert.deepEqual(scriptsOf(PAGE), ['{"imports":{}}', '\nconst a = 1;\n', 'old()']);
  assert.deepEqual(scriptsOf('<script type="text/javascript">a</script><script type="application/javascript">b</script><script type="TEXT/JAVASCRIPT">c</script><script type="application/ld+json">d</script><script async>e</script><script SRC = "x">f</script>'), ['a', 'b', 'c', 'e']);
  for (const x of [null, 7, {}, '']) assert.deepEqual(scriptsOf(x), []);
});

test('the rule asks nothing of any address but this site’s, frames nothing, sends no form, and names each script once', () => {
  const r = ruleOf({ scripts: ['a', 'b', 'a'] });
  assert.equal(r, `default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval' ${node('a')} ${node('b')}; worker-src 'self' blob:; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`);
  assert.doesNotMatch(part(r, 'script-src'), /unsafe-inline|unsafe-eval'.*unsafe-eval|https?:/); assert.equal(ruleOf(), ruleOf({ scripts: [] })); assert.equal(ruleOf({ scripts: [1, null, 'a'] }), ruleOf({ scripts: ['a'] }));
});

test('it can be let out to an address, and never by a word that would undo it', () => {
  assert.equal(part(ruleOf({ reach: ['https:', 'http://localhost:*', 'https://far.example.com:8443', 'https:'] }), 'connect-src'), "connect-src 'self' blob: https: http://localhost:* https://far.example.com:8443");
  assert.equal(part(ruleOf({ frames: ['blob:', 'https://a.example'] }), 'frame-src'), 'frame-src blob: https://a.example');
  for (const bad of ['*', "'unsafe-inline'", 'http:', 'data:', 'https://a.example; script-src *', 'https://a.example ', 'http://far.example', 'https://', '"', 7, null]) { assert.equal(ruleOf({ reach: [bad], frames: [bad] }), ruleOf()); }
  assert.equal(ruleOf({ reach: 'https:', frames: 'blob:' }), ruleOf());
});

test('the page carries it at the top of its head, before any script, once', () => {
  const p = locked(PAGE), at = p.indexOf('Content-Security-Policy'); assert.ok(at > 0 && at < p.indexOf('<script')); assert.ok(p.startsWith('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src'));
  for (const s of scriptsOf(p)) assert.ok(p.includes(seal(s))); assert.equal(p.split('Content-Security-Policy').length, 2); assert.equal(locked(p), p); assert.equal(locked(locked(p, { reach: ['https:'] })), p);
  assert.equal(p.replace(/<meta http-equiv[^>]*>\n/, ''), PAGE); assert.match(locked(PAGE, { reach: ['https:'] }), /connect-src 'self' blob: https:;/);
  assert.match(locked('<html><head lang="x"><title>t</title></head></html>'), /^<html><head lang="x">\n<meta http-equiv/); assert.match(locked('<p>no head</p>'), /^<meta http-equiv="Content-Security-Policy"[^>]*>\n<p>no head<\/p>$/);
  for (const x of [null, 3, undefined]) assert.match(locked(x, x), /^<meta http-equiv="Content-Security-Policy"/);
});

test('the scripts of a page it shows inside itself are named beside its own', () => {
  const p = locked(PAGE, { frames: ['blob:'], also: ['inner()', 7] }), own = scriptsOf(PAGE); assert.equal(part(p.match(/content="([^"]*)"/)[1], 'script-src'), `script-src 'self' blob: 'wasm-unsafe-eval' ${[...own, 'inner()'].map(seal).join(' ')}`); assert.equal(locked(PAGE, { also: 'inner()' }), locked(PAGE));
});

test('a script changed after the rule was put on is no longer one it names', () => {
  const p = locked(PAGE).replace('const a = 1;', 'const a = 2;'); assert.equal(scriptsOf(p).filter((s) => !p.includes(seal(s))).length, 1);
});

test('a bound worker starts from the page itself and imports the address, so the rule reaches it', async () => {
  const keep = { Worker: globalThis.Worker, location: Object.getOwnPropertyDescriptor(globalThis, 'location'), make: URL.createObjectURL }, made = [], blobs = [];
  globalThis.Worker = class { constructor(url, how) { made.push([url, how]); } }; Object.defineProperty(globalThis, 'location', { value: { href: 'https://a.example/tool/index.html' }, configurable: true }); URL.createObjectURL = (b) => { blobs.push(b); return 'blob:made'; };
  try {
    assert.ok(bound('./readers.js') instanceof globalThis.Worker); bound(new URL('https://a.example/x"y.js')); assert.deepEqual(made[0], ['blob:made', { type: 'module' }]); assert.equal(blobs[0].type, 'text/javascript');
    assert.equal(await blobs[0].text(), 'import "https://a.example/tool/readers.js";'); assert.equal(await blobs[1].text(), 'import "https://a.example/x%22y.js";');
  } finally { globalThis.Worker = keep.Worker; URL.createObjectURL = keep.make; if (keep.location) Object.defineProperty(globalThis, 'location', keep.location); else delete globalThis.location; }
});

test('the default export is the module', () => assert.deepEqual(Object.keys(L).sort(), ['bound', 'locked', 'ruleOf', 'scriptsOf', 'seal']));
