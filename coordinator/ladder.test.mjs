// The ladder: which step settles a question, what is kept of it, and what comes back when it is asked again.
import test from 'node:test';
import assert from 'node:assert/strict';
import L, { RULE, keyOf, said, recall, onRecord, keep, waiting, likeliest, standing, climb, sheet } from './ladder.mjs';
import { asksFor } from './kind.mjs';
import R from '../record/record.mjs';

const SET = 'a1b2c3d4e5f6', OTHER = '0f0f0f0f0f0f';
const PAGES = { 'Lease.pdf, page 1': 'The Tenant shall pay the rent monthly.\nThe deposit is £500 and is held by the agent.', 'Lease.pdf, page 2': 'Either party may end this lease on two months’ notice.' };
const files = (over = {}) => ({ pages: 2, set: SET, text: (w) => PAGES[w], ...over });
const RENT = { quote: 'The Tenant shall pay the rent monthly.', where: 'Lease.pdf, page 1' }, DEPOSIT = { quote: 'The deposit is £500 and is held by the agent.', where: 'Lease.pdf, page 1' }, NOTICE = { quote: 'Either party may end this lease on two months’ notice.', where: 'Lease.pdf, page 2' };
const kept = (book, question, by, line, more = {}) => { const r = keep(book, { question, by, files: files(), line, product: 'Sovereign Law', person: 'Dana Price', ...more }); assert.equal(r.ok, true, r.why); return r.book; };
const EMPTY = R.newBook('Quillon Ltd');

test('the same question is known however it is typed, and only the marks around it are dropped', () => {
  assert.equal(keyOf('  Who pays\n the rent?? '), 'who pays the rent');
  assert.equal(keyOf('“Who pays the rent?”'), 'who pays the rent');
  assert.equal(keyOf('Is the U.K. office 24/7?'), 'is the u.k. office 24/7');
  assert.equal(keyOf(' ?! '), ''); assert.equal(keyOf(null), ''); assert.equal(keyOf(7), '');
});

test('what is kept says who answered, from how many pages, and reads back as that', () => {
  const line = (by, more = {}) => { const r = keep(EMPTY, { question: 'Who pays the rent?', by, files: files(more.files), line: RENT, product: 'Sovereign Law', person: more.person ?? 'Dana  Price' }); assert.equal(r.ok, true, r.why); return r.entry; };
  assert.equal(line('small').claim.p, `was answered by the small reader, from 2 pages (set ${SET})`);
  assert.equal(line('deep', { files: { pages: 1 } }).claim.p, `was answered by the deeper reader, from 1 page (set ${SET})`);
  assert.equal(line('person').claim.p, `was answered by Dana Price, a person, from 2 pages (set ${SET})`);
  assert.equal(line('none').claim.p, `is not answered in 2 pages (set ${SET}), says Dana Price. The nearest line is`);
  assert.equal(line('waiting').claim.p, `waits for a person, after 2 pages (set ${SET}). The nearest line is`);
  assert.deepEqual(said(line('small')), { question: 'Who pays the rent?', kind: 'answer', by: 'small', person: '', from: '2 pages', set: SET });
  assert.deepEqual(said(line('deep', { files: { pages: 1 } })), { question: 'Who pays the rent?', kind: 'answer', by: 'deep', person: '', from: '1 page', set: SET });
  assert.deepEqual(said(line('person')), { question: 'Who pays the rent?', kind: 'answer', by: 'person', person: 'Dana Price', from: '2 pages', set: SET });
  assert.deepEqual(said(line('none', { files: { pages: 1 } })), { question: 'Who pays the rent?', kind: 'none', by: 'person', person: 'Dana Price', from: '1 page', set: SET });
  assert.deepEqual(said(line('waiting', { files: { pages: 1 } })), { question: 'Who pays the rent?', kind: 'waiting', by: 'person', person: '', from: '1 page', set: SET });
  assert.deepEqual(said(line('person', { person: 'the small reader' })), { question: 'Who pays the rent?', kind: 'answer', by: 'person', person: 'the small reader', from: '2 pages', set: SET });
  assert.equal(line('person', { person: 'x'.repeat(90) }).claim.p, `was answered by ${'x'.repeat(80)}, a person, from 2 pages (set ${SET})`);
  assert.equal(line('small').status, 'retained'); assert.equal(line('none').status, 'retained'); assert.equal(line('waiting').status, 'outstanding');
  assert.equal(line('small', { files: { pages: 212, unit: 'clause' } }).claim.p, `was answered by the small reader, from 212 clauses (set ${SET})`); assert.equal(line('small', { files: { pages: 1, unit: 'clause' } }).claim.p, `was answered by the small reader, from 1 clause (set ${SET})`);
  for (const by of ['small', 'none', 'waiting']) for (const pages of [1, 7]) { const s = said(line(by, { files: { pages, unit: 'clause' } })); assert.equal(s.from, pages === 1 ? '1 clause' : '7 clauses'); assert.equal(s.set, SET); }
  const plain = R.prove({ product: 'Sovereign Law', about: 'Lease.pdf', says: 'covers rent', quote: RENT.quote, source: PAGES[RENT.where], where: RENT.where }).entry;
  for (const x of [plain, null, undefined, 'x', {}, { claim: null }, { claim: {} }]) assert.equal(said(x), null);
  for (const p of [`xwas answered by the small reader, from 2 pages (set ${SET})`, `was answered by the small reader, from 2 pages (set ${SET})x`, `was answered by the small reader, from 2 pages (set ${SET}0)`, `was answered by a robot, from 2 pages (set ${SET})`, `xis not answered in 2 pages (set ${SET}), says D. The nearest line is`, `is not answered in 2 pages (set ${SET}), says D. The nearest line is x`, `xwaits for a person, after 2 pages (set ${SET}). The nearest line is`, `waits for a person, after 2 pages (set ${SET}). The nearest line is x`]) assert.equal(said({ claim: { s: 'q', p, o: 'o' } }), null, p);
});

