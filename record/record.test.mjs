// record.test.mjs — the rules of the record: only words that read back go in, only those come out, and books never mix.
import test from 'node:test';
import assert from 'node:assert/strict';
import R from './record.mjs';
import { seal } from '../vendor/seam/assertion.mjs';

const PAGE = 'Backup policy\nBackups are restored   and tested every quarter.\nThe test of 3 March restored 214 files.';
const line = (over = {}) => ({ product: 'Sovereign Compliance', about: 'Harbourline, ISO 27001 A.8.13 Information backup', says: 'is evidenced by the line', quote: 'Backups are restored and tested every quarter.', source: PAGE, where: 'policies/backup.txt, page 1', ...over });
const good = (over) => { const p = R.prove(line(over)); assert.equal(p.ok, true, p.why); return p.entry; };
const second = () => good({ product: 'Sovereign Law', about: 'Harbourline v Marsh, backup.txt', says: 'was called responsive on the line', quote: 'The test of 3 March restored 214 files.' });
const bookWith = (...es) => R.add(R.newBook('Harbourline Ltd'), es).book;
const toxic = () => Object.defineProperty({}, 'product', { enumerable: true, get() { throw new Error('toxic'); } });
const JUNK = [null, undefined, 0, 1n, '', 'x', [], {}, [null], { entries: 'x' }, { v: R.BOOK }, { v: R.BOOK, entries: [null, 7, {}] }, Symbol('s'), () => 1];

test('prove: a line goes in when its words are on the page', () => {
  const e = good();
  assert.equal(e.status, 'retained');
  assert.deepEqual(e.claim, { s: 'Harbourline, ISO 27001 A.8.13 Information backup', p: 'is evidenced by the line', o: 'Backups are restored and tested every quarter.' });
  assert.deepEqual(R.placeOf(e), { where: 'policies/backup.txt, page 1', product: 'Sovereign Compliance' });
  assert.equal(R.readBack(e, PAGE).ok, true);
});

test('prove: anything short of that is refused, with the reason', () => {
  const why = (over) => { const p = R.prove(line(over)); assert.equal(p.ok, false); return p.why; };
  assert.match(why({ quote: 'Backups are tested every month.' }), /not in the source word for word/);
  assert.match(why({ quote: 'ackups are restored' }), /word for word/);
  assert.match(why({ source: '' }), /source/);
  assert.match(why({ quote: ' ' }), /quoted words/);
  assert.match(why({ where: '' }), /page/);
  assert.match(why({ product: '' }), /product/);
  assert.match(why({ product: 'a|b' }), /product/);
  assert.match(why({ about: '' }), /subject/);
  assert.match(why({ says: '' }), /predicate/);
  for (const j of [...JUNK, toxic()]) assert.equal(R.prove(j).ok, false);
});

test('readBack: the book checks for itself', () => {
  const e = good();
  assert.match(R.readBack(e, PAGE.replace('quarter', 'year')).why, /word for word/);
  assert.match(R.readBack(e, PAGE + '\nadded').why, /changed since/);
  assert.match(R.readBack({ ...e, claim: { ...e.claim, o: 'Backup policy' } }, PAGE).why, /own hash/);
  const asserted = seal({ claim: e.claim, provenance: e.provenance, check_method: 'I say so' }).record;
  assert.match(R.readBack(asserted, PAGE).why, /not sealed against a page/);
  const h = (c) => c.repeat(64), forged = seal({ claim: e.claim, provenance: e.provenance, check_method: `cite-or-refuse: quote sha256:${h('0')} in source sha256:${h('1')}` }).record;
  assert.match(R.readBack(forged, PAGE).why, /not the words that were sealed/);
  for (const j of JUNK) assert.equal(R.readBack(j, PAGE).ok, false);
});

