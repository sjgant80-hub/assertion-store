// verify.mjs — the reader that decides whether a clause answers a question. Likeness cannot decide it: a clause about paying the deposit looks like a question about getting it back, and does not answer it.
// So a small model trained for this one judgement reads the question and the clause TOGETHER, and hands back 16 numbers for the pair and, for every piece of the clause, how likely an answer starts or ends
// there. This file is what goes into that model and what its numbers mean. There are three verdicts, and no fourth:
//   ANSWER    the clause answers the question, and these are the sentences that hold the answer
//   REFUSE    it does not
//   ABSTAIN   the reader cannot tell, and says so. This is not a score below a mark. The 16 numbers are rounded to whole numbers and taken as one 16-part number X, in a number system where two numbers that
//             are not nothing can multiply to nothing. The reader is read by one fixed multiplication, A·X. When A·X is exactly nothing there is nothing to read, whatever X holds, and that is the abstain:
//             whole-number arithmetic (vendor/fifth-number), no tolerance, no cut-off. What X still holds then is doubt, and the doubt is shown to the lawyer.
// It may refuse and it may never write: it admits or turns away sentences the files already hold.
//   place(item)                    where a clause sits, as the reader is told it: "Tenancy Agreement, clause 2.1 (Deposit)"
//   pairInputs(tok, q, item)       the question and the clause as the model's input (more than one when a clause is longer than the model can hold)
//   judge(state, pin)              the 16 numbers → { verdict, score, doubt, x, y }
//   spanOf(start, end, sentences)  which sentences hold the likeliest answer
//   readClause({ ... })            one question put to one clause → { id, verdict, score, doubt, x, y, from, to }
//   readAll({ ... })               one question put to several clauses → Map id → reading
// Pure and total: hostile input never throws; a reading that is not 16 numbers is an abstain.
import { mul, sparse } from '../vendor/fifth-number/src/cd.mjs';
import { shadowProjector, toValue } from '../vendor/fifth-number/src/seam.mjs';
import { slmVerdict } from '../vendor/fifth-number/src/value.mjs';
import { docsOf } from './meaning.mjs';

export const CLS = 101, SEP = 102, Q_MAX = 64, P_MAX = 384, HEAD_MAX = 96, SPAN_MAX = 40, CAP = 100000;
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

// the fixed number the reader is read by, the 4 directions it sends to nothing (doubt) and the 12 it does not (what an answer can be read from)
export const A = sparse(16, [[1, 1], [10, 1]]);
export const SHADOW = [[[7, 1], [12, 1]], [[13, 1], [6, -1]], [[5, 1], [14, 1]], [[15, 1], [4, -1]]].map((t) => sparse(16, t));
export const LIT = [[[0, 1]], [[1, 1]], [[2, 1]], [[3, 1]], [[8, 1]], [[9, 1]], [[10, 1]], [[11, 1]], [[7, 1], [12, -1]], [[13, 1], [6, 1]], [[5, 1], [14, -1]], [[15, 1], [4, 1]]].map((t) => sparse(16, t));
const BASIS = [...LIT, ...SHADOW], P = shadowProjector(A);

/** numberOf(state) → the 16 numbers as one whole-number X: each rounded, the first 12 along the directions an answer is read from, the last 4 along the ones that vanish; null when they are not 16 numbers */
export function numberOf(state) {
  const c = Array.from({ length: 16 }, (_, i) => Math.round(Number(prop(state, i))));
  if (!c.every((v) => Math.abs(v) <= CAP)) return null;
  return Array.from({ length: 16 }, (_, r) => BASIS.reduce((s, b, i) => s + c[i] * b[r], 0) + 0);
}

/** judge(state, pin) → { verdict, score, doubt, x, y }: y = A·x; ABSTAIN when y is nothing; else ANSWER when the readout of y is over the line, else REFUSE. doubt is the share of x that A cannot see */
export function judge(state, pin) {
  const x = numberOf(state), readout = arr(prop(pin, 'readout')), line = Number(prop(pin, 'line')) || 0;
  if (!x) return { verdict: 'ABSTAIN', score: 0, doubt: 1, x: null, y: null };
  const y = mul(A, x), v = toValue(P, x), score = y.reduce((s, c, i) => s + c * (Number(readout[i]) || 0), 0);
  return { verdict: slmVerdict(v) === 'ABSTAIN' ? 'ABSTAIN' : score > line ? 'ANSWER' : 'REFUSE', score, doubt: v.l + v.s === 0 ? 1 : v.s / (v.l + v.s), x, y };
}