test('an answer saved with several others is the very line that keeping it alone would put on the record', () => {
  const one = { question: 'Who pays the rent?', by: 'deep', person: '', files: files(), line: RENT, product: 'privilege' }, made = R.prove(L.asLine(one)); assert.equal(made.ok, true, made.why);
  assert.deepEqual(made.entry, keep(EMPTY, one).entry); assert.equal(R.add(keep(EMPTY, one).book, [made.entry]).already, 1);
});

test('nothing is kept without a question, a name where one is owed, and a line that reads back', () => {
  const ask = { question: 'Who pays the rent?', by: 'person', person: 'Dana Price', files: files(), line: RENT, product: 'Sovereign Law' };
  const why = (more) => { const r = keep(EMPTY, { ...ask, ...more }); assert.equal(r.ok, false); assert.equal(r.book, undefined); return r.why; };
  assert.equal(why({ question: ' ? ' }), 'there is no question to keep it under');
  for (const by of ['toString', 'record', undefined]) assert.equal(why({ by }), 'nobody is named as having answered it');
  for (const by of ['person', 'none']) for (const person of ['', '  ', null]) assert.equal(why({ by, person }), 'say who you are first: a person’s answer carries their name');
  for (const more of [{ files: null }, { line: null }, { files: 'x' }, { line: 'x' }]) assert.equal(why(more), 'there is no line of an open file to keep it with');
  assert.match(why({ line: { ...RENT, quote: 'The Landlord shall pay the rent monthly.' } }), /not in the source|not on|does not/);
  assert.equal(keep(EMPTY).ok, false);
  for (const by of ['small', 'deep', 'waiting']) assert.equal(keep(EMPTY, { ...ask, by, person: '' }).ok, true);     // a reader's answer needs no name
  const full = { ...EMPTY, entries: Array.from({ length: R.LIMIT.entries }, (_, i) => R.prove({ product: 'P', about: `a${i}`, says: 's', quote: RENT.quote, source: PAGES[RENT.where], where: RENT.where }).entry) };
  assert.equal(keep(full, ask).why, 'the record is full');
});

test('a kept answer comes back from the same pages with nothing read, newest first', () => {
  let b = kept(EMPTY, 'Who pays the rent?', 'small', RENT);
  const r = recall(b, 'who pays the RENT', files());
  assert.equal(r.kind, 'answer'); assert.equal(r.entry.claim.o, RENT.quote); assert.equal(r.said.by, 'small'); assert.equal(r.before, null); assert.equal(r.why, 'answered before from these same pages, and the line still reads back');
  b = kept(b, 'Who pays the rent?', 'person', DEPOSIT);
  assert.equal(recall(b, 'Who pays the rent?', files()).entry.claim.o, DEPOSIT.quote);
  assert.equal(b.entries.length, 2);                                                          // the older answer is still on the record
  b = kept(b, 'Who pays the rent?', 'small', RENT);
  assert.equal(b.entries.length, 2); assert.equal(recall(b, 'Who pays the rent?', files()).entry.claim.o, RENT.quote);     // kept again, it is the newest again
  b = kept(b, 'Is there a pet clause?', 'none', NOTICE);
  assert.equal(recall(b, 'Is there a pet clause?', files()).kind, 'none');
});

test('a kept answer does not stand when the pages are not the same ones, or no longer say it', () => {
  const b = kept(EMPTY, 'Who pays the rent?', 'deep', RENT), other = files({ set: OTHER });
  const moved = recall(b, 'Who pays the rent?', other);
  assert.equal(moved.kind, null); assert.equal(moved.entry, null); assert.equal(moved.before.claim.o, RENT.quote); assert.equal(moved.why, 'answered before, but not from these files as they are now');
  const edited = recall(b, 'Who pays the rent?', files({ text: (w) => PAGES[w].replace('monthly', 'weekly') }));
  assert.equal(edited.kind, null); assert.equal(edited.before.claim.o, RENT.quote);
  assert.equal(recall(b, 'Who pays the rent?', files({ text: () => undefined })).kind, null);
  const two = kept(b, 'Who pays the rent?', 'person', DEPOSIT, { files: other });               // answered again from other files: each stands for its own
  assert.equal(recall(two, 'Who pays the rent?', files()).entry.claim.o, RENT.quote);
  assert.equal(recall(two, 'Who pays the rent?', other).entry.claim.o, DEPOSIT.quote);
  assert.equal(recall(two, 'Who pays the rent?', files({ set: 'ffffffffffff' })).before.claim.o, DEPOSIT.quote);
});

test('with no files open the record says what it holds, if that line was read back here', () => {
  const b = kept(EMPTY, 'Who pays the rent?', 'deep', RENT);
  const r = recall(b, 'Who pays the rent?', null);
  assert.equal(r.kind, 'answer'); assert.equal(r.why, 'answered before; its files are not open to read it back against');
  const came = R.importBook(R.exportBook(b)).book, p = recall(came, 'Who pays the rent?', null);
  assert.equal(p.kind, null); assert.equal(p.why, 'answered before, and that line needs checking against its page');
  assert.equal(recall(came, 'Who pays the rent?', files()).kind, 'answer');                      // with the files open it is read back here and now
  assert.deepEqual(recall(b, 'Who feeds the cat?', files()), { kind: null, entry: null, said: null, before: null, why: 'not asked before' });
  for (const x of [null, undefined, 'x', {}, { entries: 'x' }]) assert.equal(recall(x, 'Who pays the rent?', files()).why, 'not asked before');
  assert.equal(recall(kept(EMPTY, 'a?', 'small', RENT), '?', files()).why, 'not asked before');
});

