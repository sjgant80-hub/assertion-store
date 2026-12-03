// run.test.mjs — the run that counts, rehearsed on a small made-up pair of sources (seven real elements, values copied
// by hand) whose every drill result is known in advance. The real run's numbers are not here: they are measured after
// the seal (data/run.json), and CI checks that file is this kernel's output on the real sources exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import R from '../kernel/run.mjs';
import E from '../kernel/elements.mjs';
import { sha256 } from '../kernel/sha256.mjs';

const CONTROLS = JSON.parse(readFileSync(new URL('../controls.json', import.meta.url), 'utf8')).controls;
const ROWS = [['1', 'H', 'Hydrogen', '1.0080'], ['6', 'C', 'Carbon', '12.011'], ['8', 'O', 'Oxygen', '15.999'], ['13', 'Al', 'Aluminum', '26.981538'], ['26', 'Fe', 'Iron', '55.84'], ['43', 'Tc', 'Technetium', '96.90636'], ['79', 'Au', 'Gold', '196.96657']];
const WD = [['1', 'H', 'hydrogen', '1.008', '1.0078', '1.0082'], ['6', 'C', 'carbon', '12.011', '12.009', '12.013'], ['8', 'O', 'oxygen', '15.999', '15.99903', '15.99977'], ['13', 'Al', 'aluminium', '26.9815384', '26.9815381', '26.9815387'], ['26', 'Fe', 'iron', '55.845', '55.843', '55.847'], ['43', 'Tc', 'technetium', '97.907', null, null], ['79', 'Au', 'gold', '196.96657', '196.966566', '196.966574']];
const PUB = JSON.stringify({ Table: { Columns: { Column: ['AtomicNumber', 'Symbol', 'Name', 'AtomicWeight'] }, Row: ROWS.map((Cell) => ({ Cell })) } }, null, 1);
const lit = (value) => ({ value });
const WIKI = JSON.stringify({ results: { bindings: WD.map(([n, s, name, amount, lo, hi]) => ({ n: lit(n), symbol: lit(s), name: lit(name), amount: lit(amount), ...(lo ? { lower: lit(lo), upper: lit(hi) } : {}), unit: lit(E.DALTON) })) } });
const manifest = (pub = PUB, wiki = WIKI) => ({ sources: [{ id: 'pubchem', file: 'p.json', sha256: sha256(pub) }, { id: 'wikidata', file: 'w.json', sha256: sha256(wiki) }] });
const input = (more = {}) => ({ manifest: manifest(), texts: { 'p.json': PUB, 'w.json': WIKI }, controls: CONTROLS, seal: 'abc', sealHolds: true, ...more });
const SUBJECTS = [1, 6, 8, 13, 26, 43, 79], TRAINED = SUBJECTS.filter(E.trained), HELD = SUBJECTS.filter((n) => !E.trained(n));

test('dec writes a scaled whole number as a decimal', () => {
  assert.deepEqual([R.dec(10078n, 4), R.dec(5n, 3), R.dec(12n, 0), R.dec(979065n, 4), R.dec(0n, 2)], ['1.0078', '0.005', '12', '97.9065', '0.00']);
});

test('the proposals are each row\'s symbol, name and weight, in order, as the table gives them', () => {
  const p = R.proposalsOf(PUB);
  assert.equal(p.length, 21);
  assert.deepEqual(p.slice(0, 3), [{ claim: { subject: 1, relation: 'symbol', value: 'H' }, proposer: 'pubchem rows' }, { claim: { subject: 1, relation: 'name', value: 'Hydrogen' }, proposer: 'pubchem rows' }, { claim: { subject: 1, relation: 'weight', value: '1.0080' }, proposer: 'pubchem rows' }]);
  for (const bad of ['', 'x', '{}', null]) assert.deepEqual(R.proposalsOf(bad), []);
});

