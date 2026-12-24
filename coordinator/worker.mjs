// worker.mjs — the two readers at work, in a worker of their own. tools/build-readers.mjs puts it into one file (readers.js) with the kernels it stands on, and a product starts that file.
// It holds the pages it was last given, cut into lines. It fetches nothing until it is told to open the readers; then it takes their files from one address, checks the SHA-256 of every one against the list it was
// built with (models.json), and keeps them in this browser. It tells the page of every request before it makes it ({ request }), so a page that counts its calls can count these. The pages and the questions come in by message and lines go back by message: they are never in an address or in the body of a request.
//   files { pages }          → { lines }                            the pages to read, until others are given
//   open { base }            → { open, cores }                     the readers, from base (an address on this site); progress { got, of } on the way
//   look { question }        → the small reader's look (reading.mjs), with open: whether its model took part; progress { read, of } while it reads the pages for the first time
//   read { question, id }    → { verdict, score, line }            the deeper reader on one line
import { openFiles, nearestByWords, look, pointAt } from './reading.mjs';
import { docsOf, encodeDocs, encodeQuery } from './vendor/privilege/src/meaning.mjs';
import { readClause } from './vendor/privilege/src/verify.mjs';
import { makeTokenizer } from './vendor/privilege/src/wordpiece.mjs';

// models: /*MODELS*/ — the list is put in by the build
export const ALL = 800;        // up to this many sentences every one is read by the small reader; over it, those of the lines nearest by words
export const NEAREST = 40;     // how many lines that is
const post = (m) => self.postMessage(m), hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const digest = async (b) => hex(await self.crypto.subtle.digest('SHA-256', b));
let F = null, ort = null, tok = null, pieces = null, finder = null, reader = null, base = '', helpers = [];
const known = new Map();       // a sentence is put through the model once, whichever file it is in

const store = async () => { try { return await caches.open(MODELS.cache); } catch { return null; } };
async function bytesOf(resp, onPart) {
  const rd = resp.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onPart(got); }
  const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}
// one file, from this browser or from the address: its SHA-256 must be the one on the list. A kept copy that does not match is fetched again and replaced
async function file(m, onPart) {
  const url = base + m.url, c = await store();
  for (const kept of [true, false]) {
    if (!kept) post({ request: url });
    const r = kept ? c && await c.match(url) : await fetch(url);
    if (!r) continue;
    if (!r.ok) throw new Error(`the readers are not at this address (${r.status})`);
    const b = await bytesOf(r, onPart);
    if (await digest(b) === m.sha256) { if (!kept && c) { try { await c.put(url, new Response(b)); } catch { /* no room to keep it: it works all the same */ } } return b; }
  }
  throw new Error('the readers at this address are not the ones this tool was tested with');
}
const opened = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const size = (m) => (m.parts || [m]).reduce((t, p) => t + p.bytes, 0);
async function whole(m, onPart) {
  if (!m.parts) return file(m, onPart);
  const all = new Uint8Array(m.bytes); let at = 0, came = 0;
  for (const p of m.parts) { const b = await opened(await file(p, (got) => onPart(came + got))); came += p.bytes; if (at + b.length <= all.length) all.set(b, at); at += b.length; }
  if (at !== all.length || await digest(all) !== m.sha256) throw new Error('the deeper reader did not arrive whole');
  return all;
}

const run = async (session, ids, types) => { const t = (a) => new ort.Tensor('int64', BigInt64Array.from(a, (v) => BigInt(v)), [1, ids.length]); return session.run({ input_ids: t(ids), attention_mask: t(ids.map(() => 1)), token_type_ids: t(types) }); };
const find = async (ids) => { const o = await run(finder, ids, ids.map(() => 0)); return o[finder.outputNames[0]].data; };
const judge = async (ids, types) => { const o = await run(reader, ids, types); return { state: Array.from(o.state.data), start: o.start.data, end: o.end.data }; };

