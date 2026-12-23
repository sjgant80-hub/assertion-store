// page.test.mjs — the page and its mirror far end are exactly their build; the page meets the house standard; nothing on
// it is dead; every link goes somewhere real; it carries the credits in full and no private shorthand; and it says no
// more than the sealed run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, stateNow, mirror, KERNELS, MIRROR, BAKED, body } from '../scripts/make-page.mjs';
import vm from 'node:vm';
import STANDARD from '../vendor/house/standard.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').split('\r\n').join('\n');
const seen = (h) => h.slice(h.indexOf('<body>'), h.indexOf('<script type="module">'));
const shown = (h) => seen(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

test('index.html is exactly the build of page/ and the kernels, baked from the run on file', async () => {
  assert.equal(read('data/state.json'), stateNow(ROOT), 'run node scripts/make-page.mjs');
  assert.equal(read('index.html'), await page(ROOT), 'run node scripts/make-page.mjs');
  for (const [ns, file] of KERNELS) assert.ok(read('index.html').includes(`const ${ns} = (() => {\n${body(read(file), file).code}\n`), `${file} is inlined as built`);
});

test('seam-sw.js, the mirror far end, is exactly the build of page/sw.js and its kernels, and it parses', () => {
  const sw = read('seam-sw.js');
  assert.equal(sw, mirror(ROOT), 'run node scripts/make-page.mjs');
  for (const [ns, file] of MIRROR) assert.ok(sw.includes(`const ${ns} = (() => {\n${body(read(file), file).code}\n`), `${file} is inlined as built`);
  assert.doesNotThrow(() => new vm.Script(sw));
});

test('the page meets the house standard, and nothing on it is dead', () => {
  const html = read('index.html'), r = STANDARD.check(html);
  assert.equal(r.pass, true, r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
  const template = read('page/template.html'), app = `${read('page/seam.js')}\n${read('page/app.js')}`, ids = [...template.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const m of template.matchAll(/<button[^>]*\sid="([^"]+)"/g)) assert.ok(app.includes(`$('${m[1]}').addEventListener('click'`), `the button #${m[1]} does nothing`);
  for (const m of template.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(m[1]), `a link goes to #${m[1]}`);
  for (const id of BAKED) assert.ok(ids.includes(id), `the build bakes #${id}, which is not on the page`);
  for (const m of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(m[1]), `the script asks for #${m[1]}`);
  for (const m of seen(html).matchAll(/href="([^"#][^"]*)"/g)) if (!/^https?:/.test(m[1])) assert.ok(existsSync(join(ROOT, m[1])), `a link goes to ${m[1]}, which is not in the repository`);
  assert.ok(!/[\u03ba\u03c6\u25ca]|torus|\bkar-mind\b|si-didy|claudedidy|konomif/i.test(shown(html)), 'no private shorthand on the page');
});

test('the credits are on the page in full', () => {
  const text = shown(read('index.html'));
  assert.ok(text.includes('Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "From GEP Stabilization to Dual-Map Ethical Reasoning," Derivation v0.2.'));
  assert.ok(text.includes('Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026.'));
  assert.ok(text.includes('Powered by the Konomi architecture, created by Thomas Frumkin.'));
});

test('the page as it stands says what the sealed run says, and no more', () => {
  const s = JSON.parse(read('data/state.json')), run = JSON.parse(read('data/run.json')), text = shown(read('index.html'));
  assert.deepEqual(s.verdicts, run.verdicts);
  for (const v of s.verdicts) assert.ok(text.includes(v.name) && text.includes(v.result), `${v.id} is on the page with its result`);
  assert.ok(text.includes(`${run.summary.retained.toLocaleString('en-GB')} kept`) && text.includes(`${run.summary.outstanding} waiting`));
  assert.equal(s.waiting.length, run.summary.outstanding);
  for (const w of s.waiting) assert.ok(text.includes(w.label) && text.includes(`PubChem says "${w.value}"`), `${w.label} waits on the page`);
  assert.equal(s.seal.sha256, run.seal); assert.equal(s.seal.holds, true);
  const pass = run.verdicts.filter((v) => v.pass === true).length;
  assert.ok(text.includes(`${pass} of ${run.verdicts.length} claims passed`));
});
