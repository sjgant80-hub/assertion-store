// meaning.mjs — ranking a matter's clauses by what they MEAN, with a small public late-interaction model (answerai-colbert-small-v1, Apache-2.0, 33 million parameters, 34 MB as int8)
// that runs in the lawyer's own tab. The model turns a text into one 96-number vector per word-piece; a question is matched to a passage by MaxSim: each of the question's pieces
// takes the best match among the passage's pieces, and the scores are averaged. This file is the arithmetic and the rules around it; the model itself is run by the page's worker
// (or by tools/colbert.mjs in node) and hands vectors in. Nothing here writes a word: whatever is chosen is a sentence of a file, quoted as it stands.
//   queryIds / docIds / keepMask   what the model is fed, and which of its outputs count
//   rows(data, n)                  the model's output as unit-length rows
//   docsOf(items)                  the passages to read: each clause's sentences, with the clause's section heading in front
//   maxsim(q, d)                   one question against one passage
//   rank(q, docs)                  every clause scored by its best sentence, best first
//   queryPlan / encodeQuery / encodeDocs   the question and the passages put through the model (the model is handed in as run)
//   softCoverage(...)              the share of the question's words a clause meets, by its words or by its meaning
// Pure and total: hostile input never throws.
import { sentences } from '../vendor/weave/src/recall.mjs';
import { basic } from './wordpiece.mjs';
import { stem, met } from './ground.mjs';