test('on the rehearsal sources: what is kept, what waits, and every record named and cited', () => {
  const { store, run } = R.measure(input());
  assert.deepEqual([run.v, run.domain, run.seal, run.sealHolds, run.proposals], ['assertion-store/run/1', 'elements/1', 'abc', true, 21]);
  assert.deepEqual(run.sources, { pubchem: sha256(PUB), wikidata: sha256(WIKI) });
  assert.deepEqual(run.admission, { admitted: 2, refused: 0 });
  assert.deepEqual([run.summary.retained, run.summary.outstanding], [19, 2]);
  assert.equal(run.records.length, 21);
  assert.deepEqual(run.records.slice(0, 4).map((r) => [r.subject, r.relation]), [[1, 'symbol'], [1, 'name'], [1, 'weight'], [6, 'symbol']]);
  const al = run.records.find((r) => r.subject === 13 && r.relation === 'name'), tc = run.records.find((r) => r.subject === 43 && r.relation === 'weight');
  assert.deepEqual([al.status, al.verdict, al.value, al.other, al.supports, al.contradicts, al.silent], ['outstanding', 'PENDING', 'Aluminum', ['aluminium'], 1, 1, 0]);
  assert.deepEqual([tc.status, tc.other], ['outstanding', ['97.9065 to 97.9075']]);
  const fe = run.records.find((r) => r.subject === 26 && r.relation === 'symbol');
  assert.deepEqual([fe.status, fe.verdict, fe.bloom, fe.cites, fe.hashOk, fe.other], ['retained', 'PASS', store.records['26|symbol|Fe'].bloom, { canonical: sha256(PUB), independent: sha256(WIKI) }, true, ['Fe']]);
  assert.equal(fe.sha256, store.records['26|symbol|Fe'].sha256);
  assert.match(fe.why, /canonical source and an independent one/);
});

test('on the rehearsal sources: the five drills come out as built', () => {
  const { run } = R.measure(input()), d = run.drills;
  assert.deepEqual(d.drift, { admitted: true, backed: 19, written: 0, waiting: 3, retired: true, recalled: 19, sameAfterRepair: true });
  assert.deepEqual(d.changed, { records: 21, judgedAgain: 21, changed: ['26|symbol|Fe'], restored: true });
  assert.deepEqual(d.poison, { offered: 40, judged: 20, written: 20, held: 20, retained: 0 });
  assert.deepEqual(d.circular, {
    trained: TRAINED.length, heldOut: HELD.length,
    first: { refusedTraining: TRAINED.length, heldOutRefusedForTraining: 0, refusedOther: 0, agrees: HELD.length, disagrees: 0, silent: 0 },
    second: { agrees: 0, refusedOrSilent: 7, refusedForTraining: TRAINED.length },
    paraphrase: { offered: HELD.length, refused: HELD.length },
  });
  assert.ok(TRAINED.length > 0 && HELD.length > 0, 'the rehearsal has subjects on both sides of the split');
  assert.deepEqual(d.seam, { exported: 19, same: true, tamperedDropped: true });
  const v = Object.fromEntries(run.verdicts.map((x) => [x.id, x.pass]));
  assert.deepEqual(v, { A1: true, A2: true, A3: true, A4: true, A5: true, A6: true, A7: false, A8: true, P1: false, P2: false, P3: false }, 'seven elements cannot meet bars set for 118');
});

test('a source that is missing, or controls that test nothing, are said in the run', () => {
  const half = R.measure(input({ texts: { 'p.json': PUB } })).run;
  assert.deepEqual([half.admission, half.drills.drift.admitted, half.summary.retained], [{ admitted: 1, refused: 0 }, false, 0]);
  const noFalse = CONTROLS.filter((k) => !(k.claim.relation === 'weight' && k.known === false));
  assert.deepEqual(R.measure(input({ controls: noFalse })).run.admission, { admitted: 0, refused: 2 });
  const bent = R.measure(input({ manifest: manifest(PUB.replace('"Fe"', '"Fx"')) })).run;
  assert.equal(bent.admission.admitted, 1, 'bytes that do not match their hash are not read');
  assert.deepEqual([R.measure(input({ seal: 7, sealHolds: 'yes' })).run.seal, R.measure(input({ seal: 7, sealHolds: 'yes' })).run.sealHolds], [null, null]);
  assert.equal(R.measure(input({ sealHolds: false })).run.sealHolds, false);
});

test('garbage never throws, and an empty run claims nothing but the meter', () => {
  for (const g of [null, undefined, 7, 'x', [], {}, { manifest: {} }, { manifest: { sources: [null, 7] } }, { manifest: manifest(), texts: 7 }, { manifest: manifest(), texts: {}, controls: 'x' }]) {
    const { run } = R.measure(g);
    assert.equal(run.proposals, 0, JSON.stringify(g));
    assert.deepEqual([run.drills.seam.exported, run.drills.seam.same, run.drills.seam.tamperedDropped, run.drills.drift.retired, run.drills.drift.admitted], [0, false, false, false, false]);
    assert.deepEqual(run.verdicts.filter((x) => x.pass !== false).map((x) => x.id), ['A6'], 'only the meter, which needs no source, still holds the poisoner back');
  }
});
