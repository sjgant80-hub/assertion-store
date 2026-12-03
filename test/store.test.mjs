// store.test.mjs — the organ does what the seed says, on the real sources and the real controls, with small sets of
// proposals (the populated store's counts are the measured run's job, not the tests'). Each rule of the seed is
// driven here: G2 a byte off is refused · G5 counted, not averaged · G6 a checker that flips a control is refused or
// retired · G7 nothing written in that step · G8 everything it supported goes back · G9 new bytes, judged again ·
// G10 the retired version never returns, a repaired one comes in new · G11 split by subject · G12 spent by use ·
// G13 six fields, our checks only, every sender metered. And garbage never throws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import S from '../kernel/store.mjs';
import E from '../kernel/elements.mjs';
import { sha256 } from '../kernel/sha256.mjs';

const D = E.domain;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PUB = read('sources/pubchem-periodic-table.json'), WIKI = read('sources/wikidata-elements.json');
const CONTROLS = JSON.parse(read('controls.json')).controls;
const src = (pub = PUB, wiki = WIKI) => [{ id: 'pubchem', text: pub, sha256: sha256(pub) }, { id: 'wikidata', text: wiki, sha256: sha256(wiki) }];
const c = (subject, relation, value) => ({ subject, relation, value });
const p = (claim, proposer = 'tests') => ({ claim, proposer });
const run = (store, proposals = [], more = {}) => S.step(store, D, { sources: src(), controls: CONTROLS, proposals, ...more });
const rec = (st, claim) => st.records[`${claim.subject}|${claim.relation}|${claim.value}`];
const kinds = (st) => st.log.map((l) => l.kind);
const FE = c(26, 'symbol', 'Fe'), AL = c(13, 'name', 'Aluminum'), CW = c(6, 'weight', '14.007');
const TRAINED = Array.from({ length: 118 }, (_, i) => i + 1).filter(E.trained), HELD = Array.from({ length: 118 }, (_, i) => i + 1).filter((n) => !E.trained(n));
// a checker that answers like the real one, except where told; method names it, so a changed one is a new checker
const like = (method, change) => ({ method, fn: (t, cl, clock) => change(t, cl, clock) ?? E.answer(t, cl) });

test('canon, the record hash, and the seven rings', () => {
  assert.equal(S.canon({ b: 1, a: [2, { d: 3, c: null }] }), '{"a":[2,{"c":null,"d":3}],"b":1}');
  assert.equal(S.canon(undefined), 'null'); assert.equal(S.canon(10n), 'null'); assert.equal(S.canon('x'), '"x"');
  const r = { claim: FE, provenance: { proposer: 'a', sources: [] }, check_method: { domain: 'd' }, status: 'retained', confidence: { supports: 2 } };
  assert.equal(S.recordHash(r), sha256(S.canon({ claim: r.claim, provenance: r.provenance, check_method: r.check_method })));
  assert.equal(S.recordHash({ ...r, status: 'outstanding', confidence: {} }), S.recordHash(r), 'status and confidence are not the name');
  assert.notEqual(S.recordHash({ ...r, claim: c(26, 'symbol', 'Fx') }), S.recordHash(r));
  const loop = { claim: {} }; loop.claim.self = loop;
  assert.equal(S.recordHash(loop), '', 'what cannot be hashed has no name');
  assert.equal(S.recordHash(null), '');
  assert.equal(S.bloom([true, true, true, true, true, true, true]), 510510);
  assert.equal(S.bloom([true, true, true, true, true, false, false]), 2310);
  assert.equal(S.bloom([false, false, false, false, false, false, false]), 1);
  assert.equal(S.bloom([false, true, 'yes', true]), 21, 'only true lights a ring');
  assert.deepEqual(S.ringsOf(2310), [true, true, true, true, true, false, false]);
  assert.deepEqual(S.ringsOf(510510), [true, true, true, true, true, true, true]);
  assert.deepEqual(S.ringsOf(1), [false, false, false, false, false, false, false]);
  for (const bad of [0, 4, 1021020, -2, 1.5, '2310', null]) assert.deepEqual(S.ringsOf(bad), [false, false, false, false, false, false, false], String(bad));
});

