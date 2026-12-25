// make-page.mjs — build index.html in two steps (the house kit's builder, as vendored from genesis-seed), and
// seam-sw.js, the seam's mirror far end as a service worker, from page/sw.js and the same kernels.
//   1 build()   page/template.html with every kernel inlined byte for byte in its own scope (its import lines rewritten
//               to read the scopes before it, its "export " keywords and default-export line dropped), then the page script
//   2 bake()    run that same page script here, over a stand-in for the page, and write what it renders (every number,
//               receipt and row from the records) into the HTML. So the page reads the same with scripts off,
//               and nothing ships as a bare placeholder: a value no run has measured says so.
// Before either, it writes data/state.json: what tools/state.mjs works out from the records on file, with no model.
// In the browser the script renders again from the same data. test/page.test.mjs checks index.html is this build exactly.
//   node scripts/make-page.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { state } from '../tools/state.mjs';
import { locked } from '../page/lock.mjs';

// [namespace, file] in dependency order; each module may import only from the ones above it
export const KERNELS = [
  // the house kit (the crystal and the motion), as vendored
  ['CRYSTAL', 'vendor/house/crystal.js'], ['HOUSE', 'vendor/house/house.js'],
  // the store's own gated kernels, in the order they import each other
  ['SHA256', 'kernel/sha256.mjs'], ['ELEMENTS', 'kernel/elements.mjs'], ['STORE', 'kernel/store.mjs'], ['JUDGE', 'kernel/claims.mjs'], ['RUN', 'kernel/run.mjs'], ['MANIFEST', 'kernel/manifest.mjs'], ['COST', 'kernel/cost.mjs'],
  // the seam: the one record, the sender, the far end and the drill that attacks both (vendored, pinned by hash)
  ['NODECRYPTO', 'page/nodecrypto.mjs'], ['ASSERTION', 'vendor/seam/assertion.mjs'], ['SEAM', 'vendor/seam/crossing.mjs'], ['FAREND', 'vendor/seam/farend.mjs'], ['DRILL', 'vendor/seam/drill.mjs'],
];
// the mirror far end: what seam-sw.js carries, in dependency order
export const MIRROR = [...['SHA256', 'ELEMENTS', 'STORE', 'MANIFEST', 'NODECRYPTO', 'ASSERTION', 'FAREND'].map((ns) => KERNELS.find(([k]) => k === ns)), ['SEAMSTORE', 'kernel/seamstore.mjs']];
const ALIAS = { 'node:crypto': 'NODECRYPTO' };
// what bake() writes into the page: these ids, and every data-bind
export const BAKED = ['facet', 'subLine', 'provedLine', 'receipts', 'readLine', 'waiting', 'claimStack', 'boxLine', 'boxStack', 'sealLine', 'bars', 'trace', 'simStack', 'drillStack', 'manifestBox', 'seamStats'];
const LF = (s) => s.split('\r\n').join('\n');
// nsOf(spec, from) → the scope an import reads: the kernel at that exact path, else the one file of that name
const nsOf = (spec, from) => {
  if (ALIAS[spec]) return ALIAS[spec];
  const path = posix.normalize(posix.join(posix.dirname(from), spec)), name = spec.split('/').pop();
  const hit = KERNELS.find(([, f]) => f === path) || KERNELS.find(([, f]) => f.split('/').pop() === name);
  if (!hit) throw new Error(`${from}: cannot inline the import of ${spec}`);
  return hit[0];
};
// rewrite(line, from) → the import line as a read of an earlier scope, or null when the line is not an import
export function rewrite(line, from) {
  let m = line.match(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)';\s*$/);
  if (m) return `const { ${m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/^(\w+)\s+as\s+(\w+)$/, '$1: $2')).join(', ')} } = ${nsOf(m[2], from)};`;
  m = line.match(/^import\s+(\w+)\s+from\s+'([^']+)';\s*$/);
  // a kernel imported under its own scope name needs no line: the scope above is already in reach under that name
  if (m) return m[1] === nsOf(m[2], from) ? `// ${m[1]}: the scope above, under the same name` : `const ${m[1]} = ${nsOf(m[2], from)};`;
  // a default and named imports on one line: both read the same scope
  m = line.match(/^import\s+(\w+)\s*,\s*\{([^}]*)\}\s+from\s+'([^']+)';\s*$/);
  if (m) return `const ${m[1]} = ${nsOf(m[3], from)}; ${rewrite(`import {${m[2]}} from '${m[3]}';`, from)}`;
  return null;
}
// body(src, file) → the module as page code, and the names it exports. A line that only passes on another module's
// names (export { a, b };) is dropped: those names are read from that module's own scope.
export function body(src, file) {
  const names = [...LF(src).matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
  const code = LF(src).split('\n').filter((l) => !l.startsWith('export default ') && !/^export\s*\{[^}]*\}\s*;?\s*$/.test(l)).map((l) => rewrite(l, file) ?? l).join('\n').replace(/^export /gm, '').trim();
  return { code, names };
}
const reader = (root) => (p) => LF(readFileSync(`${root}/${p}`, 'utf8'));
const inline = (read, list) => list.map(([ns, file]) => {
  const { code, names } = body(read(file), file);
  return `// ${file}, inlined byte for byte (imports read the scopes above; export removed)\nconst ${ns} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
}).join('\n\n');
export function build(root = '.') {
  const read = reader(root);
  return read('page/template.html').replace('/*HOUSE_CSS*/', () => read('vendor/house/house.css').trim()).replace('/*KERNELS*/', () => inline(read, KERNELS)).replace('/*SEAMAPP*/', () => read('page/seam.js').trim()).replace('/*APP*/', () => read('page/app.js').trim());
}
/** mirror(root) → seam-sw.js as it should read now. */
export function mirror(root = '.') {
  const read = reader(root);
  return read('page/sw.js').replace('/*KERNELS*/', () => inline(read, MIRROR));
}

const escText = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
let runs = 0;
// bake(html, root) → the html with what the page script renders written into it
export async function bake(html, root = '.') {
  const made = new Map(), binds = new Map();
  const initial = {};
  for (const m of html.matchAll(/<input[^>]*\sid="([^"]+)"[^>]*>/g)) initial[m[1]] = (m[0].match(/\svalue="([^"]*)"/) || [, ''])[1];
  for (const m of html.matchAll(/<select[^>]*\sid="([^"]+)"[^>]*>\s*<option value="([^"]*)"/g)) initial[m[1]] = m[2];
  for (const m of html.matchAll(/<textarea[^>]*\sid="([^"]+)"[^>]*>([^<]*)<\/textarea>/g)) initial[m[1]] = m[2];
  const stub = (key, into) => {
    if (into.has(key)) return into.get(key);
    const e = { id: key, _html: null, value: initial[key] ?? '', style: {}, dataset: {}, disabled: false, addEventListener() {}, click() {}, querySelector() { return stub(`${key}/child`, new Map()); } };
    Object.defineProperty(e, 'innerHTML', { get() { return e._html ?? ''; }, set(v) { e._html = String(v); } });
    Object.defineProperty(e, 'textContent', { get() { return e._html ?? ''; }, set(v) { e._html = escText(v); } });
    into.set(key, e);
    return e;
  };
  const doc = {
    documentElement: { dataset: {} }, getElementById: (id) => stub(id, made), addEventListener() {}, createElement: () => stub('created', new Map()),
    querySelectorAll: (sel) => { const m = sel.match(/^\[data-bind="([^"]+)"\]$/); return m ? [stub(m[1], binds)] : []; },
  };
  const g = globalThis, keep = { document: g.document, window: g.window, fetch: g.fetch, ls: Object.getOwnPropertyDescriptor(g, 'localStorage') };
  const local = { getItem: () => null, setItem() {}, removeItem() {} };
  g.document = doc; g.window = g; g.__baking = true;      // the page script reads nothing live while it is being baked
  try { Object.defineProperty(g, 'localStorage', { value: local, configurable: true, writable: true }); } catch { /* the script guards every use */ }
  g.fetch = async (p) => { try { const text = readFileSync(`${root}/${p}`, 'utf8'); return { ok: true, json: async () => JSON.parse(text), text: async () => text }; } catch { return { ok: false, json: async () => null, text: async () => '' }; } };
  try {
    const code = html.slice(html.indexOf('<script type="module">') + 22, html.lastIndexOf('</script>'));
    await import('data:text/javascript;base64,' + Buffer.from(`${code}\n// bake ${++runs}`).toString('base64'));
    await g.__build.ready;
  } finally {
    g.document = keep.document; g.window = keep.window; g.fetch = keep.fetch;
    delete g.__baking;
    try { if (keep.ls) Object.defineProperty(g, 'localStorage', keep.ls); else delete g.localStorage; } catch { /* leave it */ }
  }
  let out = html;
  const put = (attr, key, value) => {
    const re = new RegExp(`(<([a-z0-9]+)\\b[^>]*\\s${attr}="${key.replace(/[.$]/g, '\\$&')}"[^>]*>)[^<]*(</\\2>)`, 'g');
    let n = 0;
    out = out.replace(re, (m, open, tag, close) => { n++; return open + value + close; });
    if (n === 0) throw new Error(`bake: no plain-text element on the page for ${attr}="${key}"`);
  };
  for (const id of BAKED) { const e = made.get(id); if (!e || e._html === null) throw new Error(`bake: the script rendered nothing into #${id}`); put('id', id, e._html); }
  for (const [key, e] of binds) if (e._html !== null) put('data-bind', key, e._html);
  return out;
}
/** stateNow(root) → data/state.json as it should read now. */
export const stateNow = (root = '.') => JSON.stringify(state(root), null, 1) + '\n';
// the lock goes on last: it names every script as it now stands. This page alone may ask an outside address, because its visitor types one: the far end that gets the one record
export async function page(root = '.') { return locked(await bake(build(root), root), { reach: ['https:', 'http://localhost:*', 'http://127.0.0.1:*'] }); }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('data', { recursive: true });
  writeFileSync('data/state.json', stateNow());
  writeFileSync('index.html', await page());
  writeFileSync('seam-sw.js', mirror());
  console.log('data/state.json written · index.html built and baked · seam-sw.js built');
}
