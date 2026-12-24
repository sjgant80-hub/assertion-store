// The ladder: which step settles a question, what is kept of it, and what comes back when it is asked again.
import test from 'node:test';
import assert from 'node:assert/strict';
import L, { RULE, keyOf, said, recall, onRecord, keep, waiting, settles, climb, sheet } from './ladder.mjs';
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
  const alone = { pages: 0, set: SET, kept: 3, text: (w) => ({ 'Backup.pdf, page 1': 'Backups are tested every quarter.' })[w] }, line = { quote: 'Backups are tested every quarter.', where: 'Backup.pdf, page 1' }, h = hands({ pick: line });
  const r = await climb({ question: 'Are backups tested?', book: EMPTY, files: alone, hands: h });
  assert.equal(r.by, 'small'); assert.deepEqual(r.path[0], { who: 'record', did: 'not asked before. The 3 lines it holds from other files are read too' });
  assert.equal((await climb({ question: 'Are backups tested?', book: EMPTY, files: { ...alone, kept: 1 }, hands: h })).path[0].did, 'not asked before. The line it holds from other files is read too');
  assert.equal((await climb({ question: 'Are backups tested?', book: EMPTY, files: { ...alone, kept: 0 }, hands: h })).path[0].did, 'not asked before');
  for (const [by, p, s] of [['small', 'was answered by the small reader, from the record alone', 'answer'], ['none', 'is not answered in the record alone, says Dana Price. The nearest line is', 'none'], ['waiting', 'waits for a person, after the record alone. The nearest line is', 'waiting']]) {
    const k = keep(EMPTY, { question: 'Are backups tested?', by, person: 'Dana Price', files: alone, line, product: 'Sovereign Law' }); assert.equal(k.ok, true, k.why); assert.equal(k.entry.claim.p, p); assert.deepEqual([said(k.entry).kind, said(k.entry).from, said(k.entry).set], [s, 'the record alone', '']);
    if (s === 'waiting') continue;
    const again = await climb({ question: 'are backups tested', book: k.book, files: alone, hands: h }); assert.equal(again.by, 'record'); assert.equal(again.kind, s); assert.equal(again.path[0].did, 'answered before; its files are not open to read it back against');
    assert.equal(recall(k.book, 'Are backups tested?', files()).why, 'answered before, but not from these files as they are now');
  }
});

test('the small reader settles only when everything points at one line and it is not torn', () => {
  assert.equal(settles({ agree: true, h: 0.8 }, RULE, null), true); assert.equal(settles({ agree: true, h: 0.81 }, RULE, null), false);
  assert.equal(settles({ agree: false, h: 0.1 }, RULE, null), false); assert.equal(settles({ agree: 'yes', h: 0.1 }, RULE, null), false); assert.equal(settles({ agree: true, h: NaN }, RULE, null), false);
  const stream = { ...RULE, use: 'stream' }, base = { n: 10, mean: 0.5, v: 0.01 };
  assert.equal(settles({ agree: true, h: 0.5 }, stream, base), true); assert.equal(settles({ agree: true, h: 0.51 }, stream, base), false);
  assert.equal(settles({ agree: true, h: 0.55 }, { ...stream, stream: { ...RULE.stream, k: 1 } }, base), true);
  assert.deepEqual([RULE.use, RULE.sure, RULE.clear, RULE.depth], ['fixed', 0.8, 1400000, 4]);
  assert.deepEqual(RULE.stream, { mean: 0.823, sd: 0.186, n: 10, k: 0, window: 40 });
});

const line = (id, base = NOTICE) => ({ ...base, id });
const LINES = [RENT, DEPOSIT, NOTICE, { quote: 'x one', where: 'A, page 1' }, { quote: 'x two', where: 'A, page 1' }, { quote: 'x three', where: 'A, page 1' }];
const hands = (look, reads = {}) => { const calls = []; return { calls, look: async (q) => { calls.push(`look ${q}`); return { open: true, pick: LINES[0], agree: true, h: 0.5, order: [0, 1, 2, 3, 4, 5], near: [LINES[0], LINES[1], LINES[2], LINES[3]], ...look }; }, read: async (q, id) => { calls.push(`read ${id}`); return { verdict: 'REFUSE', score: -1, line: LINES[id], ...(reads[id] || {}) }; } }; };
const go = async (h, more = {}) => { const seen = [], r = await climb({ question: ' Who  pays the rent? ', book: EMPTY, files: files(), hands: h, onStep: (path, doing) => seen.push([path.map((x) => x.who).join('>'), doing]), ...more }); return { ...r, seen, calls: h ? h.calls : [] }; };
const yes = (score) => ({ verdict: 'ANSWER', score });

