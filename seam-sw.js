// seam-sw.js is this file as scripts/make-page.mjs builds it: the kernels inlined, then the mirror far end. As this
// site's service worker it answers only seam/evidence-receipts and lets every other request pass; started as a plain
// worker it answers the same two messages. It checks element claims against this store's own sources, and keeps its
// receipts and its signing key in this browser. Nothing leaves the machine.
// kernel/sha256.mjs, inlined byte for byte (imports read the scopes above; export removed)
const SHA256 = (() => {
// sha256.mjs — SHA-256 (FIPS 180-4) over bytes, in plain JavaScript, so the one hash runs the same in node, in a
// browser and on GitHub's runner. Every source a record cites is named by this hash. A test holds it to node's own
// crypto on the standard vectors and on random inputs of every length up to three blocks.
//   sha256(text or bytes) → 64 hex characters          bytesOf(x) → the UTF-8 bytes of a string; bytes as given
// Pure and total: anything that is neither text nor bytes is hashed as the empty string, and nothing throws.

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

function bytesOf(x) {
  if (x instanceof Uint8Array) return x;
  return new TextEncoder().encode(typeof x === 'string' ? x : '');
}

function sha256(input) {
  const msg = bytesOf(input), n = msg.length;
  const padded = new Uint8Array(Math.ceil((n + 9) / 64) * 64);
  padded.set(msg);
  padded[n] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(n / 0x20000000));
  view.setUint32(padded.length - 4, (n * 8) >>> 0);
  let h = [...H0];
  for (let off = 0; off < padded.length; off += 64) {
    const w = [];
    for (let t = 0; t < 16; t++) w.push(view.getUint32(off + 4 * t));
    while (w.length < 64) {
      const t = w.length, x = w[t - 15], y = w[t - 2];
      const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3), s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
      w.push((w[t - 16] + s0 + w[t - 7] + s1) >>> 0);
    }
    let [a, b, c, d, e, f, g, k] = h;
    // the round loop walks the schedule itself, so a schedule one word too long changes the hash
    w.forEach((wt, t) => {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g);
      const t1 = (k + S1 + ch + K[t] + wt) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    });
    const out = [a, b, c, d, e, f, g, k];
    h = h.map((x, i) => (x + out[i]) >>> 0);
  }
  return h.map((x) => x.toString(16).padStart(8, '0')).join('');
}
return { bytesOf, sha256 };
})();