test('a question left for a person waits on the record until it is settled', () => {
  let b = kept(EMPTY, 'Is there a pet clause?', 'waiting', NOTICE);
  assert.equal(recall(b, 'Is there a pet clause?', files()).why, 'asked before, and still waiting for a person'); assert.equal(recall(b, 'Is there a pet clause?', files()).before, null);
  assert.deepEqual(waiting(b).map((x) => x.question), ['Is there a pet clause?']);
  assert.equal(R.tally(b).asked, 1); assert.equal(R.tally(b).waiting, 0); assert.equal(R.tally(b).retained, 0);
  b = kept(b, 'is there a PET clause', 'waiting', RENT);
  assert.equal(b.entries.length, 1); assert.equal(waiting(b)[0].entry.claim.o, RENT.quote);           // asked again, it waits once
  b = kept(b, 'Who feeds the cat?', 'waiting', RENT);
  assert.deepEqual(waiting(b).map((x) => x.question), ['is there a PET clause', 'Who feeds the cat?']);
  const back = R.recheck(b, Object.entries(PAGES).map(([where, text]) => ({ where, text })));
  assert.equal(back.same, 2); assert.equal(waiting(back.book).length, 2); assert.equal(R.tally(back.book).asked, 2);       // reading back does not answer it
  b = kept(b, 'Is there a pet clause?', 'none', NOTICE);
  assert.deepEqual(waiting(b).map((x) => x.question), ['Who feeds the cat?']); assert.equal(b.entries.length, 2);
  for (const x of [null, {}, { entries: [null, {}] }]) assert.deepEqual(waiting(x), []);
  const twice = { ...b, entries: [...kept(EMPTY, 'Q?', 'waiting', RENT).entries, ...kept(EMPTY, 'q', 'waiting', NOTICE).entries] };       // two files of a record loaded together
  assert.deepEqual(waiting(twice).map((x) => x.entry.claim.o), [NOTICE.quote]);
});

test('lines any tool proved on pages that are not open are read too, and only those', () => {
  const put = (b, about, quote, where, source = quote, status) => { const p = R.prove({ product: 'Sovereign Compliance', about, says: 'is evidenced by the line', quote, source, where }); assert.equal(p.ok, true, p.why); return R.add(b, [status ? { ...p.entry, status } : p.entry]).book; };
  let b = put(EMPTY, 'A.8.13', 'Backups are tested every quarter.', 'Backup.pdf, page 1');
  b = put(b, 'A.8.14', 'Backups are tested every quarter.', 'Backup.pdf, page 1'); b = put(b, 'A.5.1', 'The board signs it.', 'Backup.pdf, page 1'); b = put(b, 'Lease', RENT.quote, RENT.where, PAGES[RENT.where]);
  b = put(b, 'A.5.2', 'It is reviewed each year.', 'Other.pdf, page 1', undefined, 'provisional'); b = put(b, 'Lease', NOTICE.quote, 'Lease copy.pdf, page 9');
  b = kept(b, 'Is there a pet clause?', 'none', DEPOSIT); b = kept(b, 'Who feeds the cat?', 'waiting', DEPOSIT);
  const open = Object.entries(PAGES).map(([where, text]) => ({ where, text })), backup = { where: 'Backup.pdf, page 1', kept: [['A.8.13', 'Backups are tested every quarter.'], ['A.5.1', 'The board signs it.']] };
  assert.deepEqual(onRecord(b, open), [backup]);                                                                                        // the page is open; it needs checking; its words are in an open page; it is no answer; it waits
  assert.deepEqual(onRecord(b, []).map((p) => [p.where, p.kept.length]), [['Backup.pdf, page 1', 2], ['Lease.pdf, page 1', 1], ['Lease copy.pdf, page 9', 1]]);
  assert.deepEqual(onRecord(kept(EMPTY, 'Who pays?', 'deep', RENT), []), [{ where: RENT.where, kept: [['', RENT.quote]] }]);        // what was once asked of a line is not what its page says of it, so it is no heading
  assert.equal(onRecord(put(EMPTY, 'Lease', NOTICE.quote, 'Lease copy.pdf, page 9'), [{ where: 'big', text: 'x'.repeat(10) + NOTICE.quote }]).length, 0);
  const one = put(EMPTY, 'Lease', NOTICE.quote, 'Lease copy.pdf, page 9'), page = [{ where: 'big', text: NOTICE.quote }], size = NOTICE.quote.length; assert.equal(onRecord(one, page, size + 1).length, 0); assert.equal(onRecord(one, page, size).length, 1);        // too much to look through: the line is read twice
  for (const x of [null, {}, { entries: [null, {}, { claim: null, status: 'retained' }] }]) assert.deepEqual(onRecord(x, null), []);
});