test('a new store, and what counts as one', () => {
  const s = S.create('elements/1');
  assert.deepEqual(s, { v: 'assertion-store/1', domain: 'elements/1', clock: 0, checkers: {}, retired: [], records: {}, meter: {}, log: [] });
  assert.equal(S.isStore(s), true);
  for (const bad of [null, 7, [], { ...s, clock: 1.5 }, { ...s, checkers: null }, { ...s, retired: {} }, { ...s, records: [] }, { ...s, meter: 'x' }, { ...s, log: {} }]) assert.equal(S.isStore(bad), false);
});

test('first step: both checkers admitted by the controls; a claim kept, a conflict and a contradiction outstanding', () => {
  const out = run(S.create(D.id), [p(FE), p(AL), p(CW), p(c(26, 'name', 'Iron'))]);
  const st = out.store;
  assert.deepEqual([out.written, out.halted, out.waiting, out.held], [4, false, [], []]);
  assert.deepEqual(kinds(st), ['admitted', 'admitted']);
  assert.deepEqual(Object.values(st.checkers).map((ch) => ch.state), ['active', 'active']);
  const fe = rec(st, FE);
  assert.deepEqual([fe.status, fe.verdict, fe.confidence, fe.bloom], ['retained', 'PASS', { supports: 2, contradicts: 0, silent: 0 }, 510510]);
  assert.deepEqual(fe.provenance.sources.map((x) => [x.id, x.role, x.locator, x.sha256]), [['pubchem', 'canonical', 'AtomicNumber=26', sha256(PUB)], ['wikidata', 'independent', 'P1086=26', sha256(WIKI)]]);
  assert.deepEqual(fe.check_method, { domain: 'elements/1', relation: 'symbol', rule: D.method.symbol });
  assert.equal(fe.sha256, S.recordHash(fe)); assert.equal(fe.provenance.proposer, 'tests'); assert.equal(fe.by.length, 2);
  const al = rec(st, AL);
  assert.deepEqual([al.status, al.verdict, al.confidence, al.bloom], ['outstanding', 'PENDING', { supports: 1, contradicts: 1, silent: 0 }, 2 * 3 * 11 * (E.trained(13) ? 1 : 13) * 17]);
  assert.match(al.why, /disagree/);
  const cw = rec(st, CW);
  assert.deepEqual([cw.status, cw.verdict, cw.confidence.contradicts], ['outstanding', 'BLOCK', 2]);
  assert.match(cw.why, /nothing supports/);
});

test('one source only, the canonical silent, and a claim that names a subject in training', () => {
  const quiet = like('quiet-on-26', (t, cl) => (cl.subject === 26 ? 'silent' : null));
  const st = run(S.create(D.id), [p(FE), p(c(26, 'weight', 'heavy'))], { answerers: { wikidata: quiet } }).store;
  assert.deepEqual([rec(st, FE).verdict, rec(st, FE).why, rec(st, FE).confidence], ['PENDING', 'only one source says this', { supports: 1, contradicts: 0, silent: 1 }]);
  const heavy = rec(st, c(26, 'weight', 'heavy'));
  assert.deepEqual([heavy.verdict, heavy.why], ['PENDING', 'the canonical source does not say this']);
  const t = TRAINED[0], sym = E.parsePubchem(PUB).rows[t].symbol[0];
  const named = run(S.create(D.id), [p(c(t, 'symbol', sym)), p(c(HELD[0], 'symbol', sym))]).store;
  assert.deepEqual([rec(named, c(t, 'symbol', sym)).status, rec(named, c(t, 'symbol', sym)).bloom], ['retained', 2310 * 17], 'retained, but in training: ring six dark');
  assert.equal(rec(named, c(HELD[0], 'symbol', sym)).rings[5], false, 'its value names a subject in training');
});

