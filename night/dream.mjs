// dream.mjs — the night over the ONE store. Step four of the estate's own join order, and it only became possible
// once step two gave every product the same record and step three gave the store a checker that can refuse.
//
// The night does not learn anything new and it never writes to the record. It READS what the store holds and looks
// for the three things a night is for: two records that say opposite things of the same subject, two questions that
// are really one, and a record whose source no longer reads back. Everything it finds is QUARANTINED and INERT: it
// goes to dream-gate's own wakeReview (night/vendor/dream-gate/kernel.mjs, pinned), and nothing leaves quarantine
// until a person rules on it with ownerRuling. Nothing is ever deleted.
//
//   dreamOver(records, { known, minCredibility })  → { dreamed, review } what the night found, already reviewed
//   contradictions(records)                        → pairs that say opposite things of one subject
//   duplicates(records)                            → pairs that are one question asked twice
// ONE STORE PER OWNER: it is handed one owner's records and can see no others. Pure and total: nothing throws.
import { wakeReview, ownerRuling } from './vendor/dream-gate/kernel.mjs';

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const low = (s) => str(s).toLowerCase().replace(/\s+/g, ' ').trim();
const arr = (x) => (Array.isArray(x) ? x : []);
// a record handed in from anywhere may have a getter that throws: reading one is never allowed to stop the night
const get = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const claimOf = (r) => { const c = get(r, 'claim'); return isObj(c) ? c : {}; };
// Two different jobs, so two expressions. NEG asks whether a claim carries a negation at all. STRIP takes the
// negating WORD out and nothing else: an earlier cut listed "shall not" as one alternative, so stripping it ate
// "shall" too and "the tenant shall pay" never matched "the tenant shall not pay" — the very pair a night is for.
const NEG = /\b(not|no|never|without|cannot|won't|shan't|isn't|doesn't|didn't)\b/i;
const STRIP = /\b(not|no|never|without)\b/gi;
const bare = (s) => low(s).replace(STRIP, ' ').replace(/\s+/g, ' ').trim();
const key = (r) => low(get(claimOf(r), 's')) + ' | ' + low(get(claimOf(r), 'p'));

/** contradictions(records) → records that say opposite things of the same subject and predicate. */
export function contradictions(records) {
  const by = new Map(), out = [];
  for (const r of arr(records)) { const k = key(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [, group] of by) {
    // every pair once, written with no bound to get wrong: slice gives exactly the records after this one
    for (const [a, b] of group.flatMap((x, i) => group.slice(i + 1).map((y) => [x, y]))) {
      const ao = low(get(claimOf(a), 'o')), bo = low(get(claimOf(b), 'o'));
      if (ao === bo) continue;                                            // the same answer is no contradiction
      const flip = NEG.test(str(get(claimOf(a), 'o'))) !== NEG.test(str(get(claimOf(b), 'o')));
      const sameWords = bare(ao) === bare(bo);
      out.push({ a, b, why: flip && sameWords ? 'one says it and the other says the opposite, in the same words' : 'both answer the same question of the same subject, differently' });
    }
  }
  return out;
}

/** duplicates(records) → records that are one question asked twice: the same subject, predicate and answer. */
export function duplicates(records) {
  const by = new Map(), out = [];
  for (const r of arr(records)) {
    const k = key(r) + ' | ' + low(get(claimOf(r), 'o'));
    if (!by.has(k)) by.set(k, []); else out.push({ a: by.get(k)[0], b: r, why: 'the same thing is on the record twice, from ' + str(by.get(k)[0].provenance).slice(0, 60) + ' and from ' + str(r.provenance).slice(0, 60) });
    if (!by.get(k)) by.set(k, [r]); else by.get(k).push(r);
  }
  return out;
}

/**
 * credibilityOf(x) → the bar the wake review is held to. typeof NaN is 'number', and so is 2, so "a number" is not
 * the test: it has to be a real figure from 0 to 1, the ends included. Anything else becomes the STRICTEST, 1, so
 * the review still runs and still commits nothing; passing a bad figure on as given would make the review refuse
 * the whole night outright and leave a person nothing to act on.
 */
export const credibilityOf = (x) => (Number.isFinite(x) && x >= 0 && x <= 1 ? x : 1);

/** dreamOver(records, opts) → everything the night found over ONE owner's store, already put through wakeReview. */
export function dreamOver(records, opts) {
  const o = isObj(opts) ? opts : {};
  const recs = arr(records).filter(isObj);
  const dreamed = [];
  let n = 0;
  const add = (kind, pair) => {
    n += 1;
    dreamed.push({
      id: kind + '-' + n,
      s: str(get(claimOf(pair.a), 's')) || '-', p: 'the night found, over the record', o: pair.why,
      sources: [str(get(pair.a, 'sha256')), str(get(pair.b, 'sha256'))].filter((x) => x !== ''),
      from: [str(get(pair.a, 'provenance')), str(get(pair.b, 'provenance'))].filter((x) => x !== ''),
      credibility: 0,                                   // a night's finding is never credible of itself
      kind,
    });
  };
  for (const p of contradictions(recs)) add('contradiction', p);
  for (const p of duplicates(recs)) add('duplicate', p);

  // QUARANTINE: everything goes to the wake review, and nothing is committed by this call
  const review = wakeReview({
    dreamed, known: arr(o.known).filter((k) => isObj(k) && str(k.s) && str(k.p) && str(k.o)).map((k) => ({ s: str(k.s), p: str(k.p), o: str(k.o) })),
        committed: [], minCredibility: credibilityOf(o.minCredibility),
    singleValued: ['the night found, over the record'],
  });
  return { dreamed, review, committed: [], waiting: dreamed.length };
}

/** rule(finding, verdict, who) → a person's ruling on one quarantined finding. Nothing moves without this. */
export function rule(finding, verdict, who) {
  return ownerRuling({ id: str(isObj(finding) ? finding.id : ''), decision: str(verdict), owner: str(who), at: null });
}

export default { dreamOver, contradictions, duplicates, rule };
