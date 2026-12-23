// seam-server.mjs — the same mirror far end over real HTTP, speaking seam/1 (seam/CONTRACT.md): POST one envelope to
// /evidence-receipts and get its signed receipt; GET lists what it holds. It also serves this repository, so the page
// can be opened from it. It checks element claims against this store's own sources. It listens on this machine only.
//   node tools/seam-server.mjs [port]     (8787 unless given)
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { join, normalize, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import FAREND from '../vendor/seam/farend.mjs';
import SEAMSTORE from '../kernel/seamstore.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]+$/, '');
export const ROUTE = '/evidence-receipts';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.md': 'text/plain', '.txt': 'text/plain', '.woff2': 'font/woff2' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true' };
const CAP = 65536;

export function world(root = ROOT) {
  const read = (p) => readFileSync(join(root, p), 'utf8').split('\r\n').join('\n');
  const manifest = JSON.parse(read('sources/manifest.json'));
  const texts = Object.fromEntries(manifest.sources.map((m) => [m.file, read(m.file)]));
  return SEAMSTORE.worldOf(manifest, texts, JSON.parse(read('controls.json')).controls);
}

// farEnd(root) → the request handler: its own key, its own receipts, its own checker
export async function farEnd(root = ROOT) {
  const keys = await FAREND.newKey(), ledger = [], w = world(root);
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', ...CORS }); res.end(JSON.stringify(body)); };
  const take = async (bytes) => {
    const receipt = await FAREND.sign(await FAREND.receive(bytes, { check: (r) => SEAMSTORE.judgeRecord(r, w), at: new Date().toISOString() }), keys);
    ledger.push(receipt);
    if (ledger.length > 50) ledger.shift();
    return receipt;
  };
  const file = (path, res) => {
    const rel = normalize(decodeURIComponent(path === '/' ? '/index.html' : path)).replace(/^[\\/]+/, ''), full = join(root, rel);
    const type = TYPES[extname(full)];
    if (!full.startsWith(root + sep) || rel.split(/[\\/]/).some((p) => p.startsWith('.')) || !type) { res.writeHead(404); return res.end('not found'); }
    try { if (!statSync(full).isFile()) throw new Error('not a file'); res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }); return res.end(readFileSync(full)); }
    catch { res.writeHead(404); return res.end('not found'); }
  };
  return (req, res) => {
    let path = '/';
    try { path = new URL(req.url, 'http://127.0.0.1').pathname; } catch { path = '/nothing'; }
    if (path !== ROUTE) {
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
      try { return file(path, res); } catch { res.writeHead(404); return res.end('not found'); }
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    if (req.method === 'GET') return send(res, 200, { v: 'seam-ledger/1', endpoint: FAREND.NAME, receipts: [...ledger].reverse() });
    if (req.method !== 'POST') return send(res, 405, { why: 'POST one envelope, or GET the receipts held' });
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > CAP) { send(res, 413, { why: 'too large to be one record' }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (size <= CAP) take(new Uint8Array(Buffer.concat(chunks))).then((r) => send(res, 200, r), () => send(res, 500, { why: 'the far end could not answer' })); });
    return undefined;
  };
}

export async function start(port = 8787, root = ROOT) {
  const server = createServer(await farEnd(root));
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await start(Number(process.argv[2]) || 8787);
  const { port } = server.address();
  console.log(`far end: http://127.0.0.1:${port}${ROUTE}\npage:    http://127.0.0.1:${port}/`);
}
