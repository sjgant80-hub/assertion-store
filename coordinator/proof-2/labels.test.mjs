import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corrected } from './labels.mjs';

const l = (file, line) => ({ file, line, must: 'x' });
const Q = { answerable: [{ q: 'one?', ...l('a.txt', 'A') }, { q: 'two?', ...l('a.txt', 'B'), also: [l('b.txt', 'B'), l('b.txt', 'C')] }], unanswerable: [{ q: 'three?', kind: 'absent' }] };
const alsoOf = (r, q) => (r.answerable.find((x) => x.q === q).also || []).map((x) => `${x.file} ${x.line}`);

test('with no correction for the pack the labels are the authors’ own', () => {
  assert.deepEqual(corrected(Q, [], 'p'), Q);
  assert.deepEqual(corrected(Q, [{ pack: 'other', q: 'nobody asked this', strike: l('b.txt', 'B') }], 'p'), Q);
});
test('a line is struck, and only that one', () => {
  const r = corrected(Q, [{ pack: 'p', q: 'two?', strike: l('b.txt', 'B') }], 'p');
  assert.deepEqual(alsoOf(r, 'two?'), ['b.txt C']);
  assert.deepEqual(alsoOf(corrected(Q, [{ pack: 'p', q: 'two?', strike: l('b.txt', 'B') }, { pack: 'p', q: 'two?', strike: l('b.txt', 'C') }], 'p'), 'two?'), []);
  assert.deepEqual([r.answerable[0], r.unanswerable, r.answerable.map((x) => x.q)], [Q.answerable[0], Q.unanswerable, ['one?', 'two?']]);
  assert.deepEqual(alsoOf(Q, 'two?'), ['b.txt B', 'b.txt C'], 'what it was given is left as it was');
});
test('a line is added to a question that had one, and to a question that had more', () => {
  const r = corrected(Q, [{ pack: 'p', q: 'one?', add: l('c.txt', 'A') }, { pack: 'p', q: 'two?', add: l('a.txt', 'C') }], 'p');
  assert.deepEqual([alsoOf(r, 'one?'), alsoOf(r, 'two?')], [['c.txt A'], ['b.txt B', 'b.txt C', 'a.txt C']]);
  const { also, ...mine } = r.answerable[0]; assert.deepEqual(mine, Q.answerable[0], 'the author’s own line stays the first');
});
test('a correction that does not fit the labels stops the run', () => {
  const no = (c, why) => assert.throws(() => corrected(Q, [{ pack: 'p', ...c }], 'p'), why);
  no({ q: 'three?', add: l('a.txt', 'A') }, /three\?: there is no such question/);
  no({ q: 'one?' }, /it strikes one line or adds one/);
  no({ q: 'two?', strike: l('b.txt', 'B'), add: l('b.txt', 'D') }, /it strikes one line or adds one/);
  no({ q: 'one?', strike: l('a.txt', 'A') }, /there is no such line to strike/);
  no({ q: 'two?', strike: l('a.txt', 'C') }, /there is no such line to strike/);
  no({ q: 'one?', add: l('a.txt', 'A') }, /the line is there already/);
  no({ q: 'two?', add: l('b.txt', 'C') }, /the line is there already/);
});
