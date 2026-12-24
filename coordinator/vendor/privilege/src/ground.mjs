// ground.mjs — the second view of a matter: how a question's words are matched to a clause's. The first run matched literal words, so "sum" did not find "payment" and
// "approved" did not find "approval". This view compares STEMS (approved, approval, approve → approv), reads a small legal thesaurus (sum ≈ payment, cap ≈ exceed),
// and lets a question's TYPE be met by a value of that type ("how much" is met by £5,000,000 or 5%, "how long" by fourteen days, "when" by a date). A title in the
// question (Mr, Mrs) must be the clause's own title. Nothing is added to an answer: the clause is still quoted word for word, and refused when it holds too little.
//   stem(word)                       → the stem of a word
//   analyse(kept, question)          → [token]     what the question asks, as tokens a clause can meet
//   view(text)                       → { stems, text }   a clause's stems, and what values it holds
//   coverageOf(tokens, text)         → 0..1        the share of the question's tokens the clause meets
//   ground(items, index, kept, q, mapped, o) → the grounded recall turn over the clauses: { refused, quote, source, sources, missing, coverage }
// Pure and total: hostile input never throws.
import { terms, bestQuote, search } from '../vendor/weave/src/recall.mjs';

export const MIN_COVERAGE = 0.85;
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

export const IRREGULAR = { held: 'hold', paid: 'pay', made: 'make', gave: 'give', given: 'give', sent: 'send', kept: 'keep', took: 'take', taken: 'take', began: 'begin', begun: 'begin', wrote: 'write', written: 'write', children: 'child', men: 'man', women: 'woman' };
const SUFFIX = ['ations', 'ation', 'ating', 'ated', 'ates', 'ate', 'ments', 'ment', 'ings', 'ing', 'ions', 'ion', 'ities', 'ity', 'ed', 'es', 'ers', 'er', 'als', 'al', 'ly', 's'];

/** stem(word) → the stem: an irregular form to its base, ies/ied to y, a suffix off (never below three letters, never the s of ss or the ed of eed), a final e off */
export function stem(word) {
  let w = str(word).toLowerCase();
  if (Object.hasOwn(IRREGULAR, w)) w = IRREGULAR[w];
  if (w.length > 4 && (w.endsWith('ies') || w.endsWith('ied'))) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && w.endsWith('ie')) w = `${w.slice(0, -2)}y`;   // the weave's terms() has already taken the s off "notifies" and "parties"
  else for (const x of SUFFIX) if (w.length - x.length >= 3 && w.endsWith(x) && !(x === 's' && w.endsWith('ss')) && !(x === 'ed' && w.endsWith('eed'))) { w = w.slice(0, -x.length); break; }
  return w.length > 3 && w.endsWith('e') ? w.slice(0, -1) : w;
}

// a small legal thesaurus: words a lawyer uses for one another. Each group is a set of stems that meet one another.
export const FAMILIES = [
  ['sum', 'amount', 'payment', 'pay', 'price', 'cost', 'fee', 'charge'], ['cap', 'exceed', 'limit', 'maximum', 'ceiling'], ['hold', 'retain', 'retention', 'keep'],
  ['terminate', 'end', 'expire', 'cancel'], ['start', 'begin', 'commence'], ['late', 'delay', 'overdue'], ['exclude', 'limit', 'except', 'exclusive'], ['notify', 'notice', 'inform'],
  ['sign', 'execute', 'countersign'], ['offer', 'propose'], ['house', 'home', 'property'], ['spouse', 'husband', 'wife'], ['child', 'minor'], ['complete', 'finish', 'completion'],
  ['damage', 'compensation'], ['remedy', 'cure', 'rectify'], ['agree', 'consent'], ['dispute', 'disagreement'],
];
const FAM = new Map();
for (const f of FAMILIES) { const set = new Set(f.map(stem)); for (const s of set) FAM.set(s, new Set([...(FAM.get(s) || []), ...set])); }

const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|twenty|twenty-one|twenty-eight|thirty|sixty|ninety)';
export const VALUE = {
  amount: /[£$€]\s?\d|\d\s?%|\bper cent\b/i,
  date: new RegExp(`\\b\\d{1,2}\\s+${MONTH}\\s+\\d{4}\\b|\\b${MONTH}\\s+\\d{4}\\b|\\b(?:19|20)\\d{2}\\b`),
  duration: new RegExp(`\\b${NUMBER}\\s+(?:working\\s+|business\\s+|calendar\\s+)?(?:days?|weeks?|months?|years?|hours?)\\b|\\b(?:annual|annually|monthly|weekly|daily)\\b`, 'i'),
  count: new RegExp(`\\b${NUMBER}\\b`, 'i'),
  ref: /\b[A-Z]{1,6}[A-Z\d-]*\d[A-Z\d-]*\b/,
};
// the words that ask for a value of a type
export const ASKS = { sum: ['amount'], amount: ['amount'], price: ['amount'], cost: ['amount'], fee: ['amount'], budget: ['amount'], figure: ['amount'], much: ['amount'], date: ['date'], long: ['duration'], soon: ['duration'], quickly: ['duration'], often: ['duration'], period: ['duration'], many: ['count'], number: ['ref'], reference: ['ref'], ref: ['ref'], when: ['date', 'duration'] };
const TITLES = { Mr: /\bMr\b/, Ms: /\bMs\b/, Dr: /\bDr\b/ };