test('books: one for each owner, and a line is kept once', () => {
  assert.equal(R.ownerKey('  Harbourline   LTD '), 'harbourline ltd');
  assert.equal(R.ownerKey('x'.repeat(500)).length, R.LIMIT.owner);
  assert.equal(R.newBook(' Harbourline  Ltd ').owner, 'Harbourline Ltd');
  const a = R.add(R.newBook('A'), [good(), good(), second(), { ...good(), status: 'proved' }, null]);
  assert.deepEqual([a.added, a.already, a.left, a.book.entries.length], [2, 1, 2, 2]);
  assert.equal(R.add(R.newBook('B'), []).book.entries.length, 0);
  const extra = R.add(R.newBook('A'), [{ ...good(), note: 'slipped in' }]);
  assert.deepEqual([extra.added, extra.left], [0, 1]);
  for (const j of JUNK) { assert.equal(R.add(j, [good()]).added, 1); assert.equal(R.add(R.newBook('A'), j).added, 0); }
});

test('books: a proposal is settled by a proved copy, and a proved line is never undone by a proposal', () => {
  const e = good(), p = { ...e, status: 'provisional' };
  assert.equal(R.add(bookWith(p), [e]).book.entries[0].status, 'retained');
  assert.equal(R.add(bookWith(e), [p]).book.entries[0].status, 'retained');
});

test('books: a full book turns lines away and says so', () => {
  const e = good(), many = [];
  for (let i = 0; i < R.LIMIT.entries; i++) many.push(seal({ ...e, claim: { ...e.claim, s: 'line ' + i }, status: 'retained' }).record);
  const full = R.add(R.newBook('A'), many);
  assert.deepEqual([full.added, full.left], [R.LIMIT.entries, 0]);
  assert.equal(R.importBook(R.exportBook(full.book)).ok, true, 'a full book can be taken away and brought back');
  const more = R.add(full.book, [e, many[0]]);
  assert.deepEqual([more.added, more.already, more.left, more.book.entries.length], [0, 1, 1, R.LIMIT.entries]);
});

test('ask: every word, or nothing', () => {
  const b = bookWith(good(), second());
  assert.equal(R.ask(b, 'What does the backup policy say about tested backups?').found.length, 0, 'no line holds "policy say"');
  assert.deepEqual(R.ask(b, 'tested QUARTER').found.map((e) => e.claim.o), ['Backups are restored and tested every quarter.']);
  assert.equal(R.ask(b, 'harbourline').found.length, 2);
  assert.equal(R.ask(b, '214 files').found.length, 1);
  assert.equal(R.ask(b, 'A.8.13').found.length, 1);
  assert.equal(R.ask(b, 'quart').found.length, 0, 'part of a word is not the word');
  assert.equal(R.ask(b, 'encryption').found.length, 0);
  assert.deepEqual(R.wordsOf('What is the A.8.13 of our 7 backups, backups?'), ['a.8.13', '7', 'backups']);
  for (const q of ['', 'the and of', ...JUNK]) assert.deepEqual(R.ask(b, q === 'x' ? '' : q).found, []);
  for (const j of JUNK) assert.deepEqual(R.ask(j, 'backup').found, []);
});

test('ask: a word as long as the longest quote is found; a longer one, however long, is on no line', () => {
  const long = 'x'.repeat(R.LIMIT.word), made = R.prove({ product: 'P', about: 'A thing', says: 'says', quote: long, source: `here is ${long} and more`, where: 'a.txt, page 1' });
  assert.equal(made.ok, true);
  const b = R.add(R.newBook('A'), [made.entry]).book;
  assert.equal(R.ask(b, `the thing ${long}`).found.length, 1);
  for (const q of [`${long}x`, `thing ${long}x`, 'x'.repeat(1000000)]) assert.deepEqual([R.ask(b, q).found, R.ask(b, q).waiting], [[], []]);
});

test('ask: a line that is waiting is never given as an answer', () => {
  const b = bookWith({ ...good(), status: 'outstanding' }, second());
  const r = R.ask(b, 'harbourline');
  assert.deepEqual([r.found.map((e) => e.status), r.waiting.map((e) => e.status)], [['retained'], ['outstanding']]);
});