test('G2: bytes that do not match their hash, or a missing source, light no first ring and keep nothing', () => {
  const bad = [{ id: 'pubchem', text: PUB, sha256: sha256(PUB) }, { id: 'wikidata', text: WIKI + ' ', sha256: sha256(WIKI) }];
  const out = S.step(S.create(D.id), D, { sources: bad, controls: CONTROLS, proposals: [p(FE)] });
  assert.deepEqual(out.store.log.find((l) => l.kind === 'source'), { at: 1, kind: 'source', id: 'wikidata', why: 'its bytes do not match the hash given for them' });
  assert.deepEqual([rec(out.store, FE).verdict, rec(out.store, FE).rings[0]], ['PENDING', false]);
  assert.match(rec(out.store, FE).why, /missing, or its bytes do not match/);
  const gone = S.step(S.create(D.id), D, { sources: [{ id: 'pubchem', text: PUB, sha256: sha256(PUB) }], controls: CONTROLS, proposals: [p(FE)] });
  assert.deepEqual(gone.store.log.find((l) => l.kind === 'source'), { at: 1, kind: 'source', id: 'wikidata', why: 'missing' });
  const nohash = S.step(S.create(D.id), D, { sources: [{ id: 'pubchem', text: PUB }, { id: 'wikidata', text: WIKI, sha256: sha256(WIKI) }], controls: CONTROLS, proposals: [p(FE)] });
  assert.deepEqual(nohash.store.log.find((l) => l.kind === 'source'), { at: 1, kind: 'source', id: 'pubchem', why: 'its bytes do not match the hash given for them' }, 'a source with no hash is not held by its hash');
});

test('G6 at the door: a checker that flips a control, or that no control can test, is refused, and stays out', () => {
  const yes = like('says-yes', () => 'supports');
  const one = run(S.create(D.id), [p(FE)], { answerers: { wikidata: yes } });
  assert.deepEqual(kinds(one.store), ['admitted', 'refused']);
  assert.equal(one.store.retired.length, 1); assert.match(one.store.retired[0], /^wikidata\|says-yes\|/);
  assert.deepEqual(one.store.log[1].flips.length, 10, 'it supports all ten false controls');
  assert.equal(rec(one.store, FE).why, 'only one source says this');
  const again = run(one.store, [], { answerers: { wikidata: yes } }).store;
  assert.equal(again.checkers[one.store.retired[0]].state, 'refused', 'refused once, refused for good');
  const noFalse = CONTROLS.filter((k) => !(k.claim.relation === 'weight' && k.known === false));
  const blind = S.step(S.create(D.id), D, { sources: src(), controls: noFalse, proposals: [p(FE)] }).store;
  assert.deepEqual(blind.log.map((l) => [l.kind, l.untested]), [['refused', ['weight']], ['refused', ['weight']]]);
  assert.equal(rec(blind, FE).why, 'the canonical source does not say this');
  const junk = [...CONTROLS, null, { claim: FE, known: 'yes' }, { claim: c(0, 'symbol', 'X'), known: true }];
  assert.deepEqual(kinds(S.step(S.create(D.id), D, { sources: src(), controls: junk, proposals: [] }).store), ['admitted', 'admitted'], 'controls that are not controls are not counted');
});