/** analyse(kept, question, mapped) → the tokens of the question: [{ word, stem, alt, asks, title }]; mapped is [[word asked, word of the matter]]: the token keeps the stem of the word asked
 *  too, so a spelling the matter changed never costs a match. A title (Mr, Ms, Dr) in the question is a token of its own, and "when" is one even though recall drops it */
export function analyse(kept, question, mapped = []) {
  const out = [], seen = new Set(), q = str(question), from = new Map(arr(mapped).map((m) => [str(m[1]), str(m[0])]));
  for (const w of arr(kept)) {
    const s = stem(w);
    if (!s || seen.has(s)) continue;
    seen.add(s); out.push({ word: str(w), stem: s, alt: from.has(str(w)) ? stem(from.get(str(w))) : null, asks: ASKS[str(w)] || ASKS[s] || null });
  }
  for (const t of Object.keys(TITLES)) if (new RegExp(`\\b${t}\\b`).test(q) && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push({ word: t, stem: t.toLowerCase(), asks: null, title: t }); }
  if (/\bwhen\b/i.test(q) && !seen.has('when')) { seen.add('when'); out.push({ word: 'when', stem: 'when', asks: ASKS.when }); }
  return out;
}

/** view(text) → what a clause holds: its stems, and its text for the value patterns */
export function view(text) {
  const t = str(text);
  return { stems: new Set(terms(t).map(stem)), text: t };
}

/** met(token, v) → whether the clause meets one token: it holds the stem, or a word of its family, or a value of the type the token asks for, or the title */
export function met(token, v) {
  if (token.title) return TITLES[token.title].test(v.text);
  if (v.stems.has(token.stem) || (token.alt && v.stems.has(token.alt))) return true;
  const fam = FAM.get(token.stem);
  if (fam && [...fam].some((s) => v.stems.has(s))) return true;
  return !!token.asks && token.asks.some((a) => VALUE[a].test(v.text));
}

/** coverageOf(tokens, text) → the share of the tokens the clause meets */
export function coverageOf(tokens, text) {
  const t = arr(tokens);
  if (!t.length) return 0;
  const v = view(text);
  return t.filter((k) => met(k, v)).length / t.length;
}

/** stemText(text) → the text as its stems, for the search index */
export const stemText = (text) => terms(text).map(stem).join(' ');
// a clause is read with where it sits: its section heading (when it is a heading, not a title in capitals) and the name of its file
const heading = (it) => (/[a-z]/.test(str(prop(it, 'heading'))) ? str(prop(it, 'heading')) : '');
export const indexText = (it) => stemText(`${heading(it)} ${str(prop(it, 'text'))}`);
export const contextOf = (it) => `${str(prop(it, 'file')).replace(/\.[a-z0-9]+$/i, '').replace(/^\d+\s*[-.]?\s*/, '')} ${heading(it)}`;

/** ground(items, index, kept, question, opts) → the grounded recall over the clauses (index: BM25 over stemText of each item): the clauses that meet at least
 *  minCoverage of the question's tokens, most meeting first, the best one's sentence quoted; or a refusal */
export function ground(items, index, kept, question, mapped, { n = 3, minCoverage = MIN_COVERAGE, pool = 20 } = {}) {
  const its = arr(items), tokens = analyse(kept, question, mapped);
  const query = tokens.filter((k) => !k.title).map((k) => k.stem).join(' ');
  const hits = search(index, query, pool).map(({ i }, pos) => ({ it: its[i], pos })).filter((h) => h.it && typeof prop(h.it, 'text') === 'string');
  const full = (h) => `${contextOf(h.it)} ${h.it.text}`;
  const scored = hits.map((h) => ({ ...h, cov: coverageOf(tokens, full(h)), own: coverageOf(tokens, h.it.text) })).filter((h) => h.cov >= minCoverage);
  scored.sort((a, b) => b.cov - a.cov || b.own - a.own || a.pos - b.pos);
  const top = scored.slice(0, Math.max(0, Number(n) || 0));
  const pool5 = hits.slice(0, 5).map((h) => h.it.id);
  if (!top.length) {
    const near = hits[0] ? view(full(hits[0])) : null;
    return { refused: true, quote: null, source: null, sources: [], missing: tokens.filter((k) => !near || !met(k, near)).map((k) => k.word), coverage: near ? coverageOf(tokens, full(hits[0])) : 0, pool: pool5 };
  }
  const b = top[0], v = view(full(b)), want = terms(b.it.text).filter((w) => tokens.some((k) => k.stem === stem(w) || (FAM.get(k.stem) || new Set()).has(stem(w)))).join(' ');
  const quote = bestQuote(b.it.text, want || str(question));
  return { refused: false, quote, source: { id: b.it.id, topic: b.it.topic, label: str(prop(b.it, 'label')) }, sources: top.map((x) => ({ id: x.it.id, topic: x.it.topic, coverage: x.cov })), missing: tokens.filter((k) => !met(k, v)).map((k) => k.word), coverage: b.cov, pool: pool5 };
}

export default { MIN_COVERAGE, IRREGULAR, FAMILIES, VALUE, ASKS, stem, analyse, view, met, coverageOf, stemText, indexText, contextOf, ground };
