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
import { sha256 } from './sha256.mjs';

export const PRIMES = [2, 3, 5, 7, 11, 13, 17];
export const RETAINED = 2310;
export const GROUNDS = 510510;
export const METER = { after: 20, floor: 0.25 };
export const FIELDS = ['check_method', 'claim', 'confidence', 'provenance', 'sha256', 'status'];

const clone = (x) => JSON.parse(JSON.stringify(x));
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);

// canon(x) → JSON with every object's keys in order, so one record has one hash wherever it is made
export function canon(x) {
  if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
  if (isObj(x)) return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
  try { return JSON.stringify(x) ?? 'null'; } catch { return 'null'; }
}
// recordHash(r) → the record's name: the hash of its claim, provenance and check method ('' for what cannot be hashed)
export function recordHash(r) {
  try { return sha256(canon({ claim: r.claim, provenance: r.provenance, check_method: r.check_method })); } catch { return ''; }
}
export const bloom = (rings) => PRIMES.reduce((n, p, i) => (rings[i] === true ? n * p : n), 1);
// ringsOf(n) → which rings a state lights; a state is valid exactly when it is the product of the primes that divide it
export function ringsOf(n) {
  const lit = PRIMES.map((p) => Number.isInteger(n) && n % p === 0);
  return bloom(lit) === n ? lit : PRIMES.map(() => false);
}

export function create(domainId) {
  return { v: 'assertion-store/1', domain: String(domainId), clock: 0, checkers: {}, retired: [], records: {}, meter: {}, log: [] };
}

const keyOf = (c) => `${c.subject}|${c.relation}|${c.value}`;
export const isStore = (x) => isObj(x) && Number.isInteger(x.clock) && isObj(x.checkers) && Array.isArray(x.retired) && isObj(x.records) && isObj(x.meter) && Array.isArray(x.log);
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
export function judge(domain, ctx, claim, spent) {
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

export function step(store, domain, input) {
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

export function exportRecords(store) {
  return Object.values(isObj(store) && isObj(store.records) ? store.records : {}).filter((r) => r.status === 'retained').map((r) => Object.fromEntries(FIELDS.map((f) => [f, clone(r[f])])));
}

// a record from outside is a proposal here: its status and confidence are its sender's word, and are not read
export function importRecords(store, domain, input, records, sender) {
  const proposals = [], dropped = [];
  for (const r of list(records)) {
    const ok = isObj(r) && Object.keys(r).sort().join(',') === FIELDS.join(',') && typeof r.sha256 === 'string' && r.sha256.length === 64 && r.sha256 === recordHash(r);
    if (ok) proposals.push({ claim: r.claim, proposer: String(sender) });
    else dropped.push(isObj(r) && typeof r.sha256 === 'string' ? r.sha256 : null);
  }
  const out = step(store, domain, { ...(isObj(input) ? input : {}), proposals });
  return { ...out, dropped };
}

export function ground(store, domain, input, claim) {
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

export function summary(store) {
  const recs = Object.values(isObj(store) && isObj(store.records) ? store.records : {});
  const by = (f) => recs.reduce((o, r) => { const k = f(r); o[k] = (o[k] || 0) + 1; return o; }, {});
  return {
    records: recs.length, retained: recs.filter((r) => r.status === 'retained').length, outstanding: recs.filter((r) => r.status === 'outstanding').length,
    verdicts: by((r) => r.verdict), grounds: recs.filter((r) => r.bloom === GROUNDS).length,
    relations: by((r) => `${r.claim.relation} ${r.status}`),
    checkers: Object.values(isObj(store) && isObj(store.checkers) ? store.checkers : {}).reduce((o, ch) => { o[ch.state] = (o[ch.state] || 0) + 1; return o; }, {}),
  };
}

export default { PRIMES, RETAINED, GROUNDS, METER, FIELDS, canon, recordHash, bloom, ringsOf, isStore, create, judge, step, exportRecords, importRecords, ground, summary };
