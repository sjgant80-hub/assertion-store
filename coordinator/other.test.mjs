// The same thing in other words: word families, set phrases, and how much a line is worth when it only says a word that stands for the one asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import O, { LIKE, GROUPS, rootOf, rootsIn, ideasOf, inOtherWords } from './other.mjs';

const same = (...ws) => { const r = ws.map(rootOf); assert.ok(r.every((x) => x === r[0]), `${ws.join(', ')} → ${r.join(', ')}`); }, apart = (a, b) => assert.notEqual(rootOf(a), rootOf(b), `${a}, ${b}`);
const idea = (q) => ideasOf(q).map((i) => i.own), find = (texts, q) => inOtherWords(rootsIn(texts), ideasOf(q)), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

test('a word and its forms are one family', () => {
  same('pay', 'pays', 'paid'); same('cap', 'capped', 'caps'); same('buy', 'bought', 'BUYS'); same('person', 'people'); same('die', 'died', 'dying', 'dead', 'death', 'dies'); same('lose', 'lost', 'loss', 'losses'); same('supply', 'supplies', 'supplier'); same('injure', 'injury', 'injuries'); same('agree', 'agreed'); same('stop', 'stopped');
  apart('cap', 'cup'); apart('rent', 'read'); apart('week', 'weak'); assert.equal(rootOf('all'), 'all'); assert.equal(rootOf('pass'), rootOf('passes')); assert.equal(rootOf('egg'), 'egg'); assert.equal(rootOf('fizz'), 'fizz'); assert.equal(rootOf('toString'), rootOf('tostring')); assert.equal(typeof rootOf('constructor'), 'string');
  assert.equal(rootOf('sky'), 'sky'); assert.equal(rootOf(null), 'null'); assert.equal(rootOf(''), '');
});

test('a set phrase is one idea, the longest first, and each other word worth looking for is one, once', () => {
  assert.deepEqual(idea('Who looks over the accounts?'), [[rootOf('looks')], [rootOf('accounts')]].map((x) => (x[0] === rootOf('looks') ? ideasOf('looks over')[0].own : x)));
  const over = ideasOf('looks over'); assert.equal(over.length, 1); assert.ok(over[0].like.has(rootOf('review'))); assert.ok(over[0].like.has(rootOf('audited'))); assert.ok(!over[0].like.has(rootOf('rent')));
  const off = ideasOf('sign off sign off'); assert.equal(off.length, 2, 'a phrase said twice is met twice'); assert.equal(ideasOf('rent, rent and rents').length, 1); assert.ok(off[0].like.has(rootOf('approve')));
  const up = ideasOf('no more than five'); assert.ok(up[0].like.has(rootOf('maximum')));
  assert.deepEqual(ideasOf('zebra')[0], { own: ['zebra'], like: new Set() }); assert.ok(ideasOf('fee')[0].like.has(rootOf('price'))); assert.ok(ideasOf('fee')[0].like.has(rootOf('charge')));
  const both = ideasOf('charge')[0].like; assert.ok(both.has(rootOf('fee'))); for (const x of [null, undefined, 7, '', 'the of and', '?!']) assert.deepEqual(ideasOf(x), []);
});

test('a word in two groups stands for both, and only single words are looked for', () => {
  const pay = ideasOf('pay')[0].like; assert.ok(pay.has(rootOf('settle'))); assert.ok(pay.has(rootOf('salary'))); assert.ok(![...pay].some((r) => r.includes(' ')));
  assert.equal(GROUPS.length, 204); assert.equal(GROUPS.flat().length, 1188); assert.ok(GROUPS.every((g) => g.length > 1 && g.every((w) => w === w.trim() && w !== '')));
  assert.ok(ideasOf('notice')[0].like.size > 0); assert.equal(LIKE, 0.6);
});

test('texts are indexed by family: how often each says it, and how long each is', () => {
  const x = rootsIn(['Rent is paid. Pay the rent and rents.', 'The cat', null]); assert.equal(x.n, 3); assert.deepEqual(x.at.get(rootOf('rent')), [[0, 3]]); assert.deepEqual(x.at.get(rootOf('pay')), [[0, 2]]); assert.deepEqual(x.at.get('cat'), [[1, 1]]); assert.deepEqual(x.long, [5, 1, 0]); near(x.usual, 2);
  assert.deepEqual(rootsIn(null), { n: 0, at: new Map(), long: [], usual: 0 }); assert.deepEqual(rootsIn([]).long, []);
});

test('the word itself counts in full, one that stands for it counts less, and the best of them is what a line is worth', () => {
  const T = ['alpha price beta gamma', 'alpha fee beta gamma', 'delta beta gamma alpha'], got = find(T, 'fee'), rare = Math.log(1 + (3 - 2 + 0.5) / 2.5), part = (w, c, long, usual) => (w * c) / (c + 1.2 * (1 - 0.75 + (0.75 * long) / usual));
  assert.deepEqual(got.map((x) => x.i), [1, 0]); near(got[0].score, rare * part(1, 1, 4, 4)); near(got[1].score, rare * part(0.6, 1, 4, 4));
  const long = find(['fee lion', 'fee lion tiger bear wolf crow', 'zebra'], 'fee'); assert.deepEqual(long.map((x) => x.i), [0, 1]); near(long[0].score, Math.log(1 + 1.5 / 2.5) * part(1, 1, 2, 3)); near(long[1].score, Math.log(1 + 1.5 / 2.5) * part(1, 1, 6, 3));
  const twice = find(['fee fee fee price', 'zebra lion tiger bear'], 'fee'); near(twice[0].score, Math.log(1 + 1.5 / 1.5) * part(1, 3, 4, 4));
  const two = find(['fee zebra', 'fee lion', 'zebra lion'], 'fee zebra'); assert.deepEqual(two.map((x) => x.i), [0, 1, 2]); near(two[0].score, two[1].score + two[2].score);
});

test('lines that say the same as the question in other words are found, best first; of two alike, the earlier one', () => {
  const T = ['Visitors sign in at the front desk.', 'Access is reviewed by the IT Lead every quarter.', 'The kettle is descaled on Fridays.'];
  assert.equal(find(T, 'Who looks over the logins?')[0].i, 1); assert.deepEqual(find(['same fee', 'same fee', 'zebra'], 'fee').map((x) => x.i), [0, 1]); assert.deepEqual(find(T, 'zebra'), []); assert.deepEqual(find([], 'fee'), []);
  assert.deepEqual(Object.keys(O), ['LIKE', 'GROUPS', 'rootOf', 'rootsIn', 'ideasOf', 'inOtherWords']);
});
