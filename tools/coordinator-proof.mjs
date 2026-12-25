// coordinator-proof.mjs — the coordinator's sealed test, round three (coordinator/proof-3): take the readings, work out the result, and check it. Rounds one and two (coordinator/proof, coordinator/proof-2) are each checked in the tree they were made with: .github/workflows/gate.yml.
//   node tools/coordinator-proof.mjs --read <pack> <folder of the readers' files>     the readings that count: real Chrome, desk.mjs and readers.js, one pack (writes readings/<pack>.json; never twice)
//   node tools/coordinator-proof.mjs --rule      works the result out from the readings and writes run.json
//   node tools/coordinator-proof.mjs --check     CI: the claims, files, questions and judge are the ones that were sealed, and the files are the ones locked before the rule was written; the pages are the files; and the result, worked out again here, is run.json exactly
//   node tools/coordinator-proof.mjs --words     writes the result's one sentence into coordinator/measured.mjs, which the products carry
//   node tools/coordinator-proof.mjs --seal      writes SEAL.json, once
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, normalize, extname, sep, resolve } from 'node:path';
import { chrome } from './walk/chrome.mjs';
import { setOf } from '../coordinator/desk.mjs';
import { PACKS, filesOf, measure, ruling } from '../coordinator/proof-3/score.mjs';
import { corrected } from '../coordinator/proof-3/labels.mjs';
import { file } from '../coordinator/proof-3/words.mjs';

const ROOT = normalize(join(import.meta.dirname, '..')), PROOF = process.env.PROOF ? resolve(process.env.PROOF) : join(ROOT, 'coordinator', 'proof-3'), at = (...f) => join(PROOF, ...f), json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [cmd, ...args] = process.argv.slice(2), sha = (b) => createHash('sha256').update(b).digest('hex'), lf = (f) => sha(readFileSync(f, 'utf8').replace(/\r\n/g, '\n')), stop = (m) => { console.error(m); process.exit(1); };
const names = PACKS.filter((n) => existsSync(at('packs', `${n}.questions.json`)));

export async function read(name, models) {
  const out = at('readings', `${name}.json`); if (existsSync(out)) stop(`${name} has been read: it is read once`);
  const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' }, places = [['/proof/', PROOF + sep], ['/models/', resolve(models) + sep], ['/', ROOT + sep]];
  const server = createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), [pre, dir] = places.find(([k]) => p.startsWith(k)), f = normalize(join(dir, p.slice(pre.length))); try { if (!f.startsWith(dir)) throw 0; const b = readFileSync(f); r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const site = `http://127.0.0.1:${server.address().port}`, c = await chrome({ width: 700, height: 500 });
  await c.goto(`${site}/coordinator/proof-3/read.html`); await c.until('window.ready', 20); await c.run(`void go('/proof/packs', ${JSON.stringify(name)}, '/models/')`); await c.until('window.out || window.failed', 900);
  const failed = await c.run('window.failed || null'), got = await c.run('window.out'), mine = c.requests, traffic = { requests: mine.length, elsewhere: mine.filter((r) => !r.url.startsWith(`${site}/`) && !r.url.startsWith(`blob:${site}/`) && !r.url.startsWith('data:')).length, bodies: mine.filter((r) => r.body).length };
  await c.close(); server.close(); if (failed) stop(`${name}: ${failed}`);
  mkdirSync(at('readings'), { recursive: true }); writeFileSync(out, JSON.stringify({ v: 'coordinator-readings/2', pack: name, on: 'headless Chrome, readers.js', ...got, traffic }) + '\n');
  const ms = (k) => got.rows.map((r) => r.ms[k]).sort((a, b) => a - b)[got.rows.length >> 1]; console.log(name, got.rows.length, 'questions; a look takes', ms(0), 'ms, a line', ms(1), 'ms;', JSON.stringify(traffic));
}

async function result() {
  const audit = existsSync(at('packs', 'corrections.json')) ? json(at('packs', 'corrections.json')) : [];     // the locked question files are never edited: what the audit corrected stands beside them
  const packs = names.map((name) => ({ name, pages: json(at('packs', `${name}.pages.json`)), ...corrected(json(at('packs', `${name}.questions.json`)), audit, name), readings: json(at('readings', `${name}.json`)) }));
  const second = Object.fromEntries(names.filter((n) => existsSync(at('node', `${n}.json`))).map((n) => [n, json(at('node', `${n}.json`))])), traffic = packs.map((p) => p.readings.traffic).reduce((a, b) => ({ requests: a.requests + b.requests, elsewhere: a.elsewhere + b.elsewhere, bodies: a.bodies + b.bodies }));
  const was = json(at('before.json')), before = { rule: was.rule, readings: Object.fromEntries(names.map((n) => [n, json(at('before', `${n}.json`))])) };     // round two's reader on the same questions (claim C13)
  const measured = await measure(packs, second, traffic, setOf, before); return { ...measured, claims: ruling(measured) };
}

