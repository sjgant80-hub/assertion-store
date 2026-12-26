// dream.test.mjs — the night over the one store. The thing that must never happen: a night's finding acting on the
// record by itself. Everything it finds is quarantined and inert until a person rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dreamOver, contradictions, duplicates, rule, credibilityOf } from './dream.mjs';

const rec = (s, p, o, prov = 'Doc', sha = 'a'.repeat(64)) => ({ claim: { s, p, o }, provenance: prov, check_method: 'read it back', status: 'retained', confidence: 1, sha256: sha });
const PAY = rec('clause 14.2', 'says', 'The tenant shall pay the water charges', 'Tenancy agreement', 'a'.repeat(64));
const NOPAY = rec('clause 14.2', 'says', 'The tenant shall not pay the water charges', 'Side letter', 'b'.repeat(64));
const DEP = rec('clause 16', 'says', 'The deposit is one thousand two hundred pounds', 'Tenancy agreement', 'c'.repeat(64));
const DEP2 = rec('clause 16', 'says', 'The deposit is one thousand two hundred pounds', 'Schedule 2', 'd'.repeat(64));

test('NOTHING THE NIGHT FINDS IS COMMITTED: it is quarantined and inert', () => {
  const r = dreamOver([PAY, NOPAY, DEP, DEP2], { known: [], minCredibility: 1 });
  assert.equal(r.committed.length, 0);
  assert.equal(r.waiting, r.dreamed.length);
  assert.equal(r.review.ok, true);
  assert.deepEqual(r.review.commit, []);
  assert.equal(r.review.pending.length, r.dreamed.length);
  for (const d of r.dreamed) assert.equal(d.credibility, 0, 'a night\'s finding is never credible of itself');
});

test('it finds a flat contradiction and says so in the same words', () => {
  const [c] = contradictions([PAY, NOPAY]);
  assert.match(c.why, /one says it and the other says the opposite, in the same words/);
});

test('two different answers to one question are a contradiction, worded as one', () => {
  const [c] = contradictions([DEP, rec('clause 16', 'says', 'The deposit is two thousand four hundred pounds', 'Side letter', 'e'.repeat(64))]);
  assert.match(c.why, /both answer the same question of the same subject, differently/);
});

test('the same answer twice from one source is no contradiction', () => {
  assert.deepEqual(contradictions([DEP, DEP2]), []);
});

test('it finds the same thing on the record twice and names both sources', () => {
  const [d] = duplicates([DEP, DEP2]);
  assert.match(d.why, /the same thing is on the record twice/);
  assert.match(d.why, /Tenancy agreement/);
  assert.match(d.why, /Schedule 2/);
});

test('records of different subjects are left alone', () => {
  assert.deepEqual(contradictions([PAY, DEP]), []);
  assert.deepEqual(duplicates([PAY, DEP]), []);
});

test('a finding carries both records\' hashes, so it can be checked', () => {
  const r = dreamOver([PAY, NOPAY], { known: [], minCredibility: 1 });
  assert.deepEqual(r.dreamed[0].sources, ['a'.repeat(64), 'b'.repeat(64)]);
  assert.deepEqual(r.dreamed[0].from, ['Tenancy agreement', 'Side letter']);
});

test('a person\'s ruling is the only thing that moves a finding', () => {
  const r = dreamOver([PAY, NOPAY], { known: [], minCredibility: 1 });
  const ok = rule(r.dreamed[0], 'keep', 'Simon');
  assert.equal(typeof ok, 'object');
  assert.equal(rule(null, 'keep', 'Simon').ok, false, 'a ruling on nothing is refused');
  assert.equal(rule(r.dreamed[0], '', 'Simon').ok, false, 'a ruling with no decision is refused');
});

test('an empty store dreams nothing, and garbage never throws', () => {
  for (const bad of [null, undefined, 0, '', {}, [null, undefined, 0, 'x'], [{ claim: null }]]) {
    const r = dreamOver(bad, { known: [], minCredibility: 1 });
    assert.equal(r.committed.length, 0);
    assert.equal(Array.isArray(r.dreamed), true);
  }
  assert.deepEqual(contradictions(null), []);
  assert.deepEqual(duplicates(undefined), []);
  const nasty = [{ get claim() { throw new Error('x'); }, sha256: 'z' }];
  assert.equal(Array.isArray(contradictions(nasty)), true);
});

test('case and spacing do not hide a contradiction or a duplicate', () => {
  const loud = rec('CLAUSE  14.2', 'SAYS', 'THE TENANT SHALL NOT PAY THE WATER CHARGES', 'Side letter', 'b'.repeat(64));
  assert.equal(contradictions([PAY, loud]).length, 1);
  const spaced = rec('clause 16', 'says', 'The  deposit   is one thousand two hundred pounds', 'Schedule 2', 'd'.repeat(64));
  assert.equal(duplicates([DEP, spaced]).length, 1);
});

test('three records of one subject give every pair, not just the first', () => {
  const third = rec('clause 14.2', 'says', 'The landlord shall pay the water charges', 'Schedule 2', 'f'.repeat(64));
  assert.equal(contradictions([PAY, NOPAY, third]).length, 3);
});

// ── the boundaries the mutation gate named ──