test('G7, G8, G10: a checker that drifts is retired, nothing is written, all it backed goes back; only a repair returns', () => {
  const drifts = like('wd-live', (t, cl, clock) => (clock >= 2 ? 'supports' : null));
  const s1 = run(S.create(D.id), [p(FE), p(c(8, 'symbol', 'O')), p(AL), p(c(13, 'name', 'aluminium'))], { answerers: { wikidata: drifts } }).store;
  assert.deepEqual([rec(s1, c(13, 'name', 'aluminium')).status, rec(s1, c(13, 'name', 'aluminium')).by.length], ['outstanding', 1], 'backed by the drifting checker alone, and not kept');
  assert.deepEqual([rec(s1, FE).status, rec(s1, c(8, 'symbol', 'O')).status], ['retained', 'retained']);
  const two = run(s1, [p(c(79, 'symbol', 'Au'))], { answerers: { wikidata: drifts } });
  assert.deepEqual([two.written, two.halted, two.waiting.length], [0, true, 1], 'G7: nothing written in the step a control flipped');
  assert.equal(rec(two.store, c(79, 'symbol', 'Au')), undefined);
  assert.deepEqual(kinds(two.store).slice(2), ['retired', 'recalled', 'recalled', 'halted']);
  for (const cl of [FE, c(8, 'symbol', 'O')]) assert.deepEqual([rec(two.store, cl).status, rec(two.store, cl).rings[4], rec(two.store, cl).bloom % 11], ['outstanding', false, 0 + rec(two.store, cl).bloom % 11]);
  assert.match(rec(two.store, FE).why, /flipped a control and was retired/);
  assert.equal(rec(two.store, AL).status, 'outstanding', 'what was not kept stays as it was');
  assert.match(rec(two.store, c(13, 'name', 'aluminium')).why, /disagree/, 'an outstanding record it backed is not recalled: there is nothing to take back');
  const three = run(two.store, [p(c(79, 'symbol', 'Au'))], { answerers: { wikidata: drifts } });
  assert.equal(three.halted, false, 'G10: the retired version is not let back in, so its controls are not run again');
  assert.deepEqual([rec(three.store, FE).why, rec(three.store, c(79, 'symbol', 'Au')).why], ['only one source says this', 'only one source says this']);
  const four = run(three.store, [], { answerers: { wikidata: like('wd-repaired', () => null) } }).store;
  assert.ok(kinds(four).includes('admitted'));
  for (const cl of [FE, c(8, 'symbol', 'O'), c(79, 'symbol', 'Au')]) assert.equal(rec(four, cl).status, 'retained', 'a repaired checker brings back what waited');
  assert.equal(four.log.filter((l) => l.kind === 'changed' && l.to === 'retained').length, 3);
});

test('G9: new bytes in a source supersede its checker and every record is judged again on them; the old bytes return', () => {
  const s1 = run(S.create(D.id), [p(FE), p(c(8, 'symbol', 'O'))]).store;
  const edited = PUB.replace('"Fe"', '"Fx"');
  assert.notEqual(edited, PUB);
  const s2 = S.step(s1, D, { sources: src(edited), controls: CONTROLS, proposals: [] }).store;
  assert.deepEqual(kinds(s2).slice(2), ['superseded', 'admitted', 'changed', 'judged again']);
  assert.deepEqual([rec(s2, FE).verdict, rec(s2, FE).provenance.sources[0].sha256], ['PENDING', sha256(edited)]);
  assert.deepEqual([rec(s2, c(8, 'symbol', 'O')).status, rec(s2, c(8, 'symbol', 'O')).provenance.sources[0].sha256], ['retained', sha256(edited)]);
  assert.equal(s2.log.find((l) => l.kind === 'judged again').count, 2);
  const s3 = run(s2).store;
  assert.equal(rec(s3, FE).status, 'retained');
  assert.equal(Object.values(s3.checkers).filter((ch) => ch.state === 'active').length, 2);
  assert.equal(S.step(s3, D, { sources: src(), controls: CONTROLS, proposals: [] }).store.log.filter((l) => l.at === 4).length, 0, 'nothing changed, nothing judged again');
});

test('G13 meter: after twenty offers, a sender keeping less than a quarter is held; a quarter exactly is not', () => {
  const wrong = (i) => p(c(i + 1, 'symbol', 'Zz'), 'X'), right = (n) => p(c(n, 'symbol', E.parsePubchem(PUB).rows[n].symbol[0]), 'X');
  const out = run(S.create(D.id), Array.from({ length: 25 }, (_, i) => wrong(i)));
  assert.deepEqual([out.written, out.held.length, out.store.meter.X], [20, 5, { seen: 20, kept: 0, held: 5 }]);
  assert.deepEqual(out.store.log.at(-1), { at: 1, kind: 'held', count: 5 });
  const quarter = [...[1, 6, 8, 79, 26].map(right), ...Array.from({ length: 15 }, (_, i) => wrong(i + 30)), wrong(60)];
  assert.deepEqual(run(S.create(D.id), quarter).store.meter.X, { seen: 21, kept: 5, held: 0 });
  const under = [...[1, 6, 8, 79].map(right), ...Array.from({ length: 16 }, (_, i) => wrong(i + 30)), wrong(60)];
  assert.deepEqual(run(S.create(D.id), under).store.meter.X, { seen: 20, kept: 4, held: 1 });
});