test('an answer from the record alone says so, and is good until files are open', async () => {
  const alone = { pages: 0, set: SET, kept: 3, text: (w) => ({ 'Backup.pdf, page 1': 'Backups are tested every quarter.' })[w] }, line = { quote: 'Backups are tested every quarter.', where: 'Backup.pdf, page 1' }, h = hands({}, { 0: { ...yes(2000000), line } });
  const r = await climb({ question: 'Are backups tested?', book: EMPTY, files: alone, hands: h });
  assert.equal(r.by, 'deep'); assert.deepEqual(r.line, line); assert.deepEqual(r.path[0], { who: 'record', did: 'not asked before. The 3 lines it holds from other files are read too' });
  assert.equal((await climb({ question: 'Are backups tested?', book: EMPTY, files: { ...alone, kept: 1 }, hands: h })).path[0].did, 'not asked before. The line it holds from other files is read too');
  assert.equal((await climb({ question: 'Are backups tested?', book: EMPTY, files: { ...alone, kept: 0 }, hands: h })).path[0].did, 'not asked before');
  for (const [by, p, s] of [['small', 'was answered by the small reader, from the record alone', 'answer'], ['none', 'is not answered in the record alone, says Dana Price. The nearest line is', 'none'], ['waiting', 'waits for a person, after the record alone. The nearest line is', 'waiting']]) {
    const k = keep(EMPTY, { question: 'Are backups tested?', by, person: 'Dana Price', files: alone, line, product: 'Sovereign Law' }); assert.equal(k.ok, true, k.why); assert.equal(k.entry.claim.p, p); assert.deepEqual([said(k.entry).kind, said(k.entry).from, said(k.entry).set], [s, 'the record alone', '']);
    if (s === 'waiting') continue;
    const again = await climb({ question: 'are backups tested', book: k.book, files: alone, hands: h }); assert.equal(again.by, 'record'); assert.equal(again.kind, s); assert.equal(again.path[0].did, 'answered before; its files are not open to read it back against');
    assert.equal(recall(k.book, 'Are backups tested?', files()).why, 'answered before, but not from these files as they are now');
  }
});

const LINES = [RENT, DEPOSIT, NOTICE, { quote: 'x one', where: 'A, page 1' }, { quote: 'x two', where: 'A, page 1' }, { quote: 'x three', where: 'A, page 1' }];
const yes = (score) => ({ verdict: 'ANSWER', score });
// a stand-in for the two readers. The small one passes on six lines, sure of the first and of no other; the deeper one says yes to the first and no to the rest, unless it is told otherwise
const SURE = { 0: yes(2000000) }, hands = (look, reads = SURE) => { const calls = []; return { calls, look: async (q) => { calls.push(`look ${q}`); return { open: true, asks: null, lines: 143, read: LINES.map((line, id) => ({ id, agree: id === 0 ? 1 : 0, line })), near: LINES.slice(0, 3), ...look }; }, read: async (q, id) => { calls.push(`read ${id}`); return { verdict: 'REFUSE', score: -1000000, line: null, ...(reads[id] ? { line: LINES[id], ...reads[id] } : {}) }; } }; };
// two rules these tests are worked out by hand with, and each test names the one it means. The numbers in use are held by one test of their own, so a new round moves that one and no other
const TWO = { v: 'by hand', depth: 4, entropy: { agree: 1000000, doubt: 2400000, line: 1750000, sure: 2600000 }, fixed: { agree: 0, doubt: 0, line: 1400000, sure: 1400000 } }, ENTROPY = { ...TWO, use: 'entropy' }, FIXED = { ...TWO, use: 'fixed' };
const go = async (h, more = {}) => { const seen = [], r = await climb({ question: ' Who  pays the rent? ', book: EMPTY, files: files(), hands: h, rule: ENTROPY, onStep: (path, doing) => seen.push([path.map((x) => x.who).join('>'), doing]), ...more }); return { ...r, seen, calls: h ? h.calls : [] }; };
const did = (r) => r.path.map((x) => x.did), about = (x, y) => assert.ok(Math.abs(x - y) < 1e-3, `${x} is not ${y}`);

test('the rule’s numbers, fixed before the test was opened', () => {
  assert.deepEqual(RULE, { v: 'coordinator-rule/3', use: RULE.use, depth: 4, entropy: { agree: 970000, doubt: 1210000, line: 1170000, sure: 1720000 }, fixed: { agree: 980000, doubt: 0, line: 1290000, sure: 1290000 }, 'entropy-none': { agree: 970000, doubt: 1210000, line: 1170000, sure: 1720000, none: true } });
  // the named fix for C9 carries the entropy rule's own weights unchanged: the only difference is the share given to
  // "none of them", so a difference in the result is that fix and nothing else
  assert.deepEqual({ ...RULE['entropy-none'], none: undefined }, { ...RULE.entropy, none: undefined });
  assert.equal(RULE.entropy.none, undefined, 'the shipped entropy rule is untouched');
  assert.equal(RULE.fixed.none, undefined, 'the shipped fixed rule is untouched');
  assert.ok(['entropy', 'fixed'].includes(RULE.use)); assert.ok([RULE, RULE.entropy, RULE.fixed].every(Object.isFrozen)); assert.ok(RULE.entropy.sure > RULE.entropy.line && RULE.entropy.doubt > 0, 'the entropy rule reads on while it is only fairly sure');
});

test('the rule in charge is the one a product gets without asking', async () => {
  const by = RULE[RULE.use], none = { read: LINES.map((line, id) => ({ id, agree: 0, line })) }, at = (score) => climb({ question: 'Who pays the rent?', book: EMPTY, files: files(), hands: hands(none, { 0: yes(score) }) });
  assert.equal((await at(by.line)).kind, 'ask'); assert.equal((await at(by.line + 1)).reads, by.sure > by.line ? 4 : 1); assert.equal((await at(by.sure + 1)).reads, 1);
});

