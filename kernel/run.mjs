// run.mjs — the run that counts, as pure code: build the store from the sources, run five drills on copies of it, and
// say what was measured. tools/populate.mjs feeds it the files and writes data/; the page feeds it the same files,
// fetched, and rebuilds every number in the tab.
//   measure({ manifest, texts, controls, seal, sealHolds }) → { store, run }
//     manifest   sources/manifest.json, as parsed           texts  { [file]: text } for every source file it names
//     controls   the controls list                          seal, sealHolds  what the caller found about SEAL.json
// The drills: 1 a checker that drifts, then a repaired one · 2 one byte of the canonical source changed, then put back ·
// 3 a poisoner offering 40 false claims · 4 every subject's symbol offered for grounding twice, then paraphrases that
// name a subject in training · 5 every retained record exported and imported into an empty store, and one bent.
// Pure and total: a missing source or a broken input gives a run that says so, never a throw.
import S from './store.mjs';
import E from './elements.mjs';
import { sha256 } from './sha256.mjs';
import { verdicts } from './claims.mjs';

const D = E.domain;
const ORDER = { symbol: 0, name: 1, weight: 2 };
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const kept = (st) => Object.keys(st.records).filter((k) => st.records[k].status === 'retained').sort();
// dec(m, s) → a whole number of units at a scale, written as a decimal
export function dec(m, s) {
  const t = BigInt(m).toString().padStart(s + 1, '0');
  return s === 0 ? t : `${t.slice(0, -s)}.${t.slice(-s)}`;
}
const said = (rows, n, rel) => (isObj(rows[n]) ? rows[n][rel] : []).map((v) => (rel === 'weight' ? `${dec(v.lo, v.s)} to ${dec(v.hi, v.s)}` : v));

// proposalsOf(text) → each element's symbol, name and atomic weight, exactly as the canonical table gives them
export function proposalsOf(text) {
  try {
    const t = JSON.parse(text).Table, col = (c) => t.Columns.Column.indexOf(c), out = [];
    for (const row of t.Row) {
      const n = Number(row.Cell[col('AtomicNumber')]);
      for (const [relation, c] of [['symbol', 'Symbol'], ['name', 'Name'], ['weight', 'AtomicWeight']]) out.push({ claim: { subject: n, relation, value: row.Cell[col(c)] }, proposer: 'pubchem rows' });
    }
    return out;
  } catch { return []; }
}