test('step 1: the record answers and no reader is touched', async () => {
  const h = hands(), r = await go(h, { book: kept(EMPTY, 'Who pays the rent?', 'deep', RENT) });
  assert.equal(r.by, 'record'); assert.equal(r.kind, 'answer'); assert.deepEqual(r.line, RENT); assert.equal(r.reads, 0); assert.deepEqual(h.calls, []); assert.equal(r.entry.claim.o, RENT.quote); assert.equal(r.question, 'Who pays the rent?');
  assert.deepEqual(r.path, [{ who: 'record', did: r.why }]); assert.deepEqual(r.seen, [['', 'record'], ['record', null]]);
  const none = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'none', NOTICE) });
  assert.equal(none.by, 'record'); assert.equal(none.kind, 'none');
});

test('step 2: the small reader settles a plain one; words alone never do', async () => {
  const r = await go(hands());
  assert.equal(r.by, 'small'); assert.equal(r.kind, 'answer'); assert.deepEqual(r.line, RENT); assert.equal(r.reads, 0); assert.deepEqual(r.calls, ['look Who pays the rent?']); assert.equal(r.entry, null); assert.equal(r.near.length, 4);
  assert.deepEqual(r.path, [{ who: 'record', did: 'not asked before' }, { who: 'small', did: 'words and meaning agree on one line' }]);
  assert.deepEqual(r.seen, [['', 'record'], ['record', 'small'], ['record>small', null]]);
  const shut = await go(hands({ open: false }));
  assert.equal(shut.by, 'person'); assert.equal(shut.kind, 'ask'); assert.equal(shut.why, 'the readers are not open'); assert.equal(shut.line, null); assert.deepEqual(shut.near, [RENT, DEPOSIT, NOTICE]);
  assert.deepEqual(shut.path.map((x) => `${x.who}: ${x.did}`), ['record: not asked before', 'small: looked by words alone: the readers are not open', 'person: the readers are not open']);
});

test('step 3: the deeper reader stops at the first clear yes', async () => {
  const torn = { h: 0.95 }, r = await go(hands(torn, { 0: yes(900000), 1: yes(1400001), 2: yes(9000000) }));
  assert.equal(r.by, 'deep'); assert.deepEqual(r.line, DEPOSIT); assert.equal(r.reads, 2); assert.deepEqual(r.calls, ['look Who pays the rent?', 'read 0', 'read 1']);
  assert.deepEqual(r.path.map((x) => x.did), ['not asked before', 'too close to call between the nearest lines', 'read 2 lines and found a clear answer']);
  assert.deepEqual(r.seen, [['', 'record'], ['record', 'small'], ['record>small', 'deep'], ['record>small', 'deep'], ['record>small>deep', null]]);
  const one = await go(hands({ agree: false }, { 0: yes(2000000) }));
  assert.equal(one.path[1].did, 'words and meaning point at different lines'); assert.equal(one.path[2].did, 'read 1 line and found a clear answer');
});

test('step 4: what is not clear goes to a person, with the likeliest line first', async () => {
  const torn = { h: 0.95 }, weak = await go(hands(torn, { 1: yes(1400000), 2: yes(300000), 4: yes(9000000) }));
  assert.equal(weak.by, 'person'); assert.equal(weak.kind, 'ask'); assert.deepEqual(weak.line, DEPOSIT); assert.equal(weak.reads, 4); assert.equal(weak.why, 'the likeliest line is not clear enough to state');
  assert.deepEqual(weak.near, [RENT, NOTICE, LINES[3]]); assert.equal(weak.path[2].did, 'read 4 lines and found a likely one, not a clear one');
  assert.deepEqual((await go(hands(torn, { 1: yes(300000), 3: yes(300000) }))).line, DEPOSIT);        // of two alike, the likelier one
  const none = await go(hands(torn, { 0: { verdict: 'ABSTAIN', score: 9000000 }, 1: { ...yes(9000000), line: null } }));
  assert.equal(none.by, 'person'); assert.equal(none.line, null); assert.equal(none.why, 'no line it read answers the question'); assert.equal(none.path[2].did, 'read 4 lines and none of them answers it'); assert.deepEqual(none.near, [RENT, DEPOSIT, NOTICE]);
  const shut = await go(null, { files: null, hands: null });
  assert.equal(shut.why, 'there is nothing open to read'); assert.equal(shut.by, 'person');
  const blank = await go(hands(), { question: ' ?' });
  assert.equal(blank.why, 'there is no question'); assert.deepEqual(blank.calls, []); assert.deepEqual(blank.path, [{ who: 'person', did: 'there is no question' }]);
});