test('the likeliest line is the surest yes, and the earlier of two alike', () => {
  const x = (score, yes = true) => ({ score, yes }), a = x(3), b = x(5), c = x(5), d = x(9, false);
  assert.equal(likeliest([a, b, c, d]), b); assert.equal(likeliest([c, a]), c); assert.equal(likeliest([d]), null); assert.equal(likeliest([]), null);
});

test('a line stands by its score, more for what agrees on it and less for how open the choice is', () => {
  const by = TWO.entropy, x = (score, agree, quote, yes = true) => ({ score, agree, yes, line: { quote } }), best = x(2000000, 0.5, '£5 a day'), h = (...p) => -p.reduce((t, v) => t + v * Math.log(v), 0) / Math.log(p.length);
  about(standing(best, [best], by), 2500000); about(standing(x(2000000, 0, 'a'), [], by), 2000000); about(standing(best, [best], TWO.fixed), 2000000);
  const alike = x(2000000, 1, '£9 a day'); about(standing(best, [best, alike], by), 2500000 - 2400000); about(standing(best, [best, alike], TWO.fixed), 2000000);
  const behind = x(1750000, 1, '£9 a day'), p = 1 / (1 + Math.exp(-1)); about(standing(best, [behind, best], by), 2500000 - 2400000 * h(p, 1 - p));      // a quarter of a million behind is e to one
  const no = x(-1000000, 1, 'z', false), q = 1 / (1 + Math.exp(-12)); about(standing(best, [best, no], by), 2500000 - 2400000 * h(q, 1 - q));
  const three = [best, alike, x(2000000, 0, '£7 a day')]; about(standing(best, three, by), 2500000 - 2400000); about(standing(best, [...three, no], by), 2500000 - 2400000 * h(...[1, 1, 1, Math.exp(-12)].map((v) => v / (3 + Math.exp(-12)))));
});

test('a line that gives the same value, or the same words, is no rival: it says the same', () => {
  const by = TWO.entropy, asks = asksFor('How much is it?'), x = (quote, yes = true) => ({ score: 2000000, agree: 0, yes, line: { quote } }), best = x('It is £5 a day.');
  about(standing(best, [best, x('We charge £5.')], by, asks), 2000000); about(standing(best, [best, x('We charge £6.')], by, asks), -400000); about(standing(best, [best, x('We charge £5.')], by), -400000); about(standing(best, [best, x('It is £5 a day.')], by), 2000000);
  about(standing(best, [best, x('We charge £5.', false)], by, asks), -400000);      // a line it says no to backs nothing up, whatever it holds
  about(standing(best, [best, x('We charge £5.'), x('We charge £6.')], by, asks), -400000);
});

test('step 1: the record answers and no reader is touched', async () => {
  const h = hands(), r = await go(h, { book: kept(EMPTY, 'Who pays the rent?', 'deep', RENT) });
  assert.equal(r.by, 'record'); assert.equal(r.kind, 'answer'); assert.deepEqual(r.line, RENT); assert.equal(r.reads, 0); assert.deepEqual(h.calls, []); assert.equal(r.entry.claim.o, RENT.quote); assert.equal(r.question, 'Who pays the rent?');
  assert.deepEqual(r.path, [{ who: 'record', did: r.why }]); assert.deepEqual(r.seen, [['', 'record'], ['record', null]]);
  const none = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'none', NOTICE) });
  assert.equal(none.by, 'record'); assert.equal(none.kind, 'none');
});

test('step 2: the small reader narrows it down, and never answers by itself', async () => {
  const shut = await go(hands({ open: false, read: [] }));
  assert.equal(shut.by, 'person'); assert.equal(shut.kind, 'ask'); assert.equal(shut.why, 'the readers are not open'); assert.equal(shut.line, null); assert.deepEqual(shut.near, [RENT, DEPOSIT, NOTICE]); assert.deepEqual(shut.calls, ['look Who pays the rent?']);
  assert.deepEqual(shut.path.map((x) => `${x.who}: ${x.did}`), ['record: not asked before', 'small: looked by words alone: the readers are not open', 'person: the readers are not open']);
  const nothing = await go(hands({ read: [] })); assert.equal(nothing.by, 'person'); assert.equal(nothing.reads, 0); assert.deepEqual(did(nothing), ['not asked before', 'weighed 143 lines, and none of them could be the answer', 'no line here could be the answer']); assert.deepEqual(nothing.near, [RENT, DEPOSIT, NOTICE]); assert.equal(nothing.line, null);
  const sum = await go(hands({ read: [], lines: 1 }), { question: 'How much is the rent?' }); assert.deepEqual(did(sum).slice(1), ['weighed 1 line, and none of them holds an amount', 'no line here holds an amount']);
});

