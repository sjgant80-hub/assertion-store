// node.mjs — the same readings on a second runtime: the readers' own files (models.json, each checked by its SHA-256) in onnxruntime-node, where the products run them in the browser's WebAssembly. The cutter, the
// tokenizer, the ranking and the reading are the same kernels. An answer that hung on the machine it was read on would show here.
//   node coordinator/proof-2/node.mjs <pack> <folder of the readers' files> <folder that holds node_modules/onnxruntime-node> [folder of the packs]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { openFiles, look, pointAt } from '../reading.mjs';
import { setOf } from '../desk.mjs';
import { docsOf, encodeDocs, encodeQuery } from '../vendor/privilege/src/meaning.mjs';
import { readClause } from '../vendor/privilege/src/verify.mjs';
import { makeTokenizer } from '../vendor/privilege/src/wordpiece.mjs';
import { RULE } from '../ladder.mjs';
import { asked } from './score.mjs';
import { kept, slim, toRead } from './reread.mjs';

const [name, from, runtime, packs = join(import.meta.dirname, 'packs')] = process.argv.slice(2), M = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'models.json'), 'utf8'));
const file = (m) => { const b = readFileSync(join(from, m.url)); if (createHash('sha256').update(b).digest('hex') !== m.sha256) throw new Error(`${m.url} is not the file on the list`); return b; };
const ort = createRequire(resolve(runtime, 'x.js'))('onnxruntime-node'), start = (b) => ort.InferenceSession.create(new Uint8Array(b), { intraOpNumThreads: 3, graphOptimizationLevel: 'all' });
const pieces = file(M.vocab).toString('utf8').split('\n').map((s) => s.replace(/\r$/, '')); if (pieces.at(-1) === '') pieces.pop();
const tok = makeTokenizer(pieces), finder = await start(file(M.finder)), reader = await start(Buffer.concat(M.reader.parts.map((p) => gunzipSync(file(p)))));
const run = (s, ids, types) => { const t = (a) => new ort.Tensor('int64', BigInt64Array.from(a, (v) => BigInt(v)), [1, ids.length]); return s.run({ input_ids: t(ids), attention_mask: t(ids.map(() => 1)), token_type_ids: t(types) }); };
const find = async (ids) => (await run(finder, ids, ids.map(() => 0)))[finder.outputNames[0]].data, judge = async (ids, types) => { const o = await run(reader, ids, types); return { state: Array.from(o.state.data), start: o.start.data, end: o.end.data }; };
const at = (k) => JSON.parse(readFileSync(join(packs, `${name}.${k}.json`), 'utf8')), pages = at('pages'), F = openFiles(pages), meaning = new Map(), rows = [];
for (const d of await encodeDocs(tok, pieces, find, docsOf(F.units))) { if (!meaning.has(d.id)) meaning.set(d.id, new Map()); meaning.get(d.id).set(d.k, d.vecs); }
for (const q of asked(at('questions'))) {
  const s = kept({ ...look(F, q, { q: await encodeQuery(tok, pieces, find, q), meaning }), open: true }), reads = {};
  for (const id of toRead(s, RULE.depth)) { const r = await readClause({ tok, run: judge, pin: M.reader.pin, question: q, item: F.units[id] }); reads[id] = r ? { verdict: r.verdict, score: r.score, line: slim(pointAt(F, id, r, q)) } : { verdict: 'REFUSE', score: 0, line: null }; }
  rows.push({ q, look: s, reads });
}
mkdirSync(join(packs, '..', 'node'), { recursive: true }); writeFileSync(join(packs, '..', 'node', `${name}.json`), JSON.stringify({ v: 'coordinator-readings/2', pack: name, on: `onnxruntime-node ${ort.env.versions?.node ?? ''}`.trim(), set: await setOf(pages), rows }, null, 0) + '\n');
console.log(name, F.units.length, 'lines', rows.length, 'questions');