test('an answer already kept is never replaced quietly', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'person', DEPOSIT, { files: files({ set: OTHER }) });
  const r = await go(hands(), { book: before });
  assert.equal(r.by, 'person'); assert.equal(r.why, 'it was answered before with another line, so a person decides'); assert.deepEqual(r.line, RENT); assert.deepEqual(r.near[0], { ...DEPOSIT, label: 'answered before by Dana Price' }); assert.equal(r.near.length, 3);
  assert.equal(r.path[0].did, 'answered before, but not from these files as they are now');
  const deep = await go(hands({ agree: false }, { 0: yes(2000000) }), { book: before });
  assert.equal(deep.by, 'person'); assert.deepEqual(deep.line, RENT);
  const agrees = await go(hands({ pick: { ...DEPOSIT, quote: 'The deposit is £500' } }), { book: before });       // the same line, a little less of it
  assert.equal(agrees.by, 'small');
  const more = await go(hands({ pick: { ...DEPOSIT, quote: `${RENT.quote} ${DEPOSIT.quote}` } }), { book: before });
  assert.equal(more.by, 'small');
  const elsewhere = await go(hands({ pick: { ...DEPOSIT, where: 'Lease.pdf, page 2', quote: 'The deposit is £500' } }), { book: before });
  assert.equal(elsewhere.by, 'person');
  const named = await go(hands({ pick: { ...DEPOSIT, where: 'files/Lease.pdf, page 1' } }), { book: before });               // another tool names the page its own way: the words are the same
  assert.equal(named.by, 'small');
});

test('an answer whose words the files no longer hold is not offered again, and what is read now is for a person', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'deep', DEPOSIT, { files: files({ set: OTHER }) }), now = files({ text: (w) => (PAGES[w] || '').replace('£500', '£600') }), at600 = { ...DEPOSIT, quote: 'The deposit is £600 and is held by the agent.' };
  assert.deepEqual(L.earlier(before.entries[0], now.text), { line: { ...DEPOSIT, label: 'answered before by the deeper reader' }, who: 'the deeper reader', is: 'gone' }); assert.equal(L.earlier(before.entries[0], () => undefined).is, 'gone');
  const r = await go(hands({ pick: at600 }), { book: before, files: now }); assert.equal(r.by, 'person'); assert.equal(r.why, 'it was answered before with words these files no longer hold, so a person decides'); assert.deepEqual(r.line, at600);
  assert.ok(r.near.length > 0 && !r.near.some((x) => x.label === 'answered before by the deeper reader'));
  const moved = await go(hands({ pick: { ...DEPOSIT, where: 'Lease.pdf, page 2' } }), { book: before, files: files({ text: (w) => (w === 'Lease.pdf, page 2' ? PAGES['Lease.pdf, page 1'] : '') }) }); assert.equal(moved.by, 'small', 'the same words on another page are the same answer');
});

test('when a person said the files do not answer it, no reader overrules them, whatever line it finds', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'none', RENT, { files: files({ set: OTHER }) }), was = L.earlier(before.entries[0], files().text); assert.deepEqual([was.is, was.who], ['none', 'Dana Price']);
  for (const pick of [RENT, DEPOSIT]) { const r = await go(hands({ pick }), { book: before }); assert.equal(r.by, 'person'); assert.equal(r.why, 'Dana Price said the files do not answer it, so a person decides'); assert.deepEqual(r.line, pick); assert.ok(!r.near.some((x) => /^answered before/.test(x.label))); }
  const again = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'none', RENT), again: true }); assert.equal(again.by, 'person'); assert.equal(again.path.at(-1).did, 'Dana Price said the files do not answer it, so a person decides');
  assert.equal(L.against(null, RENT), ''); assert.equal(L.earlier(null, files().text), null); assert.equal(L.earlier({ claim: { p: 'was proved' } }, files().text), null);
});