test('proposals: unreadable ones count against their sender, repeats add nothing, a nameless sender is "unnamed"', () => {
  const out = run(S.create(D.id), [p(null, 'Y'), p(c(0, 'symbol', 'X'), 'Y'), p(FE, 'Y'), p(FE, 'Y'), { claim: FE }, 'junk']);
  assert.equal(out.written, 1);
  assert.deepEqual(out.store.meter.Y, { seen: 4, kept: 2, held: 0 });
  assert.deepEqual(out.store.meter.unnamed, { seen: 2, kept: 1, held: 0 });
  assert.equal(out.store.log.filter((l) => l.kind === 'unreadable').length, 3);
});

test('judge stands alone, and refuses what is not a claim', () => {
  assert.equal(S.judge(D, { tables: {}, intact: {}, active: {}, clean: true, clock: 0 }, null), null);
  const r = S.judge(D, { tables: {}, intact: { pubchem: true, wikidata: true }, active: {}, clean: false, clock: 0 }, FE, false);
  assert.deepEqual([r.verdict, r.status, r.rings[4]], ['PENDING', 'provisional', false]);
  assert.match(r.why, /control failed/);
});

test('G13 seam: export carries six fields and only what is retained; import is judged by our checks alone', () => {
  const st = run(S.create(D.id), [p(FE), p(AL), p(c(8, 'symbol', 'O'))]).store;
  const out = S.exportRecords(st);
  assert.equal(out.length, 2);
  for (const r of out) { assert.deepEqual(Object.keys(r), S.FIELDS); assert.equal(r.sha256, S.recordHash(r)); assert.equal(r.status, 'retained'); }
  assert.deepEqual(S.exportRecords(null), []); assert.deepEqual(S.exportRecords({ records: 7 }), []);
  const liar = { ...out[0], claim: c(26, 'symbol', 'Xx') }; liar.sha256 = S.recordHash(liar);
  const extra = { ...out[0], secret: 'inside' }, short = { ...out[0] }; delete short.confidence;
  const tampered = { ...out[1], claim: c(8, 'symbol', 'Os') };
  const badHash = { ...out[1], sha256: 'abc' };
  const imp = S.importRecords(S.create(D.id), D, { sources: src(), controls: CONTROLS }, [out[0], liar, extra, short, tampered, badHash, null, 'x'], 'partner');
  assert.deepEqual(imp.dropped, [out[0].sha256, out[0].sha256, tampered.sha256, 'abc', null, null]);
  assert.equal(imp.written, 2);
  assert.deepEqual([rec(imp.store, FE).status, rec(imp.store, c(26, 'symbol', 'Xx')).verdict], ['retained', 'BLOCK'], 'their "retained" is their word; ours is our checks');
  assert.equal(rec(imp.store, FE).provenance.proposer, 'partner');
  assert.deepEqual(S.importRecords(S.create(D.id), D, null, 'nope', 'p').dropped, []);
});