test('recheck: a changed page takes its line out of the answers, a page not in hand is left alone', () => {
  const b = bookWith(good(), second(), good({ where: 'other.txt, page 2' }));
  const r = R.recheck(b, [{ where: ' policies/backup.txt,  page 1', text: PAGE }, null, 7]);
  assert.deepEqual([r.same, r.changed, r.absent], [2, 0, 1]);
  const c = R.recheck(b, [{ where: 'policies/backup.txt, page 1', text: PAGE.replace('every quarter', 'when we can') }]);
  assert.deepEqual([c.same, c.changed, c.absent], [0, 2, 1]);
  assert.deepEqual(c.book.entries.map((e) => e.status), ['outstanding', 'outstanding', 'retained']);
  assert.equal(R.ask(c.book, 'tested quarter').found.length, 1);
  for (const j of JUNK) { assert.equal(R.recheck(b, j).same, 0); assert.equal(R.recheck(j, []).same, 0); }
});

test('whose record: the name follows the files in hand, and a typed name lasts only as long as they do', () => {
  const none = { from: '', name: '', typedFor: null }, one = [{ owner: 'Old Mill Ltd' }], two = [...one, { owner: 'Brook & Co' }];
  assert.deepEqual(R.settle(none, [], []), none);
  assert.equal(R.settle(none, [], one).name, 'Old Mill Ltd', 'the only record there is, is opened');
  assert.equal(R.settle(none, [], two).name, '');
  assert.equal(R.settle({ ...none, name: 'Brook & Co' }, [], two).name, 'Brook & Co');
  assert.deepEqual(R.settle(none, ['Acme', 'Bolt'], one), { from: 'Acme', name: 'Acme', typedFor: null });
  assert.deepEqual(R.settle({ from: 'Bolt', name: 'Bolt', typedFor: null }, ['Acme', 'Bolt'], one), { from: 'Bolt', name: 'Bolt', typedFor: null });
  // typed for Acme's files: kept while they are in hand, dropped when Bolt's are
  const typed = R.named('Acme Group', 'Acme', ['Acme']);
  assert.deepEqual(typed, { from: 'Acme', name: 'Acme Group', typedFor: 'Acme' });
  assert.deepEqual(R.settle(typed, ['Acme'], two), typed);
  assert.deepEqual(R.settle(typed, ['Bolt', 'Acme'], two), typed);
  assert.deepEqual(R.settle(typed, ['Bolt'], two), { from: 'Bolt', name: 'Bolt', typedFor: null });
  assert.deepEqual(R.settle(typed, [], two), { from: '', name: 'Acme Group', typedFor: null });
  // typed with no files in hand, then files arrive
  const early = R.named('Old Mill Ltd', '', []);
  assert.deepEqual(early, { from: '', name: 'Old Mill Ltd', typedFor: '' });
  assert.deepEqual(R.settle(early, [], two), early);
  assert.deepEqual(R.settle(early, ['Bolt'], two), { from: 'Bolt', name: 'Bolt', typedFor: null });
  // files in hand that say no name open nobody's record: not the only one there is, not the last one open
  for (const box of [none, { from: 'Acme', name: 'Acme', typedFor: null }, typed]) assert.deepEqual(R.settle(box, [], one, true), none);
  assert.deepEqual(R.settle({ from: 'Acme', name: 'Acme', typedFor: null }, [], two, true), none);
  assert.deepEqual(R.settle(early, [], one, true), early, 'until a person names them');
  assert.equal(R.settle(none, ['Acme'], one, true).name, 'Acme');
  // a name in hand, however it is typed, brings its own lines
  assert.deepEqual(R.named(' bolt ', 'Acme', ['Acme', 'Bolt']), { from: 'Bolt', name: ' bolt ', typedFor: 'Bolt' });
});