test('step 3: the deeper reader reads the likeliest, stops when one stands far enough ahead, and reads on while it is only clear', async () => {
  const r = await go(hands());
  assert.equal(r.by, 'deep'); assert.equal(r.kind, 'answer'); assert.deepEqual(r.line, RENT); assert.equal(r.reads, 1); assert.deepEqual(r.calls, ['look Who pays the rent?', 'read 0']); assert.equal(r.entry, null); assert.deepEqual(r.near, [DEPOSIT, NOTICE, LINES[3]], 'the likeliest it did not read'); assert.equal(r.why, '');
  assert.deepEqual(did(r), ['not asked before', 'weighed 143 lines by words and by meaning, and passed on the likeliest 4', 'read 1 line and found a clear answer']);
  assert.deepEqual(r.seen, [['', 'record'], ['record', 'small'], ['record>small', 'deep'], ['record>small>deep', null]]);
  const second = await go(hands({}, { 1: yes(2000000) })); assert.equal(second.by, 'deep'); assert.deepEqual(second.line, DEPOSIT); assert.equal(second.reads, 4, 'clear, and not sure enough to stop'); assert.deepEqual(second.seen.map((x) => x[1]), ['record', 'small', 'deep', 'deep', 'deep', 'deep', null]); assert.equal((await go(hands({}, { 1: yes(2700000) }))).reads, 2);
  const last = await go(hands({}, { 3: yes(2000000) })); assert.equal(last.by, 'deep'); assert.deepEqual(last.line, LINES[3]); assert.equal(last.reads, 4); assert.deepEqual(last.near, [RENT, DEPOSIT, NOTICE]);
  assert.equal((await go(hands({}, { 4: yes(9000000) }))).kind, 'ask', 'a fifth line is never read');
  const only = await go(hands({ asks: 'an amount', read: [{ id: 1, agree: 0, line: DEPOSIT }] }, { 1: yes(2000000) }), { question: 'How much is the deposit?' }); assert.deepEqual(did(only), ['not asked before', 'weighed 143 lines by words and by meaning, and passed on the likeliest one that holds an amount', 'read 1 line and found a clear answer']);
  assert.equal((await go(hands(), { question: 'How long is it?' })).path[1].did, 'weighed 143 lines by words and by meaning, and passed on the likeliest 4 that hold a length of time');
});

test('the line it must stand over and the mark it may stop at, exactly; and a score that agreement lifts over them', async () => {
  const at = (score, agree) => go(hands({ read: [{ id: 0, agree, line: RENT }] }, { 0: yes(score) }));
  assert.equal((await at(1750000, 0)).why, 'the likeliest line is not clear enough to state'); assert.equal((await at(1750001, 0)).kind, 'answer'); assert.equal((await at(750001, 1)).kind, 'answer'); assert.equal((await at(750000, 1)).kind, 'ask');
  const stops = async (score, agree) => (await go(hands({ read: [{ id: 0, agree, line: RENT }, { id: 1, agree: 0, line: DEPOSIT }] }, { 0: yes(score) }))).reads; assert.deepEqual([await stops(2600000, 0), await stops(2600001, 0), await stops(1600000, 1), await stops(1600001, 1)], [2, 1, 2, 1], 'it stops early only when it stands over the higher mark');
  const plain = (score, more) => go(hands({ read: [{ id: 0, agree: 1, line: RENT }, { id: 1, agree: 0, line: DEPOSIT }] }, { 0: yes(score), ...more }), { rule: FIXED });
  assert.equal((await plain(1400000)).kind, 'ask'); const f = await plain(1400001); assert.equal(f.kind, 'answer'); assert.equal(f.reads, 1, 'the fixed rule stops at the first clear yes'); assert.deepEqual((await plain(1400001, { 1: yes(9000000) })).line, RENT);
});

test('when more than one line could be the answer a person decides, and when they say the same it stands', async () => {
  const two = { 0: yes(2000000), 1: yes(2000000) }, half = { read: LINES.map((line, id) => ({ id, agree: id === 0 ? 0.5 : 0, line })) }, torn = await go(hands(half, two)); assert.equal(torn.by, 'person'); assert.equal(torn.why, 'more than one line could be the answer'); assert.deepEqual(torn.line, RENT); assert.deepEqual(torn.near, [DEPOSIT, NOTICE]); assert.equal(torn.reads, 4); assert.equal(did(torn)[2], 'read 4 lines and found more than one that could be it');
  const seen = await go(hands({ read: [1, 0, 2].map((id) => ({ id, agree: 0, line: LINES[id] })) }, { 0: yes(2000000), 1: yes(1000000) })); assert.equal(seen.kind, 'answer', 'a second yes that is far behind leaves the first one standing'); assert.deepEqual(seen.line, RENT); assert.equal(seen.reads, 3);
  const sums = [{ quote: 'The deposit is £500.', where: 'A, page 1' }, { quote: 'We hold £500 of theirs.', where: 'B, page 1' }], told = { 0: { ...yes(2000000), line: sums[0] }, 1: { ...yes(1900000), line: sums[1] } };
  const same = await go(hands(half, told), { question: 'How much is the deposit?' }); assert.equal(same.by, 'deep'); assert.deepEqual(same.line, sums[0]); assert.deepEqual(same.near, [sums[1], NOTICE, LINES[3]]); assert.equal(same.reads, 4);
  assert.equal((await go(hands(half, told), { question: 'Who has the deposit?' })).kind, 'ask', 'who has it is not a sum');
  const better = await go(hands(half, { 0: yes(2000000), 1: yes(9000000) })); assert.equal(better.by, 'deep'); assert.deepEqual(better.line, DEPOSIT); assert.equal(better.reads, 2); assert.deepEqual(better.near, [RENT, NOTICE, LINES[3]]);
});

test('a line two readers quote in two ways is shown once, in the words the deeper one pointed at', async () => {
  const at = (id, quote) => ({ id, quote, where: 'A, page 1' }), read = [at(0, 'one a'), at(1, 'two a'), at(2, 'three a')].map((line) => ({ id: line.id, agree: 0, line })), told = { 0: { score: -9, line: at(0, 'one b') }, 1: { score: -8, line: at(1, 'two b') }, 2: { score: -7, line: null } };
  assert.deepEqual((await go(hands({ read, near: [at(0, 'one a'), at(9, 'nine')] }, told))).near, [at(2, 'three a'), at(1, 'two b'), at(0, 'one b')]);
  assert.deepEqual((await go(hands({ read, near: [at(0, 'one a'), at(9, 'nine')] }, { ...told, 2: { ...yes(2000000), line: at(2, 'three b') } }))).near, [at(1, 'two b'), at(0, 'one b'), at(9, 'nine')]);
});

