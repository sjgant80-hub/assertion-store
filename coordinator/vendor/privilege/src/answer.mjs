// answer.mjs — what to quote. The words found some clauses (ground.mjs), meaning may have found others (meaning.mjs), and each is held to the same rule: it must meet the question —
// every word of it, by the clause's own words or by meaning — and the sentence quoted must be about the party the question asks about. The clause that meets the question best is taken; a
// clause whose only matching sentences are about someone else is not taken; when none is left the files "do not say". The quote is a sentence of a file, as the file has it.
//   pickSentence(item, ctx)  → { quote, k } | null    the sentence of a clause that answers, about the right party
//   answerFrom(args)         → the recall result: { refused, quote, source, sources, missing, coverage, how, wrongParty, pool }
// Likeness finds the clause and cannot always tell whether it answers. When the reader is open (verify.mjs) it decides instead, and the same party rule holds:
//   toRead(args)             → the clauses the reader is put to: the READ nearest by meaning, and those the words found
//   quoteAt(item, from, to)  → the sentences the reader pointed at, as the file has them, or null when they are about someone else
//   answerRead(args)         → the recall result decided by the reader's verdicts, with what it made of every clause; an abstain names the clause it could not settle
// Pure and total: hostile input never throws.
import { analyse, view, met, coverageOf, contextOf } from './ground.mjs';
import { maxsim, softCoverage, docsOf, rank, THETA } from './meaning.mjs';
import { askedParty, subjectParties, sameParty } from './party.mjs';

export const MIN_COVERAGE = 0.85, SHORT = 160, READ = 5;   // READ: fixed on the development questions, before the seal
const str = (x) => (typeof x === 'string' ? x : '');
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

/** pickSentence(item, { tokens, asked, aliases, vecs, q }) → { quote, k }: of the clause's sentences those about the party asked about, the one that matches best (by meaning when the model has read it, else by the question's
 *  words it holds); a very short one takes the next sentence with it when that is about the same party too. null when no sentence is about that party. */
export function pickSentence(item, { tokens = [], asked = null, aliases = {}, vecs = null, q = null } = {}) {
  const parts = docsOf([item]).map((d) => { const subs = subjectParties(d.sentence), hit = !!asked && subs.some((k) => sameParty(asked, k, aliases)); return { ...d, ok: !asked || !subs.length || hit, named: hit ? 1 : 0, lex: arr(tokens).filter((t) => met(t, view(d.sentence))).length, dense: q && vecs && vecs.get(d.k) ? maxsim(q.kept, vecs.get(d.k)) : 0 }; });
  const ok = parts.filter((p) => p.ok);
  if (!ok.length) return null;
  const best = ok.reduce((a, b) => (b.named > a.named || (b.named === a.named && (b.dense > a.dense || (b.dense === a.dense && b.lex > a.lex))) ? b : a));
  const next = parts[best.k + 1];
  return { quote: best.sentence.length < SHORT && next && next.ok ? `${best.sentence} ${next.sentence}` : best.sentence, k: best.k };
}

// what either rule starts from: the clauses in scope, those the words found, those nearest by meaning, and the three nearest shown when nothing is quoted: meaning's and the words' taken turn about, so a
// question put in other words still points the lawyer at the clause
function found({ items, g, q, meaning, n }) {
  const its = arr(items).filter(Boolean), byId = new Map(its.map((x) => [x.id, x]));
  const dense = q && meaning ? rank(q.kept, its.flatMap((x) => [...(meaning.get(x.id) || new Map())].map(([k, vecs]) => ({ id: x.id, k, vecs })))).slice(0, n).map((r) => r.id) : [];
  const pool = arr(prop(g, 'pool')).filter((id) => byId.has(id)), ids = [...new Set([...arr(prop(g, 'sources')).map((s) => s.id), ...pool, ...dense])].filter((id) => byId.has(id));
  const mix = dense.flatMap((id, i) => [id, pool[i]]).concat(pool).filter((id) => id !== undefined);
  const near = (first, tokens, aliases) => [...new Set([...first, ...mix])].slice(0, 3).map((id) => { const ps = pickSentence(byId.get(id), { tokens, asked: null, aliases, vecs: meaning && meaning.get(id), q }); return { id, quote: ps ? ps.quote : str(byId.get(id).text).slice(0, 200) }; });
  return { byId, dense, ids, near };
}

/** answerFrom({ items, g, kept, mapped, question, q, meaning, aliases, minCoverage, theta }) → the recall result.
 *  items: the clauses in scope; g: ground()'s result (its sources and its pool of search hits); q: the question as the model read it (or null); meaning: Map id → Map k → rows (or null) */
