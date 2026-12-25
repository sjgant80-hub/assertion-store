import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PULL, linksOf, familiesOf, learnt } from './stands.mjs';
import { rootOf } from './other.mjs';
import { LINKS } from './links.mjs';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a}, not ${b}`), root = (w) => rootOf(w), T = (...l) => linksOf(l.join('\n'));

test('the links are read a line word at a time, each question word with its share in hundredths', () => {
  const L = T('termin end30 stop4', ' wage pay100 end7 ', '', 'alone', 'odd end x9y 12 pay');
  assert.deepEqual([...L.keys()].sort(), ['end', 'pay', 'stop']); assert.deepEqual([...L.get('end').keys()], ['termin', 'wage']);
  assert.equal(PULL, 0.25); near(L.get('end').get('termin'), 0.3 ** 0.25); near(L.get('stop').get('termin'), 0.04 ** 0.25); assert.equal(L.get('pay').get('wage'), 1); near(L.get('end').get('wage'), 0.07 ** 0.25);
  assert.equal(T('a b250').get('b').get('a'), 1, 'never more than whole'); for (const x of [null, undefined, '', 7, {}]) assert.equal(linksOf(x).size, 0);
});

test('a family that few lines hold counts for more than one that most of them do', () => {
  const F = familiesOf(['The rent is paid monthly.', 'The rent is due.', 'The deposit is held.']);
  assert.deepEqual(F.lines.map((l) => l.has(root('rent'))), [true, true, false]); assert.ok(F.lines[0].has(root('monthly')));
  near(F.rare(root('rent')), Math.log(1 + 1.5 / 2.5)); near(F.rare(root('deposit')), Math.log(1 + 2.5 / 1.5)); near(F.rare('penguin'), Math.log(1 + 3.5 / 0.5));
  for (const x of [null, undefined, 'x', 7]) assert.deepEqual(familiesOf(x).lines, []);
});

test('a line is as near as what it holds of the words asked for: the same word in full, a learnt one in part, and only the best of those', () => {
  const F = familiesOf(['The lease terminates in May.', 'The lease will end in June.', 'The garden is watered.', 'Terminated and forfeited.']), end = root('end'), links = linksOf(`${root('terminate')} ${end}30\n${root('forfeit')} ${end}9`);
  const s = learnt(F, 'When does it end?', links); assert.equal(s[1], 1); near(s[0], 0.3 ** 0.25); assert.equal(s[2], 0); near(s[3], 0.3 ** 0.25);
  const two = learnt(F, 'When does the lease end?', links), w = (r) => F.rare(root(r)); near(two[0], (w('lease') + w('end') * 0.3 ** 0.25) / (w('lease') + w('end'))); assert.equal(two[1], 1); near(two[3], (w('end') * 0.3 ** 0.25) / (w('lease') + w('end')));
  assert.deepEqual(learnt(F, 'When does it end?', new Map()), [0, 1, 0, 0]); assert.deepEqual(learnt(F, '', links), [0, 0, 0, 0]); assert.deepEqual(learnt(F, 'penguins?', links), [0, 0, 0, 0]); assert.deepEqual(learnt(familiesOf([]), 'end', links), []);
});

test('the links that ship: words people use for the ones files use, and nothing that is not a word', () => {
  const lines = LINKS.split('\n').slice(1, -1); assert.ok(lines.length > 2000); assert.ok(lines.every((l) => /^ [^\d\s]+(?: [^\d\s]+\d+)+$/.test(l)), 'one line word, then its question words, set in by a space: “export” and “import” are words of files too'); assert.ok(LINKS.length < 400000);
  const F = familiesOf(['Either party may terminate this agreement by three months\' notice.', 'The brochure is printed in two colours.', 'The yard is swept on Fridays.']); assert.equal(learnt(F, 'How can we end it?')[0], 1);
});