// what must never change after the seal, and the kernels as they stood then: a kernel may be mended later, and then --check shows that it still gives this very result
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])), rel = (f) => f.slice(ROOT.length + 1).split(sep).join('/');
const fixed = () => [at('CLAIMS.md'), at('AUDIT.md'), at('score.mjs'), at('labels.mjs'), ...walk(at('packs'))].map(rel).sort();
const KERNELS = ['reading', 'kind', 'other', 'stands', 'links', 'ladder', 'desk', 'worker'].map((k) => `coordinator/${k}.mjs`).concat('coordinator/readers.js', 'coordinator/models.json', 'coordinator/vendor/SOURCE.json', 'coordinator/proof-3/reread.mjs', 'coordinator/proof-3/node.mjs', 'coordinator/proof-3/before.json', 'record/record.mjs');
const marks = (list) => Object.fromEntries(list.map((f) => [f, lf(join(ROOT, f))]));

if (cmd === '--read') await read(args[0], args[1]);
else if (cmd === '--rule') { const r = await result(); writeFileSync(at('run.json'), JSON.stringify(r, null, 1) + '\n'); for (const c of r.claims) console.log(`${c.pass ? 'PASS' : 'RED '} ${c.id}  ${c.got}   (bar: ${c.bar})`); }
else if (cmd === '--words') { writeFileSync(join(ROOT, 'coordinator', 'measured.mjs'), file(json(at('run.json')))); console.log('coordinator/measured.mjs written'); }
else if (cmd === '--seal') { if (existsSync(at('SEAL.json'))) stop('it is sealed already: a test is sealed once'); if (['readings', 'node', 'before'].some((d) => existsSync(at(d)))) stop('there are readings on file: a test is sealed before it is read'); writeFileSync(at('SEAL.json'), JSON.stringify({ v: 'coordinator-seal/3', fixed: marks(fixed()), kernels: marks(KERNELS) }, null, 1) + '\n'); console.log('sealed', Object.keys(marks(fixed())).length, 'files and', KERNELS.length, 'kernels'); }
else if (cmd === '--check') {
  if (!existsSync(at('SEAL.json'))) { console.log('not sealed yet'); process.exit(0); }
  const seal = json(at('SEAL.json')), now = marks(fixed()), bad = [...new Set([...Object.keys(seal.fixed), ...Object.keys(now)])].filter((f) => seal.fixed[f] !== now[f]); if (bad.length) stop(`changed since the seal: ${bad.join(', ')}`);
  if (existsSync(at('packs', 'LOCK.json'))) { const L = json(at('packs', 'LOCK.json')).files, moved = Object.keys(L).filter((f) => !existsSync(at('packs', f)) || sha(readFileSync(at('packs', f))) !== L[f]); if (moved.length) stop(`not the files that were locked before the rule was written: ${moved.join(', ')}`); }
  for (const n of names) { const sq = (s) => s.replace(/\s+/g, ' ').trim(), F = filesOf(json(at('packs', `${n}.pages.json`))); for (const f of readdirSync(at('packs', n))) if (!F.has(f) || sq(F.get(f).text) !== sq(readFileSync(at('packs', n, f), 'utf8'))) stop(`${n}: the pages of ${f} are not the file`); }
  const later = KERNELS.filter((f) => seal.kernels[f] !== lf(join(ROOT, f)));
  if (!existsSync(at('run.json'))) { console.log('sealed, and not read yet'); process.exit(0); }
  if (JSON.stringify(await result(), null, 1) !== readFileSync(at('run.json'), 'utf8').replace(/\r\n/g, '\n').trimEnd()) stop('the result worked out here is not the one on file');
  if (readFileSync(join(ROOT, 'coordinator', 'measured.mjs'), 'utf8').replace(/\r\n/g, '\n') !== file(json(at('run.json')))) stop('coordinator/measured.mjs does not say what run.json says: run --words');
  console.log(`the seal holds, and the result comes out the same here${later.length ? ` (mended since: ${later.join(', ')})` : ''}`);
} else if (cmd) stop(`no such step: ${cmd}`);