export function answerFrom({ items, g, kept, mapped, question, q = null, meaning = null, aliases = {}, minCoverage = MIN_COVERAGE, theta = THETA } = {}) {
  const f = found({ items, g, q, meaning, n: 3 }), { byId, dense, ids } = f, tokens = analyse(kept, question, mapped), asked = askedParty(question);
  const flat = (id) => (meaning && meaning.get(id) ? [...meaning.get(id).values()].flat() : []);
  const near = f.near([], tokens, aliases);
  const cands = ids.map((id, pos) => {
    const it = byId.get(id), full = `${contextOf(it)} ${str(it.text)}`, lv = view(full), rows = flat(id);
    const sc = softCoverage(tokens, q, rows, lv, theta);
    return { it, pos, cov: sc.coverage, unmet: sc.unmet, lex: coverageOf(tokens, full), dense: q && rows.length ? maxsim(q.kept, rows) : 0 };
  });
  const isHead = (c) => /, headers$/.test(str(c.it.label)) ? 1 : 0, order = (a, b) => b.cov - a.cov || isHead(a) - isHead(b) || b.dense - a.dense || a.pos - b.pos, qual = cands.filter((c) => c.cov >= minCoverage).sort(order);
  const closest = cands.slice().sort(order)[0], best = closest ? { id: closest.it.id, quote: prop(pickSentence(closest.it, { tokens, aliases, vecs: meaning && meaning.get(closest.it.id), q }), 'quote') } : null;
  let wrong = false;
  for (const c of qual) {
    const ps = pickSentence(c.it, { tokens, asked, aliases, vecs: meaning && meaning.get(c.it.id), q });
    if (!ps) { wrong = true; continue; }
    return { refused: false, quote: ps.quote, source: { id: c.it.id, topic: c.it.topic, label: str(c.it.label) }, sources: qual.slice(0, 3).map((x) => ({ id: x.it.id, topic: x.it.topic, coverage: x.cov })), missing: c.unmet, coverage: c.cov, how: c.lex >= minCoverage ? 'words' : 'meaning', wrongParty: false, pool: arr(prop(g, 'pool')), near, best };
  }
  return { refused: true, quote: null, source: null, sources: [], missing: closest ? closest.unmet : tokens.map((t) => t.word), coverage: closest ? closest.cov : 0, how: null, wrongParty: wrong, pool: arr(prop(g, 'pool')), near, best };
}

/** toRead({ items, g, q, meaning }) → the clauses the reader is put to, in this order: the READ nearest by meaning, then those the words found */
export function toRead({ items, g, q = null, meaning = null } = {}) {
  const f = found({ items, g, q, meaning, n: READ });
  return [...new Set([...f.dense, ...f.ids])].map((id) => f.byId.get(id));
}

/** quoteAt(item, from, to, { asked, aliases }) → the sentences from..to of a clause (two at most) as the file has them, or null when the first is about another party than the one asked about; a short one takes the
 *  next sentence with it when that is about the same party too */
export function quoteAt(item, from, to, { asked = null, aliases = {} } = {}) {
  const parts = docsOf([item]).map((d) => ({ ...d, subs: subjectParties(d.sentence) })), at = (k) => parts.find((p) => p.k === k), ok = (p) => !!p && (!asked || !p.subs.length || p.subs.some((k) => sameParty(asked, k, aliases)));
  const first = at(from), next = at(from + 1);
  if (!ok(first)) return null;
  return ok(next) && (to > from || first.sentence.length < SHORT) ? `${first.sentence} ${next.sentence}` : first.sentence;
}

/** answerRead({ items, g, kept, mapped, question, q, meaning, aliases, reads }) → the recall result, decided by the reader: reads is Map id → { id, verdict, score, doubt, from, to } (verify.mjs readAll). The clause it
 *  is surest answers is quoted, unless its sentence is about someone else; when none does and the reader could not settle one, the result abstains and names it. read is what it made of every clause; best is what it
 *  would have said if made to answer */
export function answerRead({ items, g, kept, mapped, question, q = null, meaning = null, aliases = {}, reads = null } = {}) {
  const f = found({ items, g, q, meaning, n: READ }), { byId } = f, asked = askedParty(question), list = [...(reads instanceof Map ? reads.values() : [])].filter((r) => r && byId.has(r.id)), ranked = list.slice().sort((a, b) => b.score - a.score);
  const at = (r, who) => quoteAt(byId.get(r.id), r.from, r.to, { asked: who, aliases }), of = (v) => ranked.filter((r) => r.verdict === v), top = ranked.slice(0, 1), yes = of('ANSWER'), torn = of('ABSTAIN'), i = yes.findIndex((r) => at(r, asked)), hit = yes[i];
  const base = { missing: [], coverage: 0, pool: arr(prop(g, 'pool')), near: f.near(top.map((r) => r.id), analyse(kept, question, mapped), aliases), best: top.map((r) => ({ id: r.id, quote: at(r, null) }))[0] || null, read: list.map((r) => ({ id: r.id, verdict: r.verdict, doubt: r.doubt })) };
  if (hit) return { ...base, refused: false, abstain: false, quote: at(hit, asked), source: { id: hit.id, topic: byId.get(hit.id).topic, label: str(byId.get(hit.id).label) }, sources: yes.slice(i, i + 3).map((r) => ({ id: r.id, topic: byId.get(r.id).topic })), how: 'reader', wrongParty: false, doubt: hit.doubt, unsure: [] };
  return { ...base, refused: true, abstain: torn.length > 0, quote: null, source: null, sources: [], how: null, wrongParty: yes.length > 0, doubt: null, unsure: torn.slice(0, 3).map((r) => ({ id: r.id, quote: at(r, null) })) };
}

export default { MIN_COVERAGE, SHORT, READ, pickSentence, answerFrom, toRead, quoteAt, answerRead };
