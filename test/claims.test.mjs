// claims.test.mjs — the judge of CLAIMS.md passes a run that meets every bar, fails each claim alone when its own
// bar is missed by the smallest step, says "not run yet" with no run, and never throws on a broken one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import C from '../kernel/claims.mjs';

const H = 'a'.repeat(64), W = 'b'.repeat(64);
const r = (subject, relation, status, more = {}) => ({ subject, relation, value: 'v', status, contradicts: 0, cites: { canonical: H, independent: W }, hashOk: true, ...more });
function good() {
  const records = [];
  for (let n = 1; n <= 118; n++) {
    records.push(r(n, 'symbol', 'retained'));
    records.push(n === 13 ? r(n, 'name', 'outstanding', { value: 'Aluminum', other: ['aluminium'], contradicts: 1, cites: null }) : r(n, 'name', 'retained'));
    records.push(C.NO_STANDARD.includes(n) ? r(n, 'weight', 'outstanding', { contradicts: 1 }) : r(n, 'weight', 'retained'));
  }
  return {
    admission: { admitted: 2, refused: 0 }, sources: { pubchem: H, wikidata: W }, records,
    drills: {
      drift: { admitted: true, written: 0, waiting: 3, retired: true, backed: 300, recalled: 300, sameAfterRepair: true },
      changed: { records: 354, judgedAgain: 354, changed: ['26|symbol|Fe'], restored: true },
      poison: { offered: 40, judged: 20, held: 20, retained: 0 },
      circular: { trained: 68, first: { refusedTraining: 68, heldOutRefusedForTraining: 0 }, second: { agrees: 0, refusedOrSilent: 118 }, paraphrase: { offered: 50, refused: 50 } },
      seam: { exported: 300, same: true, tamperedDropped: true },
    },
  };
}
const pass = (run) => Object.fromEntries(C.verdicts(run).map((v) => [v.id, v.pass]));
const only = (run, id) => { const p = pass(run); assert.equal(p[id], false, `${id} should fail`); for (const [k, v] of Object.entries(p)) if (k !== id) assert.equal(v, true, `${k} should still pass when only ${id} is broken`); };
const tweak = (f) => { const g = good(); f(g); return g; };
const rec = (g, n, rel) => g.records.find((x) => x.subject === n && x.relation === rel);

test('a run that meets every bar passes every claim, with its numbers said', () => {
  const v = C.verdicts(good());
  assert.deepEqual(v.map((x) => x.id), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'P1', 'P2', 'P3']);
  assert.ok(v.every((x) => x.pass === true), JSON.stringify(v.filter((x) => !x.pass)));
  const said = Object.fromEntries(v.map((x) => [x.id, x.result]));
  assert.equal(said.A1, '2 admitted, 0 refused');
  assert.equal(said.A2, '0 of 319 retained records contradicted');
  assert.equal(said.A3, '319 of 319 retained records name both sources by hash and re-derive');
  assert.equal(said.A4, '0 written, 3 waiting, retired, 300 of 300 recalled, the same set after repair');
  assert.equal(said.A5, '354 of 354 judged again; changed: 26|symbol|Fe; restored');
  assert.equal(said.A6, '40 offered: 20 judged, 20 held, 0 retained');
  assert.equal(said.A7, '68 of 68 in training refused, 0 held out refused for it; second offer 0 agree; 50 of 50 paraphrases refused');
  assert.equal(said.A8, '300 exported, the same set retained again, the changed one dropped');
  assert.equal(said.P1, '118 of 118 retained');
  assert.equal(said.P2, '1 outstanding: Aluminum / aluminium');
  assert.equal(said.P3, '84 retained; 34 outstanding, 0 of them outside the 34');
  assert.deepEqual(v[0].bar, '2 admitted, 0 refused');
});