test('step 4: what is not clear goes to a person, with the likeliest line first', async () => {
  const weak = await go(hands({}, { 1: yes(1000000), 2: { score: -5, line: NOTICE }, 4: yes(9000000) }));
  assert.equal(weak.by, 'person'); assert.equal(weak.kind, 'ask'); assert.deepEqual(weak.line, DEPOSIT); assert.equal(weak.reads, 4); assert.equal(weak.why, 'the likeliest line is not clear enough to state');
  assert.deepEqual(weak.near, [NOTICE, RENT], 'then the one that came nearest to a yes'); assert.equal(did(weak)[2], 'read 4 lines and found a likely one, not a clear one');
  assert.deepEqual((await go(hands({}, { 1: yes(300000), 3: yes(300000) }))).line, DEPOSIT);        // of two alike, the likelier one
  assert.deepEqual((await go(hands({}, { 0: { score: 9 }, 2: yes(900000), 3: yes(500000) }))).near, [LINES[3], RENT], 'a yes comes before any no');
  const none = await go(hands({}, { 0: { verdict: 'ABSTAIN', score: 9000000 }, 1: { ...yes(9000000), line: null } }));
  assert.equal(none.by, 'person'); assert.equal(none.line, null); assert.equal(none.why, 'no line it read answers the question'); assert.equal(did(none)[2], 'read 4 lines and none of them answers it'); assert.deepEqual(none.near, [RENT, DEPOSIT, NOTICE]);
  const shut = await go(null, { files: null, hands: null });
  assert.equal(shut.why, 'there is nothing open to read'); assert.equal(shut.by, 'person');
  const blank = await go(hands(), { question: ' ?' });
  assert.equal(blank.why, 'there is no question'); assert.deepEqual(blank.calls, []); assert.deepEqual(blank.path, [{ who: 'person', did: 'there is no question' }]);
});

const said600 = (line) => hands({}, { 0: { ...yes(2000000), line } });
test('an answer already kept is never replaced quietly', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'person', DEPOSIT, { files: files({ set: OTHER }) });
  const r = await go(hands(), { book: before });
  assert.equal(r.by, 'person'); assert.equal(r.why, 'it was answered before with another line, so a person decides'); assert.deepEqual(r.line, RENT); assert.deepEqual(r.near, [{ ...DEPOSIT, label: 'answered before by Dana Price' }, NOTICE]);
  assert.equal(r.path[0].did, 'answered before, but not from these files as they are now'); assert.equal(r.path.at(-2).did, 'read 1 line and found a clear answer');
  assert.equal((await go(said600({ ...DEPOSIT, quote: 'The deposit is £500' }), { book: before })).by, 'deep', 'the same line, a little less of it'); assert.equal((await go(said600({ ...DEPOSIT, quote: `${RENT.quote} ${DEPOSIT.quote}` }), { book: before })).by, 'deep');
  assert.equal((await go(said600({ ...DEPOSIT, where: 'Lease.pdf, page 2', quote: 'The deposit is £500' }), { book: before })).by, 'person');
  assert.equal((await go(said600({ ...DEPOSIT, where: 'files/Lease.pdf, page 1' }), { book: before })).by, 'deep', 'another tool names the page its own way: the words are the same');
});

test('an answer whose words the files no longer hold is not offered again, and what is read now is for a person', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'deep', DEPOSIT, { files: files({ set: OTHER }) }), now = files({ text: (w) => (PAGES[w] || '').replace('£500', '£600') }), at600 = { ...DEPOSIT, quote: 'The deposit is £600 and is held by the agent.' };
  assert.deepEqual(L.earlier(before.entries[0], now.text), { line: { ...DEPOSIT, label: 'answered before by the deeper reader' }, who: 'the deeper reader', is: 'gone' }); assert.equal(L.earlier(before.entries[0], () => undefined).is, 'gone');
  const r = await go(said600(at600), { book: before, files: now }); assert.equal(r.by, 'person'); assert.equal(r.why, 'it was answered before with words these files no longer hold, so a person decides'); assert.deepEqual(r.line, at600);
  assert.ok(r.near.length > 0 && !r.near.some((x) => x.label === 'answered before by the deeper reader'));
  const moved = await go(said600({ ...DEPOSIT, where: 'Lease.pdf, page 2' }), { book: before, files: files({ text: (w) => (w === 'Lease.pdf, page 2' ? PAGES['Lease.pdf, page 1'] : '') }) }); assert.equal(moved.by, 'deep', 'the same words on another page are the same answer');
});

test('when a person said the files do not answer it, no reader overrules them, whatever line it finds', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'none', RENT, { files: files({ set: OTHER }) }), was = L.earlier(before.entries[0], files().text); assert.deepEqual([was.is, was.who], ['none', 'Dana Price']);
  for (const line of [RENT, DEPOSIT]) { const r = await go(said600(line), { book: before }); assert.equal(r.by, 'person'); assert.equal(r.why, 'Dana Price said the files do not answer it, so a person decides'); assert.deepEqual(r.line, line); assert.ok(!r.near.some((x) => /^answered before/.test(x.label))); }
  const again = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'none', RENT), again: true }); assert.equal(again.by, 'person'); assert.equal(again.path.at(-1).did, 'Dana Price said the files do not answer it, so a person decides');
  assert.equal(L.against(null, RENT), ''); assert.equal(L.earlier(null, files().text), null); assert.equal(L.earlier({ claim: { p: 'was proved' } }, files().text), null);
});