test('recheck: the text of a page no saved line names is never read', () => {
  const e = R.prove({ product: 'P', about: 'A', says: 'says', quote: 'one line', source: 'one line', where: 'a.txt, page 1' }).entry, asked = [];
  const page = (where, text) => ({ where, get text() { asked.push(where); return text; } });
  const r = R.recheck(R.add(R.newBook('A'), [e]).book, [page('a.txt, page 1', 'one line'), page('a.txt, page 2', 'another'), page('b.txt, page 1', 'third')]);
  assert.deepEqual([r.same, r.changed, r.absent, asked], [1, 0, 0, ['a.txt, page 1']]);
});

test('forget and tally', () => {
  const e = good(), b = bookWith(e, second(), { ...good({ where: 'o.txt, page 1' }), status: 'provisional' });
  assert.deepEqual(R.tally(b), { total: 3, retained: 2, waiting: 1, asked: 0, products: { 'Sovereign Compliance': 2, 'Sovereign Law': 1 } });
  assert.equal(R.forget(b, e.sha256).entries.length, 2);
  assert.equal(R.forget(b, 'nothing').entries.length, 3);
  assert.deepEqual(R.tally(bookWith(good({ product: 'toString' }))).products, { toString: 1 });
  assert.deepEqual(R.placeOf(seal({ claim: e.claim, provenance: 'a book', check_method: 'm' }).record), { where: 'a book', product: '' });
  assert.deepEqual(R.placeOf(good({ where: 'a | b.txt, page 1' })), { where: 'a | b.txt, page 1', product: 'Sovereign Compliance' });
  assert.deepEqual(R.placeOf({ provenance: ' | x' }), { where: '', product: 'x' });
  for (const j of JUNK) { assert.equal(R.tally(j).total, 0); assert.equal(R.forget(j, 'x').entries.length, 0); assert.equal(typeof R.placeOf(j).where, 'string'); }
});

test('a record file: whole or refused, and every line arrives as a proposal', () => {
  const file = R.exportBook(bookWith(good(), second())), back = R.importBook(file);
  assert.equal(back.ok, true); assert.equal(back.book.owner, 'Harbourline Ltd');
  assert.deepEqual(back.book.entries.map((e) => e.status), ['provisional', 'provisional']);
  assert.equal(R.ask(back.book, 'harbourline').found.length, 0, 'a file cannot vouch for itself');
  const read = R.recheck(back.book, [{ where: 'policies/backup.txt, page 1', text: PAGE }]);
  assert.equal(R.ask(read.book, 'harbourline').found.length, 2, 'read back here, they are answers');
  const bad = (f) => { const j = JSON.parse(file); f(j); return R.importBook(JSON.stringify(j)); };
  assert.match(bad((j) => { j.entries[0].claim.o = 'Backup policy'; }).why, /line in the file has been changed/);
  assert.match(bad((j) => { j.entries.pop(); }).why, /file has been changed/);
  assert.match(bad((j) => { j.entries[0].status = 'outstanding'; }).why, /file has been changed/);
  assert.match(bad((j) => { j.owner = 'Someone Else'; }).why, /file has been changed/);
  assert.match(bad((j) => { j.owner = ' '; }).why, /whose record/);
  assert.match(bad((j) => { j.v = 'other/1'; }).why, /not a record file/);
  assert.match(bad((j) => { j.entries = {}; }).why, /not a record file/);
  assert.equal(R.importBook(file.padEnd(R.LIMIT.file)).ok, true, 'a file exactly at the limit is read');
  const big = JSON.parse(file); big.entries = Array(R.LIMIT.entries + 1).fill(big.entries[0]);
  assert.equal(R.importBook(JSON.stringify(big)).ok, false);
  assert.match(R.importBook('x'.repeat(R.LIMIT.file + 1)).why, /not a record file/);
  for (const j of [...JUNK, '{', 'null', '[]', '7']) assert.equal(R.importBook(j).ok, false);
  for (const j of JUNK) assert.equal(R.importBook(R.exportBook(j)).ok, false, 'an empty book has no owner');
});