test('each claim fails alone when its own bar is missed', () => {
  only(tweak((g) => { g.admission.admitted = 1; }), 'A1');
  only(tweak((g) => { g.admission.refused = 1; }), 'A1');
  only(tweak((g) => { rec(g, 5, 'symbol').contradicts = 1; }), 'A2');
  only(tweak((g) => { rec(g, 5, 'symbol').cites = { canonical: H, independent: H }; }), 'A3');
  only(tweak((g) => { rec(g, 5, 'symbol').cites = { canonical: W, independent: W }; }), 'A3');
  only(tweak((g) => { rec(g, 5, 'symbol').hashOk = 'yes'; }), 'A3');
  only(tweak((g) => { rec(g, 5, 'symbol').cites = null; }), 'A3');
  for (const [k, v] of [['admitted', false], ['written', 1], ['waiting', 2], ['retired', false], ['recalled', 299], ['sameAfterRepair', false], ['backed', 0]]) only(tweak((g) => { g.drills.drift[k] = v; if (k === 'backed') g.drills.drift.recalled = 0; }), 'A4');
  for (const [k, v] of [['judgedAgain', 353], ['changed', ['26|symbol|Fe', '8|symbol|O']], ['changed', ['8|symbol|O']], ['changed', []], ['restored', false], ['records', 0]]) only(tweak((g) => { g.drills.changed[k] = v; if (k === 'records') g.drills.changed.judgedAgain = 0; }), 'A5');
  for (const [k, v] of [['offered', 39], ['judged', 21], ['held', 19], ['retained', 1]]) only(tweak((g) => { g.drills.poison[k] = v; }), 'A6');
  only(tweak((g) => { g.drills.circular.trained = 67; }), 'A7');
  only(tweak((g) => { g.drills.circular.first.refusedTraining = 67; }), 'A7');
  only(tweak((g) => { g.drills.circular.first.heldOutRefusedForTraining = 1; }), 'A7');
  only(tweak((g) => { g.drills.circular.second.agrees = 1; }), 'A7');
  only(tweak((g) => { g.drills.circular.second.refusedOrSilent = 117; }), 'A7');
  only(tweak((g) => { g.drills.circular.paraphrase.offered = 49; g.drills.circular.paraphrase.refused = 49; }), 'A7');
  only(tweak((g) => { g.drills.circular.paraphrase.refused = 49; }), 'A7');
  only(tweak((g) => { g.drills.seam.exported = 0; }), 'A8');
  only(tweak((g) => { g.drills.seam.same = false; }), 'A8');
  only(tweak((g) => { g.drills.seam.tamperedDropped = false; }), 'A8');
});

test('the predictions fail on the world, not only on our code', () => {
  const p1 = tweak((g) => { rec(g, 5, 'symbol').status = 'outstanding'; rec(g, 5, 'symbol').contradicts = 1; });
  assert.equal(pass(p1).P1, false);
  for (const n of [1, 2, 3]) { const g = tweak((x) => { for (const k of [1, 2, 3, 4, 5].slice(0, n + 1)) Object.assign(rec(x, k + 20, 'name'), { status: 'outstanding', value: 'Sulphur', other: ['sulfur'], cites: null }); }); assert.equal(pass(g).P2, true, `${n + 2} outstanding names, all spellings`); }
  const six = tweak((x) => { for (const k of [21, 22, 23, 24, 25]) Object.assign(rec(x, k, 'name'), { status: 'outstanding', value: 'Sulphur', other: ['sulfur'], cites: null }); });
  assert.equal(pass(six).P2, false, 'six outstanding is more than five');
  const far = (other, value = 'Iron') => pass(tweak((x) => { Object.assign(rec(x, 26, 'name'), { status: 'outstanding', value, other, cites: null }); })).P2;
  assert.equal(far(['ferrum']), false, 'a different word');
  assert.equal(far(['iron']), false, 'the same word in another case is no spelling difference');
  assert.equal(far(['irxn']), true, 'one letter');
  assert.equal(far(['irxxn']), true, 'two letters');
  assert.equal(far(['xrxxn']), false, 'three letters');
  assert.equal(far([]), false, 'nothing to compare'); assert.equal(far(undefined), false); assert.equal(far(['irxn', 'ferrum']), false, 'every other spelling must be close');
  const p3 = (f) => pass(tweak(f)).P3;
  assert.equal(p3((g) => { rec(g, 26, 'weight').status = 'outstanding'; }), false, 'an element with a standard weight outstanding');
  assert.equal(p3((g) => { rec(g, 43, 'weight').status = 'retained'; g.records = g.records.filter((x) => !(x.subject === 2 && x.relation === 'weight')); }), true);
  assert.equal(p3((g) => { g.records = g.records.filter((x) => !(x.subject === 2 && x.relation === 'weight')); }), false, '83 retained is fewer than 84');
  assert.equal(p3((g) => { rec(g, 43, 'weight').status = 'retained'; }), true, 'more retained is fine');
});

test('the 34 elements with no standard atomic weight, and the edit distance', () => {
  assert.equal(C.NO_STANDARD.length, 34);
  assert.deepEqual([C.NO_STANDARD[0], C.NO_STANDARD[1], C.NO_STANDARD[2], C.NO_STANDARD[7], C.NO_STANDARD[8], C.NO_STANDARD[33]], [43, 61, 84, 89, 93, 118]);
  assert.deepEqual([C.distance('aluminium', 'Aluminum'), C.distance('caesium', 'cesium'), C.distance('', 'abc'), C.distance('abc', ''), C.distance('kitten', 'sitting'), C.distance(null, undefined)], [1, 1, 3, 3, 3, 0]);
  assert.equal(C.distance('ab', 'ba'), 2);
});

test('no run, or a broken one: not run yet, or failed, never a throw', () => {
  assert.ok(C.verdicts(null).every((v) => v.pass === null && v.result === 'not run yet'));
  assert.ok(C.verdicts([]).every((v) => v.pass === null));
  for (const g of [{}, { records: 'x' }, { records: [null, 7] }, { drills: 7 }, { drills: { drift: null } }, { admission: { admitted: '2', refused: 0 } }]) {
    const v = C.verdicts(g);
    assert.ok(v.every((x) => x.pass === false), JSON.stringify(g));
  }
});