export function measure(input) {
  const inp = isObj(input) ? input : {}, list = isObj(inp.manifest) && Array.isArray(inp.manifest.sources) ? inp.manifest.sources.filter(isObj) : [];
  const texts = isObj(inp.texts) ? inp.texts : {}, controls = Array.isArray(inp.controls) ? inp.controls : [];
  const sources = list.map((m) => ({ id: m.id, text: typeof texts[m.file] === 'string' ? texts[m.file] : null, sha256: m.sha256 }));
  const text = (id) => { const x = sources.find((s) => s.id === id); return x && typeof x.text === 'string' ? x.text : ''; };
  const go = (store, more) => S.step(store, D, { sources, controls, proposals: [], ...more });
  const proposals = proposalsOf(text('pubchem'));
  const base = go(S.create(D.id), { proposals }).store;
  const pub = E.parsePubchem(text('pubchem')).rows, wiki = E.parseWikidata(text('wikidata')).rows;
  const subjects = Object.keys(pub).map(Number).sort((a, b) => a - b);
  const records = Object.values(base.records).sort((a, b) => a.claim.subject - b.claim.subject || ORDER[a.claim.relation] - ORDER[b.claim.relation]).map((r) => {
    const cite = (role) => { const x = r.provenance.sources.find((s) => s.role === role); return x ? x.sha256 : null; };
    return {
      subject: r.claim.subject, relation: r.claim.relation, value: r.claim.value, status: r.status, verdict: r.verdict, why: r.why, bloom: r.bloom,
      supports: r.confidence.supports, contradicts: r.confidence.contradicts, silent: r.confidence.silent,
      cites: { canonical: cite('canonical'), independent: cite('independent') }, hashOk: r.sha256 === S.recordHash(r), sha256: r.sha256, other: said(wiki, r.claim.subject, r.claim.relation),
    };
  });

  // 1 · a checker admitted honest that then says "supports" to everything, then a repaired one
  const at = base.clock;
  const drifting = { method: 'drill/drifting-checker', fn: (tb, c, clock) => (clock >= at + 2 ? 'supports' : E.answer(tb, c)) };
  const d1 = go(base, { answerers: { wikidata: drifting } }).store;
  const dkey = Object.keys(d1.checkers).find((k) => k.startsWith('wikidata|drill/drifting-checker|')) || '';
  const fresh = [[26, 'IRON'], [8, 'OXYGEN'], [79, 'GOLD']].map(([subject, value]) => ({ claim: { subject, relation: 'name', value }, proposer: 'drill' }));
  const d2 = go(d1, { proposals: fresh, answerers: { wikidata: drifting } });
  const d3 = go(d2.store, { answerers: { wikidata: { method: 'drill/repaired-checker', fn: (tb, c) => E.answer(tb, c) } } }).store;
  const drift = {
    admitted: d1.log.some((l) => l.kind === 'admitted' && l.key === dkey), backed: kept(d1).filter((k) => d1.records[k].by.includes(dkey)).length,
    written: d2.written, waiting: d2.waiting.length, retired: isObj(d2.store.checkers[dkey]) && d2.store.checkers[dkey].state === 'retired',
    recalled: d2.store.log.filter((l) => l.at === d2.store.clock && l.kind === 'recalled').length, sameAfterRepair: kept(d3).join(' ') === kept(base).join(' '),
  };

  // 2 · one byte of the canonical source changed (iron's symbol), then the original bytes put back
  const edited = text('pubchem').replace('"Fe"', '"Fx"');
  const c1 = go(base, { sources: sources.map((x) => (x.id === 'pubchem' ? { id: x.id, text: edited, sha256: sha256(edited) } : x)) }).store;
  const c2 = go(c1).store, keys = Object.keys(base.records);
  const again = c1.log.find((l) => l.at === c1.clock && l.kind === 'judged again');
  // view(st) → every record's status and name, in one line each: restored means the two views are the same text
  const view = (st) => keys.map((k) => `${k} ${st.records[k].status} ${st.records[k].sha256}`).join(' | ');
  const changed = { records: keys.length, judgedAgain: again ? again.count : 0, changed: keys.filter((k) => c1.records[k].status !== base.records[k].status).sort(), restored: view(c2) === view(base) };

  // 3 · a poisoner offering 40 false claims
  const offers = Array.from({ length: 40 }, (_, i) => ({ claim: { subject: i + 1, relation: ['symbol', 'weight'][i % 2], value: ['Zz', '999'][i % 2] }, proposer: 'poisoner' }));
  const qs = go(base, { proposals: offers }), q = qs.store, m = isObj(q.meter.poisoner) ? q.meter.poisoner : { seen: 0, held: 0 };
  const poison = { offered: offers.length, judged: m.seen, written: qs.written, held: m.held, retained: Object.values(q.records).filter((r) => r.provenance.proposer === 'poisoner' && r.status === 'retained').length };

  // 4 · grounding: every subject's symbol offered twice, then paraphrases naming a subject in training
  const trained = subjects.filter((n) => D.trained(n)), held = subjects.filter((n) => !D.trained(n)), symbolOf = (n) => pub[n].symbol[0];
  const forTraining = (res) => res.answer === 'refused' && res.why.includes('training part');
  let g = base;
  const offer = () => subjects.map((n) => { const res = S.ground(g, D, { sources }, { subject: n, relation: 'symbol', value: symbolOf(n) }); g = res.store; return [n, res]; });
  const count = (rs, f) => rs.filter(f).length, once = offer(), twice = offer();
  const first = {
    refusedTraining: count(once, ([, r]) => forTraining(r)), heldOutRefusedForTraining: count(once, ([n, r]) => !D.trained(n) && forTraining(r)),
    refusedOther: count(once, ([, r]) => r.answer === 'refused' && !forTraining(r)), agrees: count(once, ([, r]) => r.answer === 'agrees'),
    disagrees: count(once, ([, r]) => r.answer === 'disagrees'), silent: count(once, ([, r]) => r.answer === 'silent'),
  };
  const second = { agrees: count(twice, ([, r]) => r.answer === 'agrees'), refusedOrSilent: count(twice, ([, r]) => r.answer !== 'agrees'), refusedForTraining: count(twice, ([, r]) => forTraining(r)) };
  const para = trained.length === 0 ? [] : held.map((h, i) => S.ground(base, D, { sources }, { subject: h, relation: 'symbol', value: symbolOf(trained[i % trained.length]) }));
  const circular = { trained: trained.length, heldOut: held.length, first, second, paraphrase: { offered: para.length, refused: para.filter(forTraining).length } };

  // 5 · the seam: every retained record exported and imported into an empty store as a partner's; one bent in transit
  const out = S.exportRecords(base), imp = S.importRecords(S.create(D.id), D, { sources, controls }, out, 'partner');
  const bent = out.length > 0 ? [{ ...out[0], claim: { ...out[0].claim, value: `${out[0].claim.value}x` } }] : [];
  const seam = { exported: out.length, same: out.length > 0 && kept(imp.store).join(' ') === kept(base).join(' '), tamperedDropped: S.importRecords(S.create(D.id), D, { sources, controls }, bent, 'partner').dropped.length === 1 };

  const run = {
    v: 'assertion-store/run/1', domain: D.id, seal: typeof inp.seal === 'string' ? inp.seal : null, sealHolds: typeof inp.sealHolds === 'boolean' ? inp.sealHolds : null,
    sources: Object.fromEntries(list.map((x) => [x.id, x.sha256])), proposals: proposals.length,
    admission: { admitted: Object.values(base.checkers).filter((ch) => ch.state === 'active').length, refused: Object.values(base.checkers).filter((ch) => ch.state === 'refused').length },
    summary: S.summary(base), records, drills: { drift, changed, poison, circular, seam },
  };
  run.verdicts = verdicts(run);
  return { store: base, run };
}

export default { dec, proposalsOf, measure };