/** place(item) → where the clause sits: its file's name (without the number in front and the ending), its label, its heading */
export function place(item) {
  const file = str(prop(item, 'file')).replace(/\.[a-z0-9]+$/i, '').replace(/^\d+\s*[-.]?\s*/, ''), heading = str(prop(item, 'heading'));
  return `${file}, ${str(prop(item, 'label'))}${heading ? ` (${heading})` : ''}`;
}

/** pairInputs(tok, question, item) → [{ ids, types, sentences: [{ k, from, to }] }]: [CLS] the question [SEP] where the clause sits: its sentences [SEP], types 1 on the clause's side; a clause too long for one
 *  input is read in several, each a run of whole sentences (a sentence too long on its own is cut) */
export function pairInputs(tok, question, item) {
  const q = tok.encode(str(question), Q_MAX), head = tok.encode(`${place(item)}:`, HEAD_MAX), base = q.length + 2 + head.length, room = P_MAX - base - 1, wins = [];
  for (const { k, sentence } of docsOf([item])) {
    const ids = tok.encode(sentence, room), last = wins[wins.length - 1], w = last && last.n + ids.length <= room ? last : wins[wins.push({ n: 0, parts: [] }) - 1];
    w.parts.push({ k, ids, at: w.n }); w.n += ids.length;
  }
  return wins.map((w) => {
    const body = w.parts.flatMap((p) => p.ids), ids = [CLS, ...q, SEP, ...head, ...body, SEP];
    return { ids, types: ids.map((_, i) => (i >= q.length + 2 && i < ids.length - 1 ? 1 : 0)), sentences: w.parts.map((p) => ({ k: p.k, from: base + p.at, to: base + p.at + p.ids.length })) };
  });
}

/** spanOf(start, end, sentences) → { from, to, a, b }: the likeliest answer, no longer than SPAN_MAX pieces and inside the clause's sentences: the first and last sentence it touches, and its pieces */
export function spanOf(start, end, sentences) {
  const S = arr(sentences).filter((s) => s.to > s.from), at = (i) => S.find((s) => i < s.to), v = (row, i) => Number(prop(row, i));
  if (!S.length) return null;
  const lo = S[0].from, hi = S[S.length - 1].to;
  let best = null;
  for (let b = lo; b < hi; b++) for (let a = Math.max(lo, b - SPAN_MAX + 1); a <= b; a++) { const t = v(start, a) + v(end, b); if (best === null || t > best.t) best = { t, a, b }; }
  return { from: at(best.a).k, to: at(best.b).k, a: best.a, b: best.b };
}

const RANK = { ANSWER: 2, ABSTAIN: 1, REFUSE: 0 };
/** readClause({ tok, run, pin, question, item }) → { id, verdict, score, doubt, x, y, from, to }: the clause's best reading, or null when it holds no text. run(ids, types) is the model: → { state, start, end } */
export async function readClause({ tok, run, pin, question, item }) {
  let best = null;
  for (const w of pairInputs(tok, question, item)) {
    const o = await run(w.ids, w.types), sp = spanOf(prop(o, 'start'), prop(o, 'end'), w.sentences), r = { id: prop(item, 'id'), ...judge(prop(o, 'state'), pin), from: sp ? sp.from : 0, to: sp ? sp.to : 0 };
    if (!best || RANK[r.verdict] > RANK[best.verdict] || (r.verdict === best.verdict && r.score > best.score)) best = r;
  }
  return best;
}

/** readAll({ tok, run, pin, question, items, onRead }) → Map id → reading: the question put to each clause in turn */
export async function readAll({ tok, run, pin, question, items, onRead }) {
  const out = new Map();
  for (const item of arr(items)) { const r = await readClause({ tok, run, pin, question, item }); if (r) { out.set(r.id, r); if (onRead) onRead(r); } }
  return out;
}

export default { A, LIT, SHADOW, CLS, SEP, Q_MAX, P_MAX, HEAD_MAX, SPAN_MAX, CAP, numberOf, judge, place, pairInputs, spanOf, readClause, readAll };