test('an earlier answer that still reads the same is the first thing a person is shown, once', async () => {
  const before = kept(EMPTY, 'Who pays the rent?', 'person', NOTICE, { files: files({ set: OTHER }) }), mine = { ...NOTICE, label: 'answered before by Dana Price' };
  const nothing = await go(hands({ agree: false }), { book: before }); assert.equal(nothing.kind, 'ask'); assert.deepEqual(nothing.near[0], mine); assert.equal(nothing.near.filter((x) => x.quote === NOTICE.quote).length, 1); assert.equal(nothing.near.length, 3);
  const shut = await go(hands({ open: false }), { book: before }); assert.equal(shut.why, 'the readers are not open'); assert.deepEqual(shut.near[0], mine);
  const stopped = await go({ calls: [], look: async () => { throw new Error('out of memory'); } }, { book: before }); assert.deepEqual(stopped.near, [mine]);
});

test('asked again, the files are read though the record holds an answer, and the two are held side by side', async () => {
  const book = kept(EMPTY, 'Who pays the rent?', 'person', DEPOSIT), r = await go(hands(), { book, again: true });
  assert.equal(r.path[0].did, 'answered before, and asked again'); assert.equal(r.by, 'person'); assert.deepEqual(r.line, RENT); assert.deepEqual(r.near[0], { ...DEPOSIT, label: 'answered before by Dana Price' });
  const same = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'small', RENT), again: true }); assert.equal(same.by, 'small'); assert.equal(same.calls.length, 1);
  assert.equal((await go(hands(), { again: true })).path[0].did, 'not asked before');
});

test('a reader that stops hands the question to a person, and nothing throws', async () => {
  const r = await go({ calls: [], look: async () => { throw new Error('out of memory'); } });
  assert.equal(r.by, 'person'); assert.equal(r.why, 'the readers stopped: out of memory'); assert.equal(r.line, null);
  assert.equal((await go({ calls: [], look: async () => { throw 'gone'; } })).why, 'the readers stopped: gone');
  assert.equal((await go({ calls: [], look: async () => { throw null; } })).why, 'the readers stopped: null');
  assert.equal((await climb()).by, 'person'); assert.equal((await climb({ question: 'Who?' })).why, 'there is nothing open to read');
});

test('the same question, pages and readers take the same path every time, and the running baseline moves on', async () => {
  const a = await go(hands({ h: 0.95 }, { 2: yes(2000000) })), b = await go(hands({ h: 0.95 }, { 2: yes(2000000) }));
  assert.deepEqual(a, b);
  assert.equal(a.base.n, 11); assert.ok(Math.abs(a.base.mean - (0.823 + (0.95 - 0.823) / 11)) < 1e-12);
  const next = await go(hands({ h: 0.2 }), { base: a.base }); assert.equal(next.base.n, 12);
  const hit = await go(hands(), { book: kept(EMPTY, 'Who pays the rent?', 'deep', RENT), base: a.base }); assert.deepEqual(hit.base, a.base);       // the record answered: no reader looked, nothing to learn
  const stream = { ...RULE, use: 'stream' }, low = await go(hands({ h: 0.6 }), { rule: stream, base: { n: 40, mean: 0.5, v: 0 } });
  assert.equal(low.by, 'person'); assert.equal((await go(hands({ h: 0.5 }), { rule: stream, base: { n: 40, mean: 0.5, v: 0 } })).by, 'small');
  assert.equal((await go(hands({ h: 0.9 }), { rule: { ...RULE, stream: { ...RULE.stream, window: 5 } }, base: { n: 40, mean: 0.5, v: 0 } })).base.n, 5);
});

test('the answers leave as a table, and a cell is never run as a formula', () => {
  assert.equal(sheet([{ question: 'Who pays, and when?', answer: 'The "Tenant"\nmonthly', where: 'Lease.pdf, page 1', who: 'the small reader' }]), 'Question,Answer,File and page,Answered by\r\n"Who pays, and when?","The ""Tenant""\nmonthly","Lease.pdf, page 1",the small reader\r\n');
  for (const c of ['=', '+', '-', '@', '\t']) assert.equal(sheet([{ question: `${c}1`, answer: `a${c}`, where: null, who: undefined }]).split('\r\n')[1], `'${c}1,a${c},,`);
  assert.equal(sheet(null), 'Question,Answer,File and page,Answered by\r\n');
});

test('the default export is the whole of it', () => { assert.deepEqual(Object.keys(L), ['RULE', 'keyOf', 'said', 'recall', 'onRecord', 'asLine', 'lineOf', 'keep', 'waiting', 'settles', 'same', 'earlier', 'against', 'climb', 'sheet']); assert.equal(line(3).id, 3); });