// kernel/elements.mjs, inlined byte for byte (imports read the scopes above; export removed)
const ELEMENTS = (() => {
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
const { sha256 } = SHA256;

const RELATIONS = ['symbol', 'name', 'weight'];
const DOMAIN = {
  id: 'elements/1', subjects: 'the chemical elements, by atomic number, 1 to 118', first: 1, last: 118,
  canonical: 'pubchem', independent: ['wikidata'],
  method: { symbol: 'the symbol, letter for letter', name: 'the name, letter for letter in any case', weight: 'the two values could be roundings of one number' },
  split: 'a subject is in training when the first byte of sha256("assertion-store/split/1|" + subject) is below 171 (171 of the 256 byte values)',
};
const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const str = (x) => (typeof x === 'string' ? x.trim() : '');

function claimOf(x) {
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
function interval(s) {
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
function meets(a, b) {
  if (!a || !b) return false;
  const s = Math.max(a.s, b.s);
  return up(a.lo, a.s, s) <= up(b.hi, b.s, s) && up(b.lo, b.s, s) <= up(a.hi, a.s, s);
}

// ── the sources ──
function row(rows, n) {
  if (!own(rows, n)) rows[n] = { symbol: [], name: [], weight: [] };
  return rows[n];
}
function parsePubchem(text) {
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
const DALTON = 'http://www.wikidata.org/entity/Q483261';
function parseWikidata(text) {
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
function answer(table, claim) {
  const c = claimOf(claim);
  if (c === null || !own(table, 'rows') || !own(table.rows, c.subject)) return 'silent';
  const stated = table.rows[c.subject][c.relation];
  if (!Array.isArray(stated) || stated.length === 0) return 'silent';
  if (c.relation === 'weight' && interval(c.value) === null) return 'silent';
  const hits = stated.filter((v) => same(c.relation, v, c.value)).length;
  return hits === stated.length ? 'supports' : hits === 0 ? 'contradicts' : 'silent';
}

// mentions(claim, tables) → every subject the claim names: its own, and any element whose symbol or name is the value
function mentions(claim, tables) {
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
function read(sentence, tables) {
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

function trained(subject) {
  return Number.isInteger(subject) && parseInt(sha256(`assertion-store/split/1|${subject}`).slice(0, 2), 16) < 171;
}

// locator(source, claim) → where in a source the claim is looked up
const locator = (source, claim) => (source === 'pubchem' ? `AtomicNumber=${claim.subject}` : `P1086=${claim.subject}`);

function agree(a, b) {
  const x = claimOf(a), y = claimOf(b);
  if (x === null || y === null || x.subject !== y.subject || x.relation !== y.relation) return false;
  return x.relation === 'weight' ? meets(interval(x.value), interval(y.value)) : same(x.relation, x.value, y.value);
}

const domain = { id: DOMAIN.id, relations: RELATIONS, canonical: DOMAIN.canonical, independent: DOMAIN.independent, method: DOMAIN.method, parse: { pubchem: parsePubchem, wikidata: parseWikidata }, answer, claimOf, mentions, trained, locator, agree };
return { RELATIONS, DOMAIN, claimOf, interval, meets, parsePubchem, DALTON, parseWikidata, answer, mentions, read, trained, locator, agree, domain };
})();

// kernel/store.mjs, inlined byte for byte (imports read the scopes above; export removed)
const STORE = (() => {
// store.mjs — the assertion store: the seed's thirteen rules (steps/3-the-seed.md, G8 and G10 as amended by step 4)
// as one pure organ, for any domain. A store is plain data; every call takes a store and returns a new one.
//
//   create(domainId)                         → an empty store
//   step(store, domain, { sources, controls, proposals, answerers }) → { store, written, halted, waiting, held }
//       1 hashes every source it is handed and refuses bytes that do not match their hash (G2); one checker per
//         source's bytes and method; a new checker is admitted only by passing every control (G6); a retired one
//         never returns, a repaired one comes in as new (G10)
//       2 runs every control on every active checker before any write (G7); a checker that flips one is retired and
//         everything it supported goes back to outstanding (G8), and NOTHING is written in that step
//       3 judges again every record whose checkers have changed: retired, superseded by new bytes (G9), or joined
//       4 judges each proposal: counted, never averaged (G5); every sender metered (G13)
//   judge(domain, ctx, claim, spent)         → the record a claim earns now: verdict, status, the seven rings
//   exportRecords(store)                     → the retained records, six fields each, nothing else (G13)
//   importRecords(store, domain, input, records, sender) → a step on their claims, judged by our own checks only
//   ground(store, domain, input, claim)      → agrees | disagrees | silent | refused (G11 by subject, G12 spent)
//   summary(store)                           → the counts a page shows
// The seven rings (2 3 5 7 11 13 17): sources intact · canonical supports · an independent source supports ·
// nothing contradicts · controls clean at the write · names no subject in training · not yet spent. The state is
// their product, a divisor of 510510; retained exactly when it divides by 2310, may ground exactly at 510510.
// Pure and total: no clock, no network, no I/O; garbage in gives a refusal, never a throw.
const { sha256 } = SHA256;

const PRIMES = [2, 3, 5, 7, 11, 13, 17];
const RETAINED = 2310;
const GROUNDS = 510510;
const METER = { after: 20, floor: 0.25 };
const FIELDS = ['check_method', 'claim', 'confidence', 'provenance', 'sha256', 'status'];

const clone = (x) => JSON.parse(JSON.stringify(x));
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);

// canon(x) → JSON with every object's keys in order, so one record has one hash wherever it is made
function canon(x) {
  if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
  if (isObj(x)) return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
  try { return JSON.stringify(x) ?? 'null'; } catch { return 'null'; }
}
// recordHash(r) → the record's name: the hash of its claim, provenance and check method ('' for what cannot be hashed)
function recordHash(r) {
  try { return sha256(canon({ claim: r.claim, provenance: r.provenance, check_method: r.check_method })); } catch { return ''; }
}
const bloom = (rings) => PRIMES.reduce((n, p, i) => (rings[i] === true ? n * p : n), 1);
// ringsOf(n) → which rings a state lights; a state is valid exactly when it is the product of the primes that divide it
function ringsOf(n) {
  const lit = PRIMES.map((p) => Number.isInteger(n) && n % p === 0);
  return bloom(lit) === n ? lit : PRIMES.map(() => false);
}

function create(domainId) {
  return { v: 'assertion-store/1', domain: String(domainId), clock: 0, checkers: {}, retired: [], records: {}, meter: {}, log: [] };
}

const keyOf = (c) => `${c.subject}|${c.relation}|${c.value}`;
const isStore = (x) => isObj(x) && Number.isInteger(x.clock) && isObj(x.checkers) && Array.isArray(x.retired) && isObj(x.records) && isObj(x.meter) && Array.isArray(x.log);
// the controls that count: a claim the domain can read, and a verdict that is true or false, nothing in between
const controlsOf = (domain, controls) => list(controls).filter((k) => isObj(k) && typeof k.known === 'boolean' && domain.claimOf(k.claim) !== null);
// test(domain, ans, table, controls, clock) → whether one checker gets every control right, and has a true and a false
// control for each relation to be tested on (a checker no control can catch out is not trusted)
function test(domain, ans, table, controls, clock) {
  const flips = [], seen = new Set();
  controls.forEach((k, i) => {
    const c = domain.claimOf(k.claim);
    if (ans(table, c, clock) !== (k.known ? 'supports' : 'contradicts')) flips.push(i);
    seen.add(`${c.relation}|${k.known}`);
  });
  const untested = domain.relations.filter((r) => !seen.has(`${r}|true`) || !seen.has(`${r}|false`));
  return { pass: flips.length === 0 && untested.length === 0, flips, untested };
}

// judge(domain, ctx, claim, spent): ctx = { tables, intact, active: { [source]: { key, sha, method, ans } }, clean, clock }
function judge(domain, ctx, claim, spent) {
  const c = domain.claimOf(claim);
  if (c === null) return null;
  const named = [domain.canonical, ...domain.independent], answers = {}, cited = [], by = [];
  for (const id of named) {
    const a = ctx.active[id];
    if (!a) continue;
    answers[id] = a.ans(ctx.tables[id], c, ctx.clock);
    cited.push({ id, role: id === domain.canonical ? 'canonical' : 'independent', sha256: a.sha, method: a.method, locator: domain.locator(id, c) });
    if (answers[id] === 'supports') by.push(a.key);
  }
  const said = Object.values(answers), sup = said.filter((a) => a === 'supports').length, con = said.filter((a) => a === 'contradicts').length;
  const rings = [
    named.every((id) => ctx.intact[id] === true),
    answers[domain.canonical] === 'supports',
    domain.independent.some((id) => answers[id] === 'supports'),
    con === 0,
    ctx.clean === true,
    !domain.mentions(c, Object.values(ctx.tables)).some((n) => domain.trained(n)),
    spent !== true,
  ];
  let verdict = 'PENDING', why;
  if (!rings[0]) why = 'a source is missing, or its bytes do not match the hash given for them';
  else if (!rings[4]) why = 'a control failed in this step, so nothing is written until every control passes';
  else if (con > 0 && sup === 0) { verdict = 'BLOCK'; why = 'contradicted, and nothing supports it'; }
  else if (con > 0) why = 'the sources disagree: one contradiction blocks retention, however much supports it';
  else if (!rings[1]) why = 'the canonical source does not say this';
  else if (!rings[2]) why = 'only one source says this';
  else { verdict = 'PASS'; why = 'the canonical source and an independent one say this, and nothing contradicts it'; }
  const rec = {
    claim: c, provenance: { proposer: '', sources: cited }, check_method: { domain: domain.id, relation: c.relation, rule: domain.method[c.relation] },
    status: verdict === 'PASS' ? 'retained' : rings[4] ? 'outstanding' : 'provisional', confidence: { supports: sup, contradicts: con, silent: said.length - sup - con },
    sha256: '', verdict, why, rings, bloom: bloom(rings), by, spent: spent === true, sig: Object.values(ctx.active).map((a) => a.key).sort().join(' '),
  };
  return rec;
}
function seal(rec, proposer) { rec.provenance.proposer = proposer; rec.sha256 = recordHash(rec); return rec; }

function step(store, domain, input) {
  const inp = isObj(input) ? input : {};
  if (!isStore(store)) return { store: null, written: 0, halted: true, waiting: list(inp.proposals), held: [], why: 'not a store' };
  const s = clone(store);
  s.clock += 1;
  const log = (kind, more) => s.log.push({ at: s.clock, kind, ...more });
  const controls = controlsOf(domain, inp.controls), proposals = list(inp.proposals);
  const ctx = { tables: {}, intact: {}, active: {}, clean: false, clock: s.clock };
  // 1 · sources and checkers
  for (const id of [domain.canonical, ...domain.independent]) {
    const src = list(inp.sources).find((x) => isObj(x) && x.id === id), text = src && typeof src.text === 'string' ? src.text : null;
    const sha = text === null ? '' : sha256(text);
    ctx.intact[id] = text !== null && sha === src.sha256;
    if (!ctx.intact[id]) { log('source', { id, why: text === null ? 'missing' : 'its bytes do not match the hash given for them' }); continue; }
    const over = isObj(inp.answerers) && isObj(inp.answerers[id]) && typeof inp.answerers[id].fn === 'function' ? inp.answerers[id] : null;
    const method = over ? String(over.method) : domain.id, ans = over ? over.fn : domain.answer, key = `${id}|${method}|${sha}`;
    ctx.tables[id] = domain.parse[id](text);
    for (const [k, ch] of Object.entries(s.checkers)) if (ch.source === id && k !== key && ch.state === 'active') { ch.state = 'superseded'; log('superseded', { key: k }); }
    if (s.retired.includes(key)) continue;
    if (!s.checkers[key]) {
      const t = test(domain, ans, ctx.tables[id], controls, s.clock);
      s.checkers[key] = { source: id, method, sha256: sha, state: t.pass ? 'active' : 'refused', since: s.clock };
      if (!t.pass) { s.retired.push(key); log('refused', { key, flips: t.flips, untested: t.untested }); continue; }
      log('admitted', { key });
    }
    s.checkers[key].state = 'active';
    ctx.active[id] = { key, sha, method, ans };
  }
  // 2 · every control, on every active checker, before any write
  let flipped = false;
  for (const [id, a] of Object.entries(ctx.active)) {
    const t = test(domain, a.ans, ctx.tables[id], controls, s.clock);
    if (t.pass) continue;
    flipped = true;
    s.retired.push(a.key); s.checkers[a.key].state = 'retired'; s.checkers[a.key].since = s.clock;
    log('retired', { key: a.key, flips: t.flips, untested: t.untested });
    delete ctx.active[id];
  }
  if (flipped) {
    for (const rec of Object.values(s.records)) {
      if (rec.status !== 'retained' || !rec.by.some((k) => s.retired.includes(k))) continue;
      rec.status = 'outstanding'; rec.verdict = 'PENDING'; rec.why = 'a checker it rested on flipped a control and was retired'; rec.rings[4] = false; rec.bloom = bloom(rec.rings);
      log('recalled', { claim: rec.claim });
    }
    log('halted', { waiting: proposals.length });
    return { store: s, written: 0, halted: true, waiting: proposals, held: [] };
  }
  ctx.clean = true;
  // 3 · what rests on checkers that are no longer the active ones is judged again
  const sig = Object.values(ctx.active).map((a) => a.key).sort().join(' ');
  let again = 0;
  for (const [k, rec] of Object.entries(s.records)) {
    if (rec.sig === sig) continue;
    const was = rec.status, now = seal(judge(domain, ctx, rec.claim, rec.spent), rec.provenance.proposer);
    s.records[k] = now; again += 1;
    if (now.status !== was) log('changed', { claim: rec.claim, from: was, to: now.status });
  }
  if (again > 0) log('judged again', { count: again, checkers: sig });
  // 4 · the proposals, each sender metered
  let written = 0;
  const held = [];
  for (const p of proposals) {
    const sender = isObj(p) && typeof p.proposer === 'string' && p.proposer !== '' ? p.proposer : 'unnamed';
    if (!s.meter[sender]) s.meter[sender] = { seen: 0, kept: 0, held: 0 };
    const m = s.meter[sender];
    if (m.seen >= METER.after && m.kept < METER.floor * m.seen) { m.held += 1; held.push(p); continue; }
    m.seen += 1;
    const c = domain.claimOf(isObj(p) ? p.claim : null);
    if (c === null) { log('unreadable', { sender }); continue; }
    const k = keyOf(c);
    if (!s.records[k]) { s.records[k] = seal(judge(domain, ctx, c, false), sender); written += 1; }
    if (s.records[k].status === 'retained') m.kept += 1;
  }
  if (held.length > 0) log('held', { count: held.length });
  return { store: s, written, halted: false, waiting: [], held };
}

function exportRecords(store) {
  return Object.values(isObj(store) && isObj(store.records) ? store.records : {}).filter((r) => r.status === 'retained').map((r) => Object.fromEntries(FIELDS.map((f) => [f, clone(r[f])])));
}

// a record from outside is a proposal here: its status and confidence are its sender's word, and are not read
function importRecords(store, domain, input, records, sender) {
  const proposals = [], dropped = [];
  for (const r of list(records)) {
    const ok = isObj(r) && Object.keys(r).sort().join(',') === FIELDS.join(',') && typeof r.sha256 === 'string' && r.sha256.length === 64 && r.sha256 === recordHash(r);
    if (ok) proposals.push({ claim: r.claim, proposer: String(sender) });
    else dropped.push(isObj(r) && typeof r.sha256 === 'string' ? r.sha256 : null);
  }
  const out = step(store, domain, { ...(isObj(input) ? input : {}), proposals });
  return { ...out, dropped };
}

function ground(store, domain, input, claim) {
  if (!isStore(store)) return { store: null, answer: 'refused', why: 'not a store' };
  const s = clone(store), c = domain.claimOf(claim);
  if (c === null) return { store: s, answer: 'refused', why: 'not a claim this store can read' };
  const tables = list(isObj(input) ? input.sources : []).filter((x) => isObj(x) && typeof x.text === 'string' && typeof domain.parse[x.id] === 'function').map((x) => domain.parse[x.id](x.text));
  const inTraining = domain.mentions(c, tables).filter((n) => domain.trained(n));
  if (inTraining.length > 0) return { store: s, answer: 'refused', why: `it names a subject in the training part (${inTraining.join(', ')}), so grounding it would be circular` };
  const same = Object.values(s.records).filter((r) => r.status === 'retained' && r.claim.subject === c.subject && r.claim.relation === c.relation);
  if (same.length === 0) return { store: s, answer: 'silent', why: 'the store holds nothing settled on this' };
  // the records that agree with the claim, if any do; else the ones it disagrees with. Either way one is used, and spent
  const agreeing = same.filter((r) => domain.agree(r.claim, c)), answer = agreeing.length > 0 ? 'agrees' : 'disagrees';
  const used = (agreeing.length > 0 ? agreeing : same).find((r) => !r.spent);
  if (!used) return { store: s, answer: 'refused', why: 'the record on this has been used once already, so using it again would be circular' };
  used.spent = true; used.rings[6] = false; used.bloom = bloom(used.rings);
  s.log.push({ at: s.clock, kind: 'grounded', claim: c, answer, record: used.sha256 });
  return { store: s, answer, why: answer === 'agrees' ? 'a retained record says the same' : 'a retained record says otherwise', record: used.sha256 };
}

function summary(store) {
  const recs = Object.values(isObj(store) && isObj(store.records) ? store.records : {});
  const by = (f) => recs.reduce((o, r) => { const k = f(r); o[k] = (o[k] || 0) + 1; return o; }, {});
  return {
    records: recs.length, retained: recs.filter((r) => r.status === 'retained').length, outstanding: recs.filter((r) => r.status === 'outstanding').length,
    verdicts: by((r) => r.verdict), grounds: recs.filter((r) => r.bloom === GROUNDS).length,
    relations: by((r) => `${r.claim.relation} ${r.status}`),
    checkers: Object.values(isObj(store) && isObj(store.checkers) ? store.checkers : {}).reduce((o, ch) => { o[ch.state] = (o[ch.state] || 0) + 1; return o; }, {}),
  };
}
return { PRIMES, RETAINED, GROUNDS, METER, FIELDS, canon, recordHash, bloom, ringsOf, create, isStore, judge, step, exportRecords, importRecords, ground, summary };
})();

// kernel/manifest.mjs, inlined byte for byte (imports read the scopes above; export removed)
const MANIFEST = (() => {
// manifest.mjs — learn, then prepare, then execute: the store's write in two moves, so that what will be written is
// fixed by hash and shown before anything is written. The shape lines up with the learning manifest of the assertion
// store in Gary W. Floyd's distributed-intelligence work (prepare a hashed manifest with zero writes, then a separate
// step that writes), so a future bridge can read both. The field names follow that shape; every count here is ours.
//   prepare(store, domain, input) → { manifest, store }: the step worked out on a copy; the store handed in comes back
//                                    untouched and the manifest says database_writes: 0
//   execute(store, domain, input, manifest) → { store, manifest, written, why }: prepares again and writes only when the
//                                    new manifest is the one handed in, field for field (sources, tasks, controls and the
//                                    store itself unchanged since), and its stage is LEARNING_PREPARED
//   STAGES                         → LEARNING_PREPARED · LEARNING_HALTED (a control failed: nothing may be written) ·
//                                    LEARNING_EXECUTED · LEARNING_REFUSED
// Field meanings in this store: original_assertions = the new claims the tasks would add; retained_provisional = those
// that would be kept (provisional until executed); outstanding = those that would wait; learning_pages = the subjects
// the tasks touch (each a row of the canonical table); requests = the tasks offered; regression_controls = the controls
// that count. Pure and total: garbage gives a refused manifest, never a throw, and never a write.
const S = STORE;
const { sha256 } = SHA256;

const STAGES = { prepared: 'LEARNING_PREPARED', halted: 'LEARNING_HALTED', executed: 'LEARNING_EXECUTED', refused: 'LEARNING_REFUSED' };
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);

function prepare(store, domain, input) {
  const inp = isObj(input) ? input : {}, tasks = list(inp.proposals);
  const src = list(inp.sources).find((x) => isObj(x) && x.id === domain.canonical), text = src && typeof src.text === 'string' ? src.text : '';
  const out = S.step(store, domain, inp);
  if (out.store === null) return { store, manifest: { stage: STAGES.refused, why: 'not a store', database_writes: 0 } };
  const before = new Set(Object.keys(store.records)), added = Object.keys(out.store.records).filter((k) => !before.has(k)).sort();
  const index = Object.keys(out.store.records).sort().map((k) => [k, out.store.records[k].status, out.store.records[k].sha256]);
  const claims = tasks.map((p) => domain.claimOf(isObj(p) ? p.claim : null)).filter((c) => c !== null);
  const manifest = {
    canonical_source_sha256: sha256(text), database_writes: 0, index_sha256: sha256(S.canon(index)),
    learning_pages: new Set(claims.map((c) => c.subject)).size, original_assertions: added.length,
    outstanding_assertions: added.filter((k) => out.store.records[k].status !== 'retained').length,
    regression_controls: list(inp.controls).filter((k) => isObj(k) && typeof k.known === 'boolean' && domain.claimOf(k.claim) !== null).length,
    requests: tasks.length, retained_provisional_assertions: added.filter((k) => out.store.records[k].status === 'retained').length,
    stage: out.halted ? STAGES.halted : STAGES.prepared, store_sha256: sha256(S.canon(store)), tasks_sha256: sha256(S.canon(tasks)),
  };
  return { store, manifest };
}

function execute(store, domain, input, manifest) {
  const again = prepare(store, domain, input).manifest, given = isObj(manifest) ? manifest : {};
  const differs = Object.keys(again).filter((k) => S.canon(again[k]) !== S.canon(given[k]));
  const refuse = (why) => ({ store, manifest: { ...again, stage: STAGES.refused, why }, written: 0, why });
  if (again.stage !== STAGES.prepared) return refuse(again.stage === STAGES.halted ? 'a control failed while preparing: nothing may be written' : 'nothing was prepared');
  if (differs.length > 0) return refuse(`changed since it was prepared: ${differs.join(', ')}`);
  const out = S.step(store, domain, input);
  return { store: out.store, manifest: { ...again, database_writes: out.written, stage: STAGES.executed }, written: out.written, why: 'the manifest still matched, so it was written' };
}
return { STAGES, prepare, execute };
})();

// page/nodecrypto.mjs, inlined byte for byte (imports read the scopes above; export removed)
const NODECRYPTO = (() => {
// nodecrypto.mjs — the one thing the seam's kernels take from node, createHash('sha256'), done in the browser with this
// store's own SHA-256. Text in, hex out, which is all the kernels ask of it. test/seam.test.mjs holds it to node's own.
const { sha256 } = SHA256;

function createHash() {
  let data = '';
  return {
    update(s) { data += String(s); return this; },
    digest() { return sha256(data); },
  };
}
return { createHash };
})();

// vendor/seam/assertion.mjs, inlined byte for byte (imports read the scopes above; export removed)
const ASSERTION = (() => {
// assertion.mjs — the DSI bridge's shared language. Pure (deterministic, no I/O), never throws.
//
// Two sovereign estates trade VERIFIED value through one thin, content-hashed record and nothing else: Kar's genesis
// cousins GENERATE and propose; an assertion store (the DSI design is Gary W. Floyd's — see NOTICE) VERIFIES and
// retains. Neither side commits on the other's say-so, and neither side's insides cross.
//
//   seal(a)                    → { ok, record } | { ok: false, why }   the record, with sha256 of WHAT it claims
//                                (claim + provenance + check_method; status and confidence are not identity)
//   intact(r)                  → true when the record's sha256 still matches its content (no edit after sealing)
//   crossIn(r, from)           → { ok, record } the receiving side's gate: a proposal from the cousins arrives
//                                'provisional' whatever it claims (a sender cannot promote itself); from the store,
//                                only an intact record is accepted, status kept
//   split(records, held, seed) → { train, held, overlap } deterministic by content hash; overlap is always 0
//   groundable(r, trainShas)   → { ok, why } may this record ground a cousin answer? only intact, RETAINED, and NEVER
//                                trained on — the circular-grounding guard (the prime risk)
//   ground(claim, held, train) → 'supported' | 'contradicted' | 'unknown' against the groundable held records
//   reverify(r, sourceSha)     → the record, demoted to 'outstanding' when its source changed under it
//   hibernate(r, why)          → the record as a 'spore' (kept, never deleted) with the reason
//   meter(crossings, floor)    → { sent, verified, dropped, ratio, ok } every crossing must return a verified record
const { createHash } = NODECRYPTO;

const STATUS = Object.freeze(['provisional', 'retained', 'outstanding', 'spore']);
const str = (x) => (typeof x === 'string' ? x.trim() : '');
const norm = (s) => str(s).toLowerCase().replace(/\s+/g, ' ');
const sha = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
const identity = (r) => ({ s: norm(r.claim.s), p: norm(r.claim.p), o: norm(r.claim.o), provenance: str(r.provenance), check_method: str(r.check_method) });

function seal(a) {
  const x = a !== null && typeof a === 'object' ? a : {};
  const c = x.claim !== null && typeof x.claim === 'object' ? x.claim : {};
  if (!str(c.s) || !str(c.p) || !str(c.o)) return { ok: false, why: 'a claim needs a subject, a predicate and an object' };
  if (!str(x.provenance)) return { ok: false, why: 'a claim needs its provenance (where it came from)' };
  if (!str(x.check_method)) return { ok: false, why: 'a claim needs the method that checks it' };
  const status = STATUS.includes(x.status) ? x.status : 'provisional';
  const conf = Number(x.confidence);
  const record = { claim: { s: str(c.s), p: str(c.p), o: str(c.o) }, provenance: str(x.provenance), check_method: str(x.check_method), status,
    confidence: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0 };
  return { ok: true, record: { ...record, sha256: sha(identity(record)) } };
}

function intact(r) {
  return r !== null && typeof r === 'object' && r.claim !== null && typeof r.claim === 'object' && typeof r.sha256 === 'string' && r.sha256 === sha(identity(r));
}

function crossIn(r, from) {
  if (!intact(r)) return { ok: false, why: 'the record does not match its own hash' };
  if (from === 'cousins') return { ok: true, record: { ...r, status: 'provisional' } };
  if (from === 'store') return { ok: true, record: { ...r } };
  return { ok: false, why: 'a record must come from the cousins or the store' };
}

function split(records, heldFraction, seed) {
  const f = Number(heldFraction);
  const rs = (Array.isArray(records) ? records : []).filter(intact);
  const held = [], train = [];
  for (const r of rs) {
    const u = parseInt(sha({ k: r.sha256, seed: String(seed) }).slice(0, 8), 16) / 0x100000000;   // 0..1, fixed by content + seed
    (u < f ? held : train).push(r);
  }
  const trainShas = new Set(train.map((r) => r.sha256));
  return { train, held, overlap: held.filter((r) => trainShas.has(r.sha256)).length };
}

function groundable(r, trainShas) {
  if (!intact(r)) return { ok: false, why: 'not intact' };
  if (r.status !== 'retained') return { ok: false, why: `status is ${r.status}, only a retained assertion grounds` };
  if (!(trainShas instanceof Set)) return { ok: false, why: 'the training list is unknown, so circular grounding cannot be ruled out' };
  if (trainShas.has(r.sha256)) return { ok: false, why: 'the cousins trained on this assertion: grounding on it would be circular' };
  return { ok: true };
}

function ground(claim, held, trainShas) {
  const c = claim !== null && typeof claim === 'object' ? claim : {};
  const s = norm(c.s), p = norm(c.p), o = norm(c.o);
  if (!o) return 'unknown';   // a missing subject or predicate already matches no record below
  let verdict = 'unknown';
  for (const r of Array.isArray(held) ? held : []) {
    if (!groundable(r, trainShas).ok || norm(r.claim.s) !== s || norm(r.claim.p) !== p) continue;
    if (norm(r.claim.o) === o) return 'supported';
    verdict = 'contradicted';
  }
  return verdict;
}

function reverify(r, sourceSha) {
  if (r === null || typeof r !== 'object') return r;
  const was = str(r.source_sha256);
  return was && str(sourceSha) && was !== str(sourceSha) ? { ...r, status: 'outstanding', demoted: 'its source changed under it' } : r;
}

function hibernate(r, why) {
  if (r === null || typeof r !== 'object') return r;
  return { ...r, status: 'spore', spore: str(why) || 'kept, not deleted' };
}

function meter(crossings, floor) {
  const cs = Array.isArray(crossings) ? crossings : [];
  const verified = cs.filter((c) => c && intact(c.returned)).length;
  const sent = cs.length, f = Number.isFinite(floor) ? floor : 0.5;
  const ratio = sent ? verified / sent : 0;
  return { sent, verified, dropped: sent - verified, ratio, ok: sent > 0 && ratio >= f };
}
return { STATUS, seal, intact, crossIn, split, groundable, ground, reverify, hibernate, meter };
})();

// vendor/seam/farend.mjs, inlined byte for byte (imports read the scopes above; export removed)
const FAREND = (() => {
// farend.mjs — the far end of the seam: a mirror of an evidence-and-receipts endpoint that speaks the crossing
// contract. It is written apart from the sender: its own canonical form, its own hash (WebCrypto), its own shape
// checks. The one thing it shares is the one-way guard, crossIn, which is the seam itself.
//
//   receive(bytes, { check, at, gate }) → the far end's receipt for exactly those bytes. `check` is the far end's own
//                                         checker for a claim it knows how to check; only that can retain a record.
//   sign(receipt, keys)                  → the receipt signed with the far end's Ed25519 key
//   newKey()                             → a new Ed25519 key pair (the private half cannot be read back out)
// receive never throws, whatever bytes arrive; a checker that throws leaves the record held, not retained.
const { crossIn } = ASSERTION;

const NAME = 'evidence-receipts mirror';
const LIMIT = Object.freeze({ envelope: 16384, field: 2000 });
const STATUSES = ['provisional', 'retained', 'outstanding', 'spore'];
const HEX = /^[0-9a-f]{64}$/;
const FIELDS = ['claim', 'provenance', 'check_method', 'status', 'confidence', 'sha256'];

const utf8 = (t) => new TextEncoder().encode(t);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const only = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
const text = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= LIMIT.field;
// the contract's own normal form for the parts of a claim: trimmed, lower case, one space between words
const fold = (v) => v.trim().toLowerCase().split(/\s+/).join(' ');

async function digest(bytes) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
// identityText(record) → exactly what a record's hash covers: the claim, its provenance and how it is checked
const identityText = (r) => JSON.stringify({ s: fold(r.claim.s), p: fold(r.claim.p), o: fold(r.claim.o), provenance: r.provenance.trim(), check_method: r.check_method.trim() });
// sorted(x) → JSON with keys in order at every depth
function sorted(x) {
  if (x === null || typeof x !== 'object') return JSON.stringify(x) ?? 'null';
  if (Array.isArray(x)) return `[${x.map((v) => sorted(v)).join(',')}]`;
  const parts = [];
  for (const k of Object.keys(x).sort()) parts.push(`${JSON.stringify(k)}:${sorted(x[k])}`);
  return `{${parts.join(',')}}`;
}

// shape(message) → why it is not one record under this contract, or null when it is
function shape(msg) {
  if (!only(msg, ['v', 'record'])) return 'the envelope must be exactly a version and one record';
  if (msg.v !== 'seam/1') return 'not the seam/1 contract';
  const r = msg.record;
  if (!only(r, FIELDS)) return 'the record must carry exactly its six fields';
  if (!only(r.claim, ['s', 'p', 'o']) || ![r.claim.s, r.claim.p, r.claim.o].every(text)) return 'the claim must be a subject, a predicate and an object';
  if (!text(r.provenance) || !text(r.check_method)) return 'the provenance and the check method must be text';
  if (!STATUSES.includes(r.status)) return 'unknown status';
  if (!(typeof r.confidence === 'number' && r.confidence >= 0 && r.confidence <= 1)) return 'the confidence must be from 0 to 1';
  if (!(typeof r.sha256 === 'string' && HEX.test(r.sha256))) return 'the record carries no sha256';
  return null;
}

const holdOnly = 'this end has no checker for this kind of claim: it holds the record and does not retain it';
const HELD = { stage: 'LEARNING_PREPARED', database_writes: 0, requests: 1, original_assertions: 1, outstanding_assertions: 1, retained_provisional_assertions: 0 };

async function receive(input, options) {
  const { check = null, at = null, gate = crossIn } = isObj(options) ? options : {};
  const bytes = typeof input === 'string' ? utf8(input) : input instanceof Uint8Array ? input : new Uint8Array(0);
  const wire = await digest(bytes);
  const reply = async (body) => {
    const full = { v: 'seam-receipt/1', endpoint: NAME, wire_sha256: wire, ...body, ...(at === null ? {} : { at: String(at) }) };
    return { ...full, receipt_sha256: await digest(utf8(sorted(full))) };
  };
  const refuse = (why, known) => reply({
    received_sha256: null, record_sha256: null, match: false, sender_status: null, held_as: 'refused', verdict: 'REFUSED', why, stage: 'LEARNING_REFUSED',
    checks: [{ id: 'refused', ok: false, detail: why }], record: null, manifest: { stage: 'LEARNING_REFUSED', database_writes: 0 }, ...known,
  });
  if (bytes.length > LIMIT.envelope) return refuse('the envelope is larger than the contract allows');
  let msg;
  try { msg = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { return refuse('the bytes are not UTF-8 JSON'); }
  const bad = shape(msg);
  if (bad !== null) return refuse(bad);
  const record = msg.record, recomputed = await digest(utf8(identityText(record)));
  const known = { received_sha256: record.sha256, record_sha256: recomputed, sender_status: record.status };
  if (recomputed !== record.sha256) return refuse('the record does not match its own hash', known);

  // THE ONE-WAY GUARD: whoever sends it is a proposer. It arrives provisional, whatever it says about itself.
  let held = record;
  const passed = gate(record, 'cousins');
  if (!passed.ok) return refuse(passed.why, known);
  held = passed.record;

  // only the far end's own check can retain: it is asked after the guard, on a copy
  let own = null, failed = false;
  try { own = check === null ? null : await check({ ...held, claim: { ...held.claim } }); } catch { failed = true; }
  // A CHECKER MAY ALSO REFUSE (2026-12-26). The contract has always had a refusal — "a normal 200 reply with
  // match: false, held_as: refused, a why, and record: null" — but only a malformed envelope could earn one, so a
  // claim this end could not support came back HELD, as an unverified proposal. With a general checker (one that
  // reads a claim's words back out of a real source) that is the wrong answer: a claim whose words are not in the
  // source is not waiting for anything, it is unsupported, and the honest reply is no. So a checker's own refusal
  // is carried through.
  if (isObj(own) && own.held_as === 'refused') return refuse(String(own.why || 'the far end\'s own checker refused this claim'), known);
  const answered = isObj(own) && ['retained', 'outstanding'].includes(own.held_as);
  const heldAs = answered ? own.held_as : held.status;
  const why = answered ? String(own.why) : failed ? 'the far end\'s own check did not run: it holds the record and does not retain it' : holdOnly;
  const manifest = answered && isObj(own.manifest) ? own.manifest : HELD;
  const promoted = record.status === 'provisional' ? 'it arrived as a proposal' : `it arrived claiming to be ${record.status}; a sender cannot promote itself`;
  return reply({
    ...known, match: true, held_as: heldAs, verdict: answered ? String(own.verdict) : 'PENDING', why, stage: String(manifest.stage),
    checks: [
      { id: 'one-record', ok: true, detail: 'exactly one record arrived: six fields and nothing else' },
      { id: 'hash', ok: true, detail: 'the record hash was recomputed here and matches the one sealed' },
      { id: 'one-way', ok: true, detail: `${promoted}, so it was held as provisional before anything else` },
      { id: 'own-check', ok: heldAs === 'retained', detail: why },
    ],
    record: { ...held, status: heldAs }, manifest,
  });
}

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
async function newKey() { return globalThis.crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']); }
async function sign(receipt, keys) {
  const subtle = globalThis.crypto.subtle;
  const public_key = b64(new Uint8Array(await subtle.exportKey('raw', keys.publicKey)));
  const sig = b64(new Uint8Array(await subtle.sign({ name: 'Ed25519' }, keys.privateKey, utf8(receipt.receipt_sha256))));
  return { ...receipt, signature: { alg: 'Ed25519', public_key, sig } };
}
return { NAME, LIMIT, digest, identityText, sorted, shape, receive, newKey, sign };
})();

// kernel/seamstore.mjs, inlined byte for byte (imports read the scopes above; export removed)
const SEAMSTORE = (() => {
// seamstore.mjs — the far end's own check for a claim it can check: an element claim that crossed the seam is judged by
// this store's own rules, against both sources held by their hashes, after every control passes. Nothing the sender said
// about the claim is used: only its subject, predicate and object. The write is the store's own two moves, prepare
// (zero writes, everything fixed by hash) then execute, and the manifest goes back with the receipt.
//
//   worldOf(manifest, texts, controls) → { sources, controls, tables } this far end checks against, or null
//   claimFrom(record, tables)          → the element claim the record makes, or null when this store cannot read it
//   judgeRecord(record, world)         → { held_as, verdict, why, manifest }, or null when there is no checker for it
// Pure and total: no clock, no network, no I/O; garbage gives null or a refusal, never a throw.
const E = ELEMENTS;
const S = STORE;
const M = MANIFEST;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x) => (typeof x === 'string' ? x.trim() : '');
// the predicates this store reads, and the relation each one names
const RELATION = { symbol: 'symbol', name: 'name', 'atomic weight': 'weight', 'standard atomic weight': 'weight', weight: 'weight' };
const SENTENCE = {
  symbol: (s, o) => `the symbol of ${s} is ${o}`,
  name: (s, o) => `the name of ${s} is ${o}`,
  weight: (s, o) => `the atomic weight of ${s} is ${o}`,
};

function worldOf(manifest, texts, controls) {
  const list = isObj(manifest) && Array.isArray(manifest.sources) ? manifest.sources : [];
  const sources = list.map((m) => ({ id: str(isObj(m) ? m.id : ''), text: isObj(texts) && isObj(m) ? texts[m.file] : null, sha256: str(isObj(m) ? m.sha256 : '') }));
  const pub = sources.find((x) => x.id === 'pubchem'), wiki = sources.find((x) => x.id === 'wikidata');
  if (!pub || !wiki || typeof pub.text !== 'string' || typeof wiki.text !== 'string' || !Array.isArray(controls) || controls.length === 0) return null;
  return { sources, controls, tables: [E.parsePubchem(pub.text), E.parseWikidata(wiki.text)] };
}

function claimFrom(record, tables) {
  const c = isObj(record) && isObj(record.claim) ? record.claim : {};
  const word = str(c.p).toLowerCase().replace(/\s+/g, ' ');
  if (!Object.prototype.hasOwnProperty.call(RELATION, word)) return null;
  // an empty subject or object makes no sentence the reader accepts, so it needs no guard of its own
  const relation = RELATION[word], subject = str(c.s), object = str(c.o);
  const read = E.read(SENTENCE[relation](/^\d{1,3}$/.test(subject) ? `element ${subject}` : subject, object), tables);
  return read.ok && read.claim.relation === relation ? read.claim : null;
}

function judgeRecord(record, world) {
  try {
    if (!isObj(world) || !Array.isArray(world.sources) || !Array.isArray(world.tables)) return null;
    const claim = claimFrom(record, world.tables);
    if (claim === null) return null;
    const input = { sources: world.sources, controls: world.controls, proposals: [{ claim, proposer: 'seam' }] };
    const empty = S.create(E.DOMAIN.id);
    const prepared = M.prepare(empty, E.domain, input).manifest;
    const done = M.execute(empty, E.domain, input, prepared);
    const kept = done.store.records[`${claim.subject}|${claim.relation}|${claim.value}`];
    const checkers = Object.values(done.store.checkers).filter((c) => c.state === 'active').length;
    const why = checkers === 0 ? 'no checker passed every control against a source with its recorded hash, so nothing is kept' : kept.why;
    return { held_as: kept.status === 'retained' ? 'retained' : 'outstanding', verdict: kept.verdict, why: `element ${claim.subject}, ${claim.relation} "${claim.value}": ${why}`, manifest: done.manifest };
  } catch { return null; }
}
return { worldOf, claimFrom, judgeRecord };
})();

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
