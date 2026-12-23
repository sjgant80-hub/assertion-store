// assertion.test.mjs — run: node --test kernel/assertion.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import A, { STATUS, seal, intact, crossIn, split, groundable, ground, reverify, hibernate, meter } from './assertion.mjs';

const mk = (s, p, o, extra = {}) => seal({ claim: { s, p, o }, provenance: 'page:example', check_method: 'source-match', status: 'retained', confidence: 0.9, ...extra }).record;

test('the statuses', () => { assert.deepEqual(STATUS, ['provisional', 'retained', 'outstanding', 'spore']); assert.equal(A.STATUS, STATUS); });

test('seal: needs a full claim, a provenance and a check method; status and confidence are tidied', () => {
  const r = seal({ claim: { s: ' Sky ', p: 'is', o: 'blue' }, provenance: ' page:1 ', check_method: 'm', status: 'retained', confidence: 7 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.record.claim, { s: 'Sky', p: 'is', o: 'blue' });
  assert.equal(r.record.provenance, 'page:1');
  assert.equal(r.record.confidence, 1, 'confidence is clamped to 0..1');
  assert.match(r.record.sha256, /^[0-9a-f]{64}$/);
  assert.equal(seal({ claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'p', check_method: 'm', status: 'invented', confidence: -2 }).record.status, 'provisional');
  assert.equal(seal({ claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'p', check_method: 'm', confidence: 'x' }).record.confidence, 0);
  assert.equal(seal({ claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'p', check_method: 'm', confidence: -2 }).record.confidence, 0);
  assert.match(seal({ claim: { s: 'a', p: '', o: 'c' }, provenance: 'p', check_method: 'm' }).why, /subject, a predicate and an object/);
  assert.match(seal({ claim: { s: 'a', p: 'b', o: 'c' }, check_method: 'm' }).why, /provenance/);
  assert.match(seal({ claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'p' }).why, /method/);
  assert.equal(seal(null).ok, false); assert.equal(seal({ claim: 'x' }).ok, false);
});

test('identity is WHAT is claimed: status and confidence do not change it; case and spaces in the claim do not either', () => {
  const a = mk('Sky', 'is', 'blue'), b = mk('  sky ', 'IS', 'Blue', { status: 'outstanding', confidence: 0.1 });
  assert.equal(a.sha256, b.sha256);
  assert.notEqual(a.sha256, mk('sky', 'is', 'grey').sha256);
  assert.notEqual(a.sha256, mk('sky', 'is', 'blue', { provenance: 'page:other' }).sha256, 'provenance is identity');
  assert.notEqual(a.sha256, mk('sky', 'is', 'blue', { check_method: 'other' }).sha256, 'the check method is identity');
});

test('intact: an edit to what is claimed after sealing is caught; a status change is not an edit', () => {
  const r = mk('sky', 'is', 'blue');
  assert.equal(intact(r), true);
  assert.equal(intact({ ...r, claim: { ...r.claim, o: 'grey' } }), false);
  assert.equal(intact({ ...r, provenance: 'forged' }), false);
  assert.equal(intact({ ...r, status: 'spore', confidence: 0 }), true);
  for (const bad of [null, 7, {}, { claim: null, sha256: 'x' }, { ...r, sha256: 5 }]) assert.equal(intact(bad), false);
});

test('crossIn: a sender cannot promote itself; the store\'s status is kept; a tampered record never crosses', () => {
  const r = mk('sky', 'is', 'blue');   // claims 'retained'
  assert.equal(crossIn(r, 'cousins').record.status, 'provisional', 'cousins propose; only the store retains');
  assert.equal(crossIn(r, 'store').record.status, 'retained');
  assert.notEqual(crossIn(r, 'store').record, r, 'a copy, never the sender\'s own object');
  assert.match(crossIn({ ...r, claim: { ...r.claim, o: 'red' } }, 'store').why, /hash/);
  assert.match(crossIn(r, 'elsewhere').why, /cousins or the store/);
});

const many = (n) => Array.from({ length: n }, (_, i) => mk('thing' + i, 'is', 'value' + (i % 7)));

test('split: deterministic, complete, and the overlap is always zero', () => {
  const rs = many(200);
  const a = split(rs, 0.25, 1), b = split(rs, 0.25, 1), c = split(rs, 0.25, 2);
  assert.deepEqual(a.held.map((r) => r.sha256), b.held.map((r) => r.sha256), 'same seed, same split');
  assert.notDeepEqual(a.held.map((r) => r.sha256), c.held.map((r) => r.sha256), 'another seed, another split');
  assert.equal(a.held.length + a.train.length, 200);
  assert.ok(a.held.length > 25 && a.held.length < 75, 'roughly the asked fraction: ' + a.held.length);
  assert.equal(a.overlap, 0);
  assert.equal(split(rs, 0, 1).held.length, 0); assert.equal(split(rs, 1, 1).train.length, 0);
  assert.equal(split([...rs.slice(0, 3), { ...rs[3], claim: { s: 'x', p: 'y', o: 'z' } }], 0.5, 1).held.length + split([...rs.slice(0, 3), { ...rs[3], claim: { s: 'x', p: 'y', o: 'z' } }], 0.5, 1).train.length, 3, 'a tampered record is in neither slice');
  assert.deepEqual(split('x', 0.5, 1), { train: [], held: [], overlap: 0 });
});

test('THE CIRCULAR-GROUNDING GUARD: across 5 seeds, nothing the cousins trained on can ever ground', () => {
  const rs = many(200);
  for (const seed of [1, 2, 3, 4, 5]) {
    const { train, held, overlap } = split(rs, 0.3, seed);
    const trainShas = new Set(train.map((r) => r.sha256));
    assert.equal(overlap, 0);
    for (const r of train) assert.equal(groundable(r, trainShas).ok, false, 'a trained-on assertion must never ground');
    for (const r of held) assert.equal(groundable(r, trainShas).ok, true);
    for (const r of train) assert.equal(ground(r.claim, train, trainShas), 'unknown', 'grounding against the training slice finds nothing');
  }
});

test('groundable: only intact, retained, never trained on — and an unknown training list refuses', () => {
  const r = mk('sky', 'is', 'blue');
  assert.deepEqual(groundable(r, new Set()), { ok: true });
  assert.match(groundable(r, new Set([r.sha256])).why, /circular/);
  assert.match(groundable({ ...r, status: 'outstanding' }, new Set()).why, /only a retained/);
  assert.match(groundable({ ...r, status: 'provisional' }, new Set()).why, /provisional/);
  assert.match(groundable({ ...r, claim: { ...r.claim, o: 'x' } }, new Set()).why, /not intact/);
  assert.match(groundable(r, [r.sha256]).why, /cannot be ruled out/);
  assert.match(groundable(r, undefined).why, /cannot be ruled out/);
});

test('ground: supported, contradicted or unknown — only against groundable records', () => {
  const held = [mk('sky', 'is', 'blue'), mk('grass', 'is', 'green'), mk('sea', 'is', 'deep', { status: 'outstanding' })];
  const none = new Set();
  assert.equal(ground({ s: 'Sky', p: 'IS', o: 'Blue' }, held, none), 'supported');
  assert.equal(ground({ s: 'sky', p: 'is', o: 'grey' }, held, none), 'contradicted');
  assert.equal(ground({ s: 'sun', p: 'is', o: 'hot' }, held, none), 'unknown');
  assert.equal(ground({ s: 'sea', p: 'is', o: 'shallow' }, held, none), 'unknown', 'an outstanding assertion neither supports nor contradicts');
  assert.equal(ground({ s: 'sky', p: 'is', o: 'blue' }, held, new Set([held[0].sha256])), 'unknown', 'a trained-on record cannot support');
  assert.equal(ground({ s: 'sky', p: 'is', o: 'grey' }, [mk('sky', 'is', 'grey'), mk('sky', 'is', 'blue')], none), 'supported', 'a supporting record wins over a contradicting one, in any order');
  assert.equal(ground({ s: 'sky', p: 'is', o: 'grey' }, [mk('sky', 'is', 'blue'), mk('sky', 'is', 'grey')], none), 'supported');
  assert.equal(ground({ s: 'sky', p: 'is' }, held, none), 'unknown');
  assert.equal(ground(null, held, none), 'unknown');
  assert.equal(ground({ s: 'sky', p: 'is', o: 'blue' }, 'x', none), 'unknown');
  assert.equal(ground({ s: 'sky', p: 'was', o: 'blue' }, held, none), 'unknown', 'another predicate is another claim');
});

test('reverify: a changed source demotes to outstanding; the same or a missing source leaves it', () => {
  const r = { ...mk('sky', 'is', 'blue'), source_sha256: 'aaa' };
  assert.deepEqual([reverify(r, 'bbb').status, reverify(r, 'bbb').demoted], ['outstanding', 'its source changed under it']);
  assert.equal(reverify(r, 'aaa'), r);
  assert.equal(reverify(r, ''), r);
  assert.equal(reverify(mk('sky', 'is', 'blue'), 'bbb').status, 'retained', 'no source hash recorded, nothing to compare');
  assert.equal(reverify(null, 'x'), null);
});

test('hibernate: a spore is kept, never deleted, with its reason', () => {
  const r = mk('sky', 'is', 'blue');
  assert.deepEqual([hibernate(r, 'novel, unproven').status, hibernate(r, 'novel, unproven').spore], ['spore', 'novel, unproven']);
  assert.equal(hibernate(r).spore, 'kept, not deleted');
  assert.equal(hibernate(r).sha256, r.sha256, 'still the same claim');
  assert.equal(hibernate(null), null);
});

test('meter: every crossing must return a verified record, or the trade is not paying', () => {
  const ok = mk('sky', 'is', 'blue');
  const m = meter([{ returned: ok }, { returned: ok }, { returned: null }, { returned: { ...ok, claim: { ...ok.claim, o: 'x' } } }], 0.5);
  assert.deepEqual(m, { sent: 4, verified: 2, dropped: 2, ratio: 0.5, ok: true });
  assert.equal(meter([{ returned: ok }, { returned: null }, { returned: null }], 0.5).ok, false);
  assert.equal(meter([{ returned: ok }, { returned: null }]).ok, true, 'the default floor is 0.5');
  assert.equal(meter([{ returned: ok }, { returned: null }, { returned: null }]).ok, false);
  assert.deepEqual(meter([], 0.5), { sent: 0, verified: 0, dropped: 0, ratio: 0, ok: false }, 'no trade is not a paying trade');
  assert.equal(meter('x').sent, 0);
});

import { createHash } from 'node:crypto';
test('the edges the mutation gate found', () => {
  // an empty trade never pays, even with a zero floor
  assert.equal(meter([], 0).ok, false);
  // the split is strict: a record whose draw is EXACTLY the fraction goes to train, not held
  const r = mk('edge', 'is', 'case');
  const draw = parseInt(createHash('sha256').update(JSON.stringify({ k: r.sha256, seed: '9' })).digest('hex').slice(0, 8), 16) / 0x100000000;
  assert.equal(split([r], draw, 9).held.length, 0, 'at exactly the fraction: train');
  assert.equal(split([r], draw + 1e-12, 9).held.length, 1, 'just above it: held');
});