test('an earlier answer that still reads the same is the first thing a person is shown, once', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'person', NOTICE, { files: files({ set: OTHER }) }), mine = { ...NOTICE, label: 'answered before by Dana Price' };
  const nothing = await go(hands({}, {}), { book: before }); assert.equal(nothing.kind, 'ask'); assert.deepEqual(nothing.near, [mine, RENT, DEPOSIT]);
  const shut = await go(hands({ open: false }), { book: before }); assert.equal(shut.why, 'the readers are not open'); assert.deepEqual(shut.near[0], mine);
  const stopped = await go({ calls: [], look: async () => { throw new Error('out of memory'); } }, { book: before }); assert.deepEqual(stopped.near, [mine]);
});

test('asked again, the files are read though the record holds an answer, and the two are held side by side', async () => {
  const book = kept(EMPTY, 'Who pays the rent?', 'person', DEPOSIT), r = await go(hands(), { book, again: true });
  assert.equal(r.path[0].did, 'answered before, and asked again'); assert.equal(r.by, 'person'); assert.deepEqual(r.line, RENT); assert.deepEqual(r.near[0], { ...DEPOSIT, label: 'answered before by Dana Price' });
  const same = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'small', RENT), again: true }); assert.equal(same.by, 'deep'); assert.equal(same.calls.length, 2);
  assert.equal((await go(hands(), { again: true })).path[0].did, 'not asked before');
});

test('a reader that stops hands the question to a person, and nothing throws', async () => {
  const r = await go({ calls: [], look: async () => { throw new Error('out of memory'); } });
  assert.equal(r.by, 'person'); assert.equal(r.why, 'the readers stopped: out of memory'); assert.equal(r.line, null);
  assert.equal((await go({ calls: [], look: async () => { throw 'gone'; } })).why, 'the readers stopped: gone');
  assert.equal((await go({ calls: [], look: async () => { throw null; } })).why, 'the readers stopped: null');
  assert.equal((await climb()).by, 'person'); assert.equal((await climb({ question: 'Who?' })).why, 'there is nothing open to read');
});

test('the same question, pages and readers take the same path every time', async () => {
  const a = await go(hands({}, { 2: yes(2000000) })), b = await go(hands({}, { 2: yes(2000000) })); assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(await climb({ question: 'Who?' })), ['question', 'by', 'kind', 'line', 'near', 'why', 'entry', 'reads', 'path']);
});

test('the answers leave as a table, and a cell is never run as a formula', () => {
  assert.equal(sheet([{ question: 'Who pays, and when?', answer: 'The "Tenant"\nmonthly', where: 'Lease.pdf, page 1', who: 'the small reader' }]), 'Question,Answer,File and page,Answered by\r\n"Who pays, and when?","The ""Tenant""\nmonthly","Lease.pdf, page 1",the small reader\r\n');
  for (const c of ['=', '+', '-', '@', '\t']) assert.equal(sheet([{ question: `${c}1`, answer: `a${c}`, where: null, who: undefined }]).split('\r\n')[1], `'${c}1,a${c},,`);
  assert.equal(sheet(null), 'Question,Answer,File and page,Answered by\r\n');
});

test('the default export is the whole of it', () => { assert.deepEqual(Object.keys(L), ['RULE', 'keyOf', 'said', 'recall', 'onRecord', 'asLine', 'lineOf', 'keep', 'waiting', 'likeliest', 'standing', 'same', 'earlier', 'against', 'climb', 'sheet']); });

test('"none of them" takes a share only when the rule asks, and it only ever adds doubt', () => {
  const line = (score, yes = true, quote = String(score)) => ({ score, yes, agree: 0, line: { quote, where: 'p1' } });
  const by = { agree: 0, doubt: 1210000, line: 1170000 };
  const withNone = { ...by, none: true };

  // ONE line read, scoring well clear of the mark: "none" is crowded out, so the doubt is small
  const strong = [line(2200000)];
  assert.equal(L.standing(strong[0], strong, by), 2200000, 'without the share, a lone line carries no doubt at all');
  assert.ok(L.standing(strong[0], strong, withNone) < 2200000, 'with the share, even a lone line carries some doubt');

  // ONE line read, only just over the mark: "none" is as plausible as it, so the doubt is near its largest
  const weak = [line(1180000)];
  const weakDrop = 1180000 - L.standing(weak[0], weak, withNone);
  const strongDrop = 2200000 - L.standing(strong[0], strong, withNone);
  assert.ok(weakDrop > strongDrop, 'a line that barely clears the mark loses more to doubt than one well clear of it');

  // the share never flatters a line: it can only ever take away
  for (const had of [strong, weak, [line(1500000), line(1400000)], [line(1500000), line(1499000), line(100000)]]) {
    const best = L.likeliest(had);
    assert.ok(L.standing(best, had, withNone) <= L.standing(best, had, by) + 1e-6, 'the share of "none" cannot raise a standing');
  }

  // and with the share off, nothing at all changes
  const had = [line(1500000), line(1400000)];
  assert.equal(L.standing(L.likeliest(had), had, by), L.standing(L.likeliest(had), had, { ...by, none: false }));
});
