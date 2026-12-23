// seam-sw.js is this file as scripts/make-page.mjs builds it: the kernels inlined, then the mirror far end. As this
// site's service worker it answers only seam/evidence-receipts and lets every other request pass; started as a plain
// worker it answers the same two messages. It checks element claims against this store's own sources, and keeps its
// receipts and its signing key in this browser. Nothing leaves the machine.
/*KERNELS*/

const HERE = new URL('.', self.location.href);
const ROUTE = new URL('seam/evidence-receipts', HERE).pathname;
const IS_SERVICE = typeof ServiceWorkerGlobalScope !== 'undefined' && self instanceof ServiceWorkerGlobalScope;
const memory = { keys: null, ledger: [] };
let loading = null;

const open = () => new Promise((ok) => {
  try {
    const r = indexedDB.open('seam-mirror', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('keys'); r.result.createObjectStore('ledger'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch { ok(null); }
});
async function idb(name, mode, act) {
  const db = await open();
  if (!db) return undefined;
  return new Promise((ok) => {
    try {
      const tx = db.transaction(name, mode), req = act(tx.objectStore(name));
      tx.oncomplete = () => { db.close(); ok(req.result); };
      tx.onerror = () => { db.close(); ok(undefined); };
    } catch { ok(undefined); }
  });
}
async function keys() {
  if (memory.keys) return memory.keys;
  let k = await idb('keys', 'readonly', (s) => s.get('ed25519'));
  if (!k) { k = await FAREND.newKey(); await idb('keys', 'readwrite', (s) => s.put(k, 'ed25519')); }
  memory.keys = k;
  return k;
}
function world() {
  if (!loading) loading = (async () => {
    const get = async (p) => { const r = await fetch(new URL(p, HERE), { cache: 'no-cache' }); if (!r.ok) throw new Error(p); return (await r.text()).split('\r\n').join('\n'); };
    const manifest = JSON.parse(await get('sources/manifest.json')), controls = JSON.parse(await get('controls.json')).controls, texts = {};
    for (const m of manifest.sources) texts[m.file] = await get(m.file);
    return SEAMSTORE.worldOf(manifest, texts, controls);
  })().catch(() => { loading = null; return null; });
  return loading;
}
async function take(body) {
  const w = await world();
  const check = (record) => { if (!w) throw new Error('the sources could not be read'); return SEAMSTORE.judgeRecord(record, w); };
  let receipt = await FAREND.receive(body, { check, at: new Date().toISOString() });
  try { receipt = await FAREND.sign(receipt, await keys()); } catch { /* a browser without Ed25519 gets it unsigned */ }
  memory.ledger.push(receipt);
  await idb('ledger', 'readwrite', (s) => s.put(receipt, `${receipt.at}|${receipt.receipt_sha256}`));
  return receipt;
}
async function held() {
  const all = await idb('ledger', 'readonly', (s) => s.getAll());
  return { v: 'seam-ledger/1', endpoint: FAREND.NAME, receipts: (all || memory.ledger).slice(-50).reverse() };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function answer(request) {
  if (request.method === 'GET') return json(await held());
  if (request.method !== 'POST') return json({ why: 'POST one envelope, or GET the receipts held' }, 405);
  return json(await take(new Uint8Array(await request.arrayBuffer())));
}

if (IS_SERVICE) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
  self.addEventListener('fetch', (e) => {
    const u = new URL(e.request.url);
    if (u.origin === self.location.origin && u.pathname === ROUTE) e.respondWith(answer(e.request));
  });
} else {
  self.onmessage = async (e) => {
    const port = e.ports[0], m = e.data || {};
    port.postMessage(JSON.stringify(m.method === 'GET' ? await held() : await take(String(m.body))));
  };
}