async function begin({ both }, onPart = () => {}) {
  const list = [MODELS.vocab, ...MODELS.runtime, MODELS.finder, ...(both ? [MODELS.reader] : [])], of = list.reduce((t, m) => t + size(m), 0); let before = 0;
  const take = async (m) => { const b = await whole(m, (got) => onPart(before + got, of)); before += size(m); return b; }, held = (b, type) => URL.createObjectURL(new Blob([b], { type }));
  pieces = new TextDecoder().decode(await take(MODELS.vocab)).split('\n').map((s) => s.replace(/\r$/, '')); if (pieces[pieces.length - 1] === '') pieces.pop();
  tok = makeTokenizer(pieces);
  const [main, loader, engine] = [await take(MODELS.runtime[0]), await take(MODELS.runtime[1]), await take(MODELS.runtime[2])];
  ort = await import(held(main, 'text/javascript'));
  ort.env.wasm.wasmPaths = { mjs: held(loader, 'text/javascript'), wasm: held(engine, 'application/wasm') };     // it runs from the very bytes that were checked
  ort.env.wasm.numThreads = self.crossOriginIsolated && both ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  const start = async (m) => ort.InferenceSession.create(await take(m), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  finder = await start(MODELS.finder);
  if (both) reader = await start(MODELS.reader);
}

// helpers: the same file again, with the small reader only. Pages are read a sentence at a time, so four readers take a quarter of the time; where the browser starts none, this one does it all
function helper() {
  const w = new Worker(self.location.href, { type: 'module' }), wait = new Map(); let n = 0;
  w.onmessage = (e) => { if (e.data.request) { post(e.data); return; } const p = wait.get(e.data.id); if (!p || e.data.progress) return; wait.delete(e.data.id); if (e.data.ok) p.y(e.data.result); else p.n(new Error(e.data.error)); };
  w.onerror = () => { for (const p of wait.values()) p.n(new Error('a helper stopped')); wait.clear(); };
  return { ask: (cmd, args) => new Promise((y, no) => { wait.set(++n, { y, n: no }); w.postMessage({ id: n, cmd, args }); }), end: () => w.terminate() };
}
async function hire() {
  const cores = navigator.hardwareConcurrency || 2, room = (navigator.deviceMemory || 8) >= 8, want = self.crossOriginIsolated || !room ? 0 : Math.max(0, Math.min(3, Math.floor(cores / 2) - 1));
  const made = await Promise.all(Array.from({ length: want }, async () => { let h = null; try { h = helper(); await h.ask('help', { base }); return h; } catch { if (h) h.end(); return null; } }));
  helpers = made.filter(Boolean);
}

async function learn(docs, onRead) {
  const todo = [...new Map(docs.filter((d) => !known.has(d.text)).map((d) => [d.text, d])).values()], of = todo.length; let at = 0, done = 0;
  const mine = { ask: (_, { docs: some }) => encodeDocs(tok, pieces, find, some) };
  await Promise.all([mine, ...helpers].map(async (h) => {
    while (at < todo.length) {
      const some = todo.slice(at, at + 4); at += some.length;
      let out; try { out = await h.ask('embed', { docs: some }); } catch { out = await mine.ask('embed', { docs: some }); }
      out.forEach((d) => known.set(d.text, d.vecs)); done += some.length; onRead(done, of);
    }
  }));
}

const handlers = {
  async files({ pages }) { F = openFiles(pages); F.docs = docsOf(F.units); return { lines: F.units.length }; },
  async open({ base: at }, tell) { if (!reader) { base = at; await begin({ both: true }, (got, of) => tell({ got, of })); await hire(); } return { open: true, cores: ort.env.wasm.numThreads + helpers.length }; },
  async help({ base: at }) { base = at; await begin({ both: false }); return true; },
  async embed({ docs }) { return encodeDocs(tok, pieces, find, docs); },
  async look({ question }, tell) {
    if (!reader) return { ...look(F, question), open: false };
    const near = F.docs.length > ALL ? new Set(nearestByWords(F, question, NEAREST)) : null, docs = near ? F.docs.filter((d) => near.has(d.id)) : F.docs, meaning = new Map();
    await learn(docs, (read, of) => tell({ read, of }));
    for (const d of docs) { if (!meaning.has(d.id)) meaning.set(d.id, new Map()); meaning.get(d.id).set(d.k, known.get(d.text)); }
    return { ...look(F, question, { q: await encodeQuery(tok, pieces, find, question), meaning }), open: true };
  },
  async read({ question, id }) {
    const r = await readClause({ tok, run: judge, pin: MODELS.reader.pin, question, item: F.units[id] });
    return r ? { verdict: r.verdict, score: r.score, line: pointAt(F, id, r, question) } : { verdict: 'REFUSE', score: 0, line: null };
  },
};
let busy = null;     // a failure deep in the runtime that nobody catches is reported as this one's, so the page is never left waiting
self.addEventListener('unhandledrejection', (e) => { if (busy !== null) post({ id: busy, ok: false, error: String((e.reason && e.reason.message) || e.reason) }); });
self.onmessage = async (e) => {
  const { id, cmd, args } = e.data; busy = id;
  try { post({ id, ok: true, result: await handlers[cmd](args || {}, (progress) => post({ id, progress })) }); } catch (err) { post({ id, ok: false, error: String((err && err.message) || err) }); }
};
