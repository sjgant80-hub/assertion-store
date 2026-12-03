// elements.mjs — the store's first domain: the chemical elements, atomic numbers 1 to 118. A claim is
// (subject, relation, value) with the subject an atomic number, and one of three relations:
//   symbol  the element's symbol, compared exactly                      e.g. (26, symbol, 'Fe')
//   name    its English name, compared letter for letter in any case    e.g. (26, name, 'Iron')
//   weight  its standard atomic weight as a decimal; it matches a stated value when the two could be roundings of
//           one number: each is read as the interval its digits allow (55.84 is 55.835 to 55.845) unless the source
//           gives its own bounds, and they match when the intervals meet
// Two sources, read from their exact bytes: PubChem's periodic table (canonical for every relation) and a Wikidata
// query (independent: another publisher, another parser). Each answers a claim: supports, contradicts or silent.
// Both descend from the same naming and weighing body (IUPAC), so a mistake made there reaches both; the second
// source catches a misprint, a stale copy or a misread, never an error at the top. Pages and limits say so.
//
//   parsePubchem(text), parseWikidata(text) → { rows: { [n]: { symbol: [..], name: [..], weight: [..] } }, problems }
//   claimOf(x)            → the claim in its one shape, or null              answer(table, claim) → the source's answer
//   interval(decimal)     → the interval a stated decimal allows, or null    meets(a, b) → whether two intervals meet
//   mentions(claim, tables) → every subject the claim names                  read(sentence, tables) → { ok, claim | why }
//   trained(subject)      → whether the split puts the subject in training (fixed, by hash, before any model trains)
//   agree(a, b)           → whether two claims say the same of one subject     domain → all of it, as the store takes it
// Pure and total: nothing here throws, whatever it is handed.
import { sha256 } from './sha256.mjs';

export const RELATIONS = ['symbol', 'name', 'weight'];
export const DOMAIN = {
  id: 'elements/1', subjects: 'the chemical elements, by atomic number, 1 to 118', first: 1, last: 118,
  canonical: 'pubchem', independent: ['wikidata'],
  method: { symbol: 'the symbol, letter for letter', name: 'the name, letter for letter in any case', weight: 'the two values could be roundings of one number' },
  split: 'a subject is in training when the first byte of sha256("assertion-store/split/1|" + subject) is below 171 (171 of the 256 byte values)',
};
const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const str = (x) => (typeof x === 'string' ? x.trim() : '');

export function claimOf(x) {
  if (x === null || typeof x !== 'object') return null;
  const subject = x.subject, relation = x.relation, value = str(x.value);
  if (!Number.isInteger(subject) || subject < DOMAIN.first || subject > DOMAIN.last) return null;
  if (!RELATIONS.includes(relation) || value === '' || value.length > 64) return null;
  return { subject, relation, value };
}