export const DIM = 96, Q_PREFIX = 1, D_PREFIX = 2, CLS = 101, SEP = 102, Q_LEN = 32, D_LEN = 300;
export const SKIP = new Set([...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~']);
export const MIN_SENTENCE = 12;   // a sentence shorter than this is joined to the one before it
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

/** queryIds(tok, text) → what the model reads for a question: [CLS] [Q] pieces [SEP], at most Q_LEN long */
export const queryIds = (tok, text) => [CLS, Q_PREFIX, ...tok.encode(str(text), Q_LEN - 3), SEP];
/** docIds(tok, text) → what the model reads for a passage: [CLS] [D] pieces [SEP], at most D_LEN long */
export const docIds = (tok, text) => [CLS, D_PREFIX, ...tok.encode(str(text), D_LEN - 3), SEP];
/** keepMask(pieces, ids) → which positions count: the pieces of the text itself, not [CLS], the marker, [SEP] or a punctuation mark */
export const keepMask = (pieces, ids) => arr(ids).map((id, i) => i >= 2 && i < ids.length - 1 && !SKIP.has(arr(pieces)[id]));

const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);

/** rows(data, n, mask) → the model's n output rows of DIM numbers as unit-length rows, those the mask keeps */
export function rows(data, n, mask) {
  return Array.from({ length: n }, (_, i) => i).filter((i) => !mask || mask[i]).map((i) => {
    const v = Float32Array.from({ length: DIM }, (_, k) => Number(data[i * DIM + k]) || 0), norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map((x) => x / norm);
  });
}

/** maxsim(q, d) → the mean over the question's rows of the best dot product with any row of the passage (0 when either is empty) */
export function maxsim(q, d) {
  const Q = arr(q), D = arr(d);
  if (!Q.length || !D.length) return 0;
  return Q.reduce((total, a) => total + Math.max(...D.map((b) => dot(a, b))), 0) / Q.length;
}

/** docsOf(items) → [{ id, k, text, sentence }]: for each clause its sentences (a short one joined to the one before it), each read with the clause's section heading in front
 *  when that heading is a heading and not a title in capitals; sentence is the sentence as the file has it */
export function docsOf(items) {
  const out = [];
  for (const it of arr(items)) {
    const text = str(prop(it, 'text')), heading = /[a-z]/.test(str(prop(it, 'heading'))) ? `${str(prop(it, 'heading'))}. ` : '';
    const parts = [];
    for (const s of sentences(text)) { if (parts.length && s.length < MIN_SENTENCE) parts[parts.length - 1] += ` ${s}`; else parts.push(s); }
    (parts.length ? parts : [text]).forEach((s, k) => { if (s.trim()) out.push({ id: prop(it, 'id'), k, text: `${heading}${s}`, sentence: s }); });
  }
  return out;
}

/** rank(q, docs) → [{ id, k, score }]: each clause once, by its best sentence's MaxSim against the question, best first (ties: the earlier clause) */
export function rank(q, docs) {
  const best = new Map();
  arr(docs).forEach((d, i) => {
    const score = maxsim(q, prop(d, 'vecs')), cur = best.get(d.id);
    if (!cur || score > cur.score) best.set(d.id, { id: d.id, k: d.k, score, at: i });
  });
  return [...best.values()].sort((a, b) => b.score - a.score || a.at - b.at).map(({ id, k, score }) => ({ id, k, score }));
}

/** pack(vecs) → { n, q } the rows as int8 (a unit-length number is held in 1/127ths), for the matter file; unpack(p) reverses it to within 1/254 */
export function pack(vecs) {
  const v = arr(vecs);
  return { n: v.length, q: Int8Array.from(v.flatMap((r) => Array.from({ length: DIM }, (_, k) => Math.max(-127, Math.min(127, Math.round(r[k] * 127)))))) };
}
export function unpack(p) {
  const n = Number(prop(p, 'n')) || 0, q = prop(p, 'q') || [];
  return Array.from({ length: n }, (_, i) => { const r = Float32Array.from({ length: DIM }, (_, k) => (q[i * DIM + k] || 0) / 127), norm = Math.sqrt(r.reduce((s, x) => s + x * x, 0)) || 1; return r.map((x) => x / norm); });
}

export const THETA = 2;   // the bar a word the clause does not spell must clear to be met by meaning alone: no similarity is above 1, so at 2 meaning ranks and points and does not answer. Measured: at 0.84, 0.88 and below it answered a few more questions and quoted a wrong clause for some the files do not answer (an insurer for a termination clause, a school for a children clause); the bar is set where that stops

/** queryPlan(tok, text) → { ids, spans }: what the model reads for a question, and for each word of it the rows (positions in the output) its pieces occupy */
export function queryPlan(tok, text) {
  const ids = [CLS, Q_PREFIX], spans = [];
  for (const w of basic(str(text))) {
    const p = tok.encode(w);
    if (ids.length + p.length > Q_LEN - 1) break;
    spans.push({ word: w, stem: stem(w), from: ids.length, to: ids.length + p.length });
    ids.push(...p);
  }
  ids.push(SEP);
  return { ids, spans };
}

/** encodeQuery(tok, pieces, run, text) → { rows, kept, spans }: run(ids) hands back the model's output for the ids (n × DIM numbers); rows are all of them, kept those of the question's own pieces */
export async function encodeQuery(tok, pieces, run, text) {
  const { ids, spans } = queryPlan(tok, text), out = await run(ids);
  return { rows: rows(out, ids.length), kept: rows(out, ids.length, keepMask(pieces, ids)), spans };
}

/** encodeDocs(tok, pieces, run, docs) → the docs with their vecs: each passage's own pieces as unit rows */
export async function encodeDocs(tok, pieces, run, docs) {
  const out = [];
  for (const d of arr(docs)) { const ids = docIds(tok, d.text); out.push({ ...d, vecs: rows(await run(ids), ids.length, keepMask(pieces, ids)) }); }
  return out;
}

/** softCoverage(tokens, q, clauseRows, lexView, theta) → { coverage, unmet }: the share of the question's words the clause meets, by its own words (stem, thesaurus, value type, title) or,
 *  for a plain word, by meaning: some piece of the clause is at least theta close to a piece of the word */
export function softCoverage(tokens, q, clauseRows, lexView, theta = THETA) {
  const T = arr(tokens), spans = arr(prop(q, 'spans')), qr = arr(prop(q, 'rows')), C = arr(clauseRows);
  const unmet = T.filter((t) => !met(t, lexView) && !(!t.title && !t.asks && spans.some((sp) => (sp.stem === t.stem || (t.alt && sp.stem === t.alt)) && qr.slice(sp.from, sp.to).some((row) => C.some((c) => dot(row, c) >= theta))))).map((t) => t.word);
  return { coverage: T.length ? (T.length - unmet.length) / T.length : 0, unmet };
}

export default { DIM, THETA, queryIds, docIds, keepMask, rows, maxsim, docsOf, rank, pack, unpack, queryPlan, encodeQuery, encodeDocs, softCoverage };