test('a negation with DIFFERENT words is a plain disagreement, not an opposite', () => {
  const diff = rec('clause 14.2', 'says', 'The landlord shall not insure the building', 'Side letter', 'g'.repeat(64));
  const [c] = contradictions([PAY, diff]);
  assert.match(c.why, /both answer the same question of the same subject, differently/);
  assert.doesNotMatch(c.why, /the opposite/);
  // and the same words with no negation on either side is also a plain disagreement
  const other = rec('clause 14.2', 'says', 'The tenant shall pay the gas charges', 'Side letter', 'h'.repeat(64));
  assert.match(contradictions([PAY, other])[0].why, /differently/);
});

test('every pair is a real pair: nothing is compared against nothing', () => {
  assert.equal(contradictions([PAY, NOPAY]).length, 1);
  assert.equal(contradictions([PAY]).length, 0);
  assert.equal(duplicates([DEP]).length, 0);
});

test('a record with no subject is still reported, under a mark rather than an empty name', () => {
  const blank = (o, sha) => ({ claim: { s: '', p: 'says', o }, provenance: 'Doc', check_method: 'x', status: 'retained', confidence: 1, sha256: sha });
  const r = dreamOver([blank('it is so', 'i'.repeat(64)), blank('it is not so', 'j'.repeat(64))], { known: [], minCredibility: 1 });
  assert.equal(r.dreamed.length, 1);
  assert.equal(r.dreamed[0].s, '-');
});

test('a record with no hash or no source carries neither, rather than the word null', () => {
  const noprov = { claim: { s: 'x', p: 'says', o: 'a thing' }, provenance: null, check_method: 'x', status: 'retained', confidence: 1, sha256: null };
  const noprov2 = { claim: { s: 'x', p: 'says', o: 'not a thing' }, provenance: null, check_method: 'x', status: 'retained', confidence: 1, sha256: null };
  const r = dreamOver([noprov, noprov2], { known: [], minCredibility: 1 });
  assert.deepEqual(r.dreamed[0].sources, []);
  assert.deepEqual(r.dreamed[0].from, []);
});

test('a bad minCredibility is not taken as given: the night still commits nothing', () => {
  for (const bad of [undefined, null, 'high', NaN, -1, 2, {}]) {
    const r = dreamOver([PAY, NOPAY], { known: [], minCredibility: bad });
    assert.equal(r.committed.length, 0, String(bad));
    assert.equal(r.waiting, r.dreamed.length);
    // a bad figure becomes the strictest one, so the review still RUNS and still commits nothing;
    // taking the bad figure as given would make the review refuse outright and say nothing useful
    assert.equal(r.review.ok, true, 'minCredibility ' + String(bad) + ': ' + r.review.why);
    assert.deepEqual(r.review.commit, []);
  }
  // and a good figure is used as given
  assert.equal(dreamOver([PAY, NOPAY], { known: [], minCredibility: 0.5 }).review.ok, true);
});

test('a known fact that is not three words is dropped, never passed on half-formed', () => {
  const r = dreamOver([PAY, NOPAY], { known: [{ s: 'a', p: 'b', o: 'c' }, { s: 'a', p: 'b' }, { s: '', p: 'b', o: 'c' }, null, 'x', { s: 'a', p: '', o: 'c' }], minCredibility: 1 });
  assert.equal(r.review.ok, true, r.review.why);
  assert.equal(r.committed.length, 0);
});

test('0 and 1 are real figures for minCredibility, and are used as given', () => {
  // the ends of the range belong INSIDE it: 0 means "anything the review would otherwise pass", 1 the strictest
  const at0 = dreamOver([PAY, NOPAY], { known: [], minCredibility: 0 });
  assert.equal(at0.review.ok, true, at0.review.why);
  const at1 = dreamOver([PAY, NOPAY], { known: [], minCredibility: 1 });
  assert.equal(at1.review.ok, true, at1.review.why);
  // a night's finding carries credibility 0, so at the strictest nothing is committed and at 0 it still is not,
  // because the review holds anything it cannot ground whatever the figure says
  assert.deepEqual(at0.review.commit, []);
  assert.deepEqual(at1.review.commit, []);
  // just outside the range is not a figure at all and becomes the strictest
  for (const out of [-0.0001, 1.0001]) {
    const r = dreamOver([PAY, NOPAY], { known: [], minCredibility: out });
    assert.equal(r.review.ok, true, String(out) + ': ' + r.review.why);
  }
});

test('credibilityOf: 0 and 1 are figures, everything outside and unreal becomes the strictest', () => {
  assert.equal(credibilityOf(0), 0, 'the bottom of the range is a figure');
  assert.equal(credibilityOf(1), 1);
  assert.equal(credibilityOf(0.5), 0.5);
  assert.equal(credibilityOf(0.0001), 0.0001);
  assert.equal(credibilityOf(0.9999), 0.9999);
  assert.equal(credibilityOf(-0.0001), 1, 'just below the range is not a figure');
  assert.equal(credibilityOf(1.0001), 1, 'just above the range is not a figure');
  assert.ok(Object.is(credibilityOf(-0), -0) || credibilityOf(-0) === 0, 'negative nothing is still nothing');
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'high', '0.5', {}, [], true]) {
    assert.equal(credibilityOf(bad), 1, String(bad));
  }
});