// ── decimals, exactly: a stated decimal is a whole number of units at some scale, held as a BigInt ──
const DEC = /^\d+(?:\.\d+)?$/;
function dec(s) {
  const t = str(s);
  if (!DEC.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  return { m: BigInt(whole + frac), s: frac.length };
}
const up = (x, from, to) => x * 10n ** BigInt(to - from);
// interval(s) → the interval a stated decimal allows: half a unit of its last digit either side, at one scale finer
export function interval(s) {
  const d = dec(s);
  return d === null ? null : { lo: d.m * 10n - 5n, hi: d.m * 10n + 5n, s: d.s + 1 };
}
// bounded(lower, upper) → the interval a source states by its own bounds
function bounded(lower, upper) {
  const a = dec(lower), b = dec(upper);
  if (a === null || b === null) return null;
  const s = Math.max(a.s, b.s), lo = up(a.m, a.s, s), hi = up(b.m, b.s, s);
  return lo <= hi ? { lo, hi, s } : null;
}
export function meets(a, b) {
  if (!a || !b) return false;
  const s = Math.max(a.s, b.s);
  return up(a.lo, a.s, s) <= up(b.hi, b.s, s) && up(b.lo, b.s, s) <= up(a.hi, a.s, s);
}

// ── the sources ──
function row(rows, n) {
  if (!own(rows, n)) rows[n] = { symbol: [], name: [], weight: [] };
  return rows[n];
}
export function parsePubchem(text) {
  const out = { rows: {}, problems: [] };
  try {
    const t = JSON.parse(text), cols = t.Table.Columns.Column, list = t.Table.Row;
    const at = (c) => cols.indexOf(c), iN = at('AtomicNumber'), iS = at('Symbol'), iName = at('Name'), iW = at('AtomicWeight');
    if ([iN, iS, iName, iW].includes(-1)) { out.problems.push('a column is missing'); return out; }
    for (const r of list) {
      const c = r.Cell, n = Number(c[iN]);
      if (!Number.isInteger(n) || n < DOMAIN.first || n > DOMAIN.last) { out.problems.push(`a row with no atomic number from 1 to 118: ${JSON.stringify(c[iN])}`); continue; }
      const e = row(out.rows, n);
      if (str(c[iS])) e.symbol.push(str(c[iS]));
      if (str(c[iName])) e.name.push(str(c[iName]));
      const w = interval(c[iW]);
      if (w) e.weight.push(w);
    }
  } catch { out.problems.push('not a PubChem periodic table'); }
  return out;
}
export const DALTON = 'http://www.wikidata.org/entity/Q483261';
export function parseWikidata(text) {
  const out = { rows: {}, problems: [] };
  try {
    for (const b of JSON.parse(text).results.bindings) {
      const n = Number(b.n.value);
      if (!Number.isInteger(n) || n < DOMAIN.first || n > DOMAIN.last) { out.problems.push(`a row with no atomic number from 1 to 118: ${JSON.stringify(b.n.value)}`); continue; }
      const e = row(out.rows, n), add = (list, v) => { if (v !== '' && !list.includes(v)) list.push(v); };
      add(e.symbol, str(own(b, 'symbol') ? b.symbol.value : ''));
      add(e.name, str(own(b, 'name') ? b.name.value : ''));
      // a mass in any unit but the dalton is not a standard atomic weight this domain can compare: it stays silent
      if (own(b, 'amount') && own(b, 'unit') && b.unit.value === DALTON) {
        const w = own(b, 'lower') && own(b, 'upper') ? bounded(b.lower.value, b.upper.value) : interval(b.amount.value);
        if (w && !e.weight.some((x) => x.lo === w.lo && x.hi === w.hi && x.s === w.s)) e.weight.push(w);
      }
    }
  } catch { out.problems.push('not a Wikidata query result'); }
  return out;
}

// same(relation, stated, value) → whether one stated value of a source matches the claimed value
function same(relation, stated, value) {
  if (relation === 'symbol') return stated === value;
  if (relation === 'name') return stated.toLowerCase() === value.toLowerCase();
  return meets(stated, interval(value));
}
// answer(table, claim): the source supports a claim when every value it states for it matches, contradicts it when
// none does, and is silent when it states nothing, or states two values of which only one matches (two voices)
export function answer(table, claim) {
  const c = claimOf(claim);
  if (c === null || !own(table, 'rows') || !own(table.rows, c.subject)) return 'silent';
  const stated = table.rows[c.subject][c.relation];
  if (!Array.isArray(stated) || stated.length === 0) return 'silent';
  if (c.relation === 'weight' && interval(c.value) === null) return 'silent';
  const hits = stated.filter((v) => same(c.relation, v, c.value)).length;
  return hits === stated.length ? 'supports' : hits === 0 ? 'contradicts' : 'silent';
}

// mentions(claim, tables) → every subject the claim names: its own, and any element whose symbol or name is the value
export function mentions(claim, tables) {
  const c = claimOf(claim);
  if (c === null) return [];
  const found = new Set([c.subject]);
  for (const t of Array.isArray(tables) ? tables : []) {
    if (!own(t, 'rows')) continue;
    for (const [n, e] of Object.entries(t.rows)) {
      if (e.symbol.includes(c.value) || e.name.some((x) => x.toLowerCase() === c.value.toLowerCase())) found.add(Number(n));
    }
  }
  return [...found].sort((a, b) => a - b);
}

// subjectOf(words, tables) → the atomic number a phrase names: "element 26", "atomic number 26", a symbol, a name
function subjectOf(words, tables) {
  const w = str(words).replace(/^the /i, ''), m = w.match(/^(?:element|atomic number) (\d{1,3})$/i);
  if (m) return Number(m[1]);
  for (const t of tables) {
    if (!own(t, 'rows')) continue;
    for (const [n, e] of Object.entries(t.rows)) if (e.symbol.includes(w) || e.name.some((x) => x.toLowerCase() === w.toLowerCase())) return Number(n);
  }
  return null;
}
const SYMBOL = /^[A-Z][a-z]{0,2}$/;
const FORMS = [
  [/^(?:the )?symbol (?:of|for) (.+?) is (\S+)$/i, 'symbol', 1, 2],
  [/^(.+?) has (?:the )?symbol (\S+)$/i, 'symbol', 1, 2],
  [/^(\S+) is the symbol (?:of|for) (.+)$/i, 'symbol', 2, 1],
  [/^(?:the )?name of (.+?) is (.+)$/i, 'name', 1, 2],
  [/^(.+?) is (?:named|called) (.+)$/i, 'name', 1, 2],
  [/^(?:the )?(?:standard )?atomic weight of (.+?) is (\S+)$/i, 'weight', 1, 2],
  [/^(.+?) has (?:an? |the )?(?:standard )?atomic weight of (\S+)$/i, 'weight', 1, 2],
  [/^(.+?) is (\S+)$/i, 'is', 1, 2],
];
// read(sentence, tables) → the claim a plain sentence makes, in the one shape, or why it could not be read
export function read(sentence, tables) {
  const s = str(sentence).replace(/\.$/, '').replace(/\s+/g, ' '), ts = Array.isArray(tables) ? tables : [];
  if (s === '' || s.length > 200) return { ok: false, why: 'say one short sentence about one element' };
  for (const [re, rel, si, vi] of FORMS) {
    const m = s.match(re);
    if (!m) continue;
    const subject = subjectOf(m[si], ts);
    if (subject === null) return { ok: false, why: `no element called "${m[si]}" is in the sources` };
    const value = m[vi], relation = rel === 'is' ? (SYMBOL.test(value) ? 'symbol' : 'name') : rel;
    const claim = claimOf({ subject, relation, value });
    return claim === null ? { ok: false, why: 'that is not a claim about an element from 1 to 118' } : { ok: true, claim };
  }
  return { ok: false, why: 'could not read that: try "the symbol of element 26 is Fe"' };
}

export function trained(subject) {
  return Number.isInteger(subject) && parseInt(sha256(`assertion-store/split/1|${subject}`).slice(0, 2), 16) < 171;
}

// locator(source, claim) → where in a source the claim is looked up
export const locator = (source, claim) => (source === 'pubchem' ? `AtomicNumber=${claim.subject}` : `P1086=${claim.subject}`);

export function agree(a, b) {
  const x = claimOf(a), y = claimOf(b);
  if (x === null || y === null || x.subject !== y.subject || x.relation !== y.relation) return false;
  return x.relation === 'weight' ? meets(interval(x.value), interval(y.value)) : same(x.relation, x.value, y.value);
}

export const domain = { id: DOMAIN.id, relations: RELATIONS, canonical: DOMAIN.canonical, independent: DOMAIN.independent, method: DOMAIN.method, parse: { pubchem: parsePubchem, wikidata: parseWikidata }, answer, claimOf, mentions, trained, locator, agree };

export default { RELATIONS, DOMAIN, DALTON, claimOf, interval, meets, parsePubchem, parseWikidata, answer, mentions, read, trained, locator, agree, domain };