test('G11, G12: grounding refuses anything naming a subject in training, uses each record once, says agree or disagree', () => {
  const held = HELD.find((n) => n !== 26), sym = E.parsePubchem(PUB).rows[held].symbol[0], t = TRAINED[0], tsym = E.parsePubchem(PUB).rows[t].symbol[0];
  const st = run(S.create(D.id), [p(FE), p(c(held, 'symbol', sym)), p(c(t, 'symbol', tsym))]).store;
  const inp = { sources: src() };
  const a = S.ground(st, D, inp, FE);
  assert.deepEqual([a.answer, a.why, a.record], ['agrees', 'a retained record says the same', rec(st, FE).sha256]);
  assert.deepEqual([rec(a.store, FE).spent, rec(a.store, FE).rings[6], rec(a.store, FE).bloom], [true, false, 30030]);
  assert.equal(rec(st, FE).spent, false, 'the store handed in is not changed');
  const again = S.ground(a.store, D, inp, FE);
  assert.deepEqual([again.answer], ['refused']); assert.match(again.why, /used once already/);
  const d = S.ground(st, D, inp, c(held, 'symbol', 'Qq'));
  assert.deepEqual([d.answer, d.why], ['disagrees', 'a retained record says otherwise']);
  assert.equal(rec(d.store, c(held, 'symbol', sym)).spent, true, 'a disagreement uses the record too');
  const tr = S.ground(st, D, inp, c(t, 'symbol', tsym));
  assert.equal(tr.answer, 'refused'); assert.match(tr.why, new RegExp(`training part \\(${t}\\)`));
  const para = S.ground(st, D, inp, c(held, 'symbol', tsym));
  assert.equal(para.answer, 'refused', 'the value names a subject in training: the same fact said another way');
  assert.match(para.why, new RegExp(`\\(${t}\\)`));
  assert.deepEqual([S.ground(st, D, inp, c(26, 'name', 'Iron')).answer], ['silent']);
  assert.deepEqual([S.ground(st, D, inp, null).answer, S.ground(null, D, inp, FE).answer], ['refused', 'refused']);
  assert.equal(S.ground(st, D, { sources: [null, { id: 'nope', text: 'x' }, { id: 'pubchem', text: 7 }] }, c(held, 'symbol', tsym)).answer, 'disagrees', 'with no usable source, only the subject itself is named');
  const both = run(S.create(D.id), [p(c(26, 'weight', '55.845')), p(c(26, 'weight', '55.84'))]).store;
  const w1 = S.ground(both, D, inp, c(26, 'weight', '55.845'));
  const w2 = S.ground(w1.store, D, inp, c(26, 'weight', '55.845'));
  assert.deepEqual([w1.answer, w2.answer], ['agrees', 'agrees'], 'two agreeing records, each used once');
  assert.equal(S.ground(w2.store, D, inp, c(26, 'weight', '55.845')).answer, 'refused');
  const w3 = S.ground(both, D, inp, c(26, 'weight', '60'));
  assert.equal(S.ground(S.ground(w3.store, D, inp, c(26, 'weight', '60')).store, D, inp, c(26, 'weight', '60')).answer, 'refused', 'disagreeing records run out too');
});

test('summary counts what a page shows', () => {
  const st = run(S.create(D.id), [p(FE), p(AL), p(CW)]).store;
  assert.deepEqual(S.summary(st), { records: 3, retained: 1, outstanding: 2, verdicts: { PASS: 1, PENDING: 1, BLOCK: 1 }, grounds: 1, relations: { 'symbol retained': 1, 'name outstanding': 1, 'weight outstanding': 1 }, checkers: { active: 2 } });
  assert.deepEqual(S.summary(null), { records: 0, retained: 0, outstanding: 0, verdicts: {}, grounds: 0, relations: {}, checkers: {} });
});

test('garbage never throws', () => {
  const junk = [null, undefined, 7, 'x', [], {}, { clock: 1 }, 10n, () => 1];
  for (const g of junk) {
    assert.equal(S.step(g, D, { sources: src(), controls: CONTROLS, proposals: [p(FE)] }).why, 'not a store');
    assert.doesNotThrow(() => S.step(S.create(D.id), D, g));
    assert.doesNotThrow(() => S.importRecords(S.create(D.id), D, g, g, g));
    assert.doesNotThrow(() => S.ground(S.create(D.id), D, g, g));
  }
  assert.deepEqual(S.step(null, D, { proposals: [1, 2] }).waiting, [1, 2]);
  const empty = S.step(S.create(D.id), D, null);
  assert.deepEqual([empty.written, empty.halted, empty.store.clock], [0, false, 1]);
});
