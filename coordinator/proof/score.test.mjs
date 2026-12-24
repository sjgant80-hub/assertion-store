// The judge of the sealed test, held to small cases worked out by hand: what counts as right, what each way of doing it would have given, what the record does afterwards, and every bar on both of its sides.
import test from 'node:test';
import assert from 'node:assert/strict';
import S, { PACKS, DEEP, GEP, BARS, order, asked, filesOf, right, climbed, always, closed, touched, paid, tally, measure, ruling } from './score.mjs';
import { RULE } from '../ladder.mjs';
import { setOf } from '../desk.mjs';

const PAGES = [
  { where: 'Lease.txt, page 1', text: 'The Tenant shall pay the rent monthly.\nThe deposit is £500 and is\nheld by the agent.\nEither party may end this lease' },
  { where: 'Lease.txt, page 2', text: 'on two months’ notice.\nThe garden is kept tidy.\nThe garden is kept tidy.' },
  { where: 'Notes.csv, page 1', text: 'Item,Amount\nDeposit,£500\nRent,£900' },
];
const at = (quote, where) => ({ quote, where, label: 'paragraph 1', heading: null });
const RENT = at('The Tenant shall pay the rent monthly.', 'Lease.txt, page 1'), DEPOSIT = at('The deposit is £500 and is held by the agent.', 'Lease.txt, page 1'), NOTICE = at('on two months’ notice.', 'Lease.txt, page 2'), GARDEN = at('The garden is kept tidy.', 'Lease.txt, page 2'), ROW = at('Deposit,£500', 'Notes.csv, page 1');
const LINES = [RENT, DEPOSIT, NOTICE, GARDEN, ROW, RENT, DEPOSIT, NOTICE], yes = (line, score = 2e6) => ({ verdict: 'ANSWER', score, line }), nay = (line) => ({ verdict: 'REFUSE', score: -1e6, line });
const reads = (some) => Object.fromEntries(LINES.map((l, i) => [i, some[i] || nay(l)])), look = (first, more = {}) => ({ open: true, agree: false, h: 0.9, pick: LINES[first], order: [first, ...LINES.map((_, i) => i).filter((i) => i !== first)], near: [LINES[first], GARDEN], ...more });
const x = (q, file, line, must, way = 'their words', also) => ({ q, file, line, must, way, ...(also ? { also } : {}) });
const PACK = {
  name: 'records', pages: PAGES,
  answerable: [x('When is rent paid?', 'Lease.txt', 'The Tenant shall pay the rent monthly.', 'monthly'), x('How much is the deposit?', 'Lease.txt', 'The deposit is £500', '£500', 'short', [{ file: 'Notes.csv', line: 'Deposit,£500', must: '£500' }]), x('How long is the notice?', 'Lease.txt', 'Either party may end this lease on two months’ notice.', 'two months', 'other words'), x('Who tends the garden?', 'Lease.txt', 'The garden is kept tidy.', 'garden', 'other words')],
  unanswerable: [{ q: 'Is there a cat?', kind: 'absent', why: 'no cat' }, { q: 'Who insures it?', kind: 'near miss', why: 'no insurer' }],
  readings: { set: '', rows: [
    { q: 'When is rent paid?', look: look(0, { agree: true, h: 0.1 }), reads: reads({ 0: yes(RENT) }) },
    { q: 'How much is the deposit?', look: look(3), reads: reads({ 1: yes(DEPOSIT), 4: yes(ROW, 3e6) }) },
    { q: 'How long is the notice?', look: look(2), reads: reads({ 2: yes(NOTICE, 1e6) }) },
    { q: 'Who tends the garden?', look: look(0), reads: reads({ 1: yes(DEPOSIT) }) },
    { q: 'Is there a cat?', look: look(0), reads: reads({}) },
    { q: 'Who insures it?', look: look(1), reads: reads({ 6: yes(DEPOSIT, 5e5) }) },
  ] },
};
PACK.readings.set = await setOf(PAGES);
const row = (rows, q) => rows.find((r) => r.q === q);

test('the questions are asked in an order that says nothing of their answers', () => {
  assert.deepEqual(order(['b', 'a', 'c']), order(['c', 'b', 'a'])); assert.deepEqual(order(['b', 'a', 'c']), ['c', 'b', 'a']);     // 2e7d…, 3e23…, ca97…
  assert.equal(asked(PACK).length, 6); assert.deepEqual([...asked(PACK)].sort(), PACK.readings.rows.map((r) => r.q).sort()); assert.deepEqual(PACKS, ['records', 'matter', 'tender']); assert.equal(DEEP, 7); assert.deepEqual(GEP, { ...RULE, use: 'stream' });
});

test('a file is one piece, and its pages know their place in it', () => {
  const F = filesOf(PAGES), f = F.get('Lease.txt'); assert.deepEqual([...F.keys()], ['Lease.txt', 'Notes.csv']); assert.ok(f.text.includes('may end this lease on two months’ notice.'));
  const [a, b] = f.at.get('Lease.txt, page 2'); assert.ok(f.text.slice(a, b).startsWith('on two months’') && f.text.slice(a, b).endsWith('kept tidy.'));
});

test('right is the author’s own line, or part of it, holding the words that matter', () => {
  const F = filesOf(PAGES), [rent, deposit, notice, garden] = PACK.answerable;
  assert.ok(right(RENT, rent, F)); assert.ok(right(at('The Tenant shall pay the rent MONTHLY.'.replace('MONTHLY', 'monthly'), RENT.where), { ...rent, must: 'Monthly' }, F));
  assert.ok(right(DEPOSIT, deposit, F)); assert.ok(right(ROW, deposit, F), 'a second place the author named'); assert.ok(!right(ROW, { ...deposit, also: undefined }, F), 'the same words in a file that was not named');
  assert.ok(right(NOTICE, notice, F), 'a line that runs over the end of a page'); assert.ok(right(GARDEN, garden, F)); assert.ok(!right(RENT, garden, F));
  assert.ok(!right(at('Either party may end this lease', 'Lease.txt, page 1'), notice, F), 'the right line without the words that matter');
  assert.ok(!right(at('£500 and is', 'Lease.txt, page 1'), { file: 'Lease.txt', line: 'The deposit is', must: '£500' }, F), 'the words that matter, next to the line and not on it'); assert.ok(right(at('is £500 and is', 'Lease.txt, page 1'), { file: 'Lease.txt', line: 'The deposit is', must: '£500' }, F));
  assert.ok(right(at('Either party may end this lease', 'Lease.txt, page 1'), { ...notice, must: 'end this lease' }, F), 'the last words of a page');
  const row = { file: 'Notes.csv', line: 'Deposit,', must: '£500' }; assert.ok(!right(at('£500', ROW.where), row, F), 'words that begin where the line ends are not on it'); assert.ok(!right(at('Deposit,', ROW.where), { file: 'Notes.csv', line: '£500', must: 'Deposit' }, F), 'nor words that end where it begins');
  assert.ok(!right(at('The Tenant', 'Lease.txt, page 2'), { ...rent, must: 'Tenant' }, F), 'words that are not on the page it names'); assert.ok(!right(null, rent, F)); assert.ok(!right(at('x', 'Other.txt, page 1'), rent, F)); assert.ok(!right(at('', RENT.where), { ...rent, must: '' }, F));
});

test('the ladder over the readings', async () => {
  const rows = await climbed(PACK), pick = (q) => { const r = row(rows, q); return [r.by, r.stated, r.right, r.first, r.among, r.reads, r.way]; };
  assert.deepEqual(pick('When is rent paid?'), ['small', true, true, false, false, 0, 'their words']); assert.deepEqual(pick('How much is the deposit?'), ['deep', true, true, false, false, 3, 'short']);
  assert.deepEqual(pick('How long is the notice?'), ['person', false, false, true, true, 4, 'other words']); assert.deepEqual(pick('Who tends the garden?'), ['deep', true, false, false, false, 2, 'other words']);
  assert.deepEqual(pick('Is there a cat?'), ['person', false, false, false, false, 4, 'absent']); assert.deepEqual(pick('Who insures it?'), ['person', false, false, false, false, 4, 'near miss']);
  assert.deepEqual(rows.map((r) => r.q), asked(PACK)); assert.equal(row(rows, 'Is there a cat?').answerable, false);
  const second = { ...PACK, readings: { ...PACK.readings, rows: PACK.readings.rows.map((r) => (r.q === 'Who tends the garden?' ? { ...r, reads: reads({}) } : r)) } }, shown = row(await climbed(second), 'Who tends the garden?'); assert.deepEqual([shown.first, shown.among], [false, true], 'the right line is shown, and not first');
  await assert.rejects(climbed({ ...PACK, readings: { rows: PACK.readings.rows.slice(1) } }), /no readings for: When is rent paid/); await assert.rejects(climbed({ ...PACK, readings: { rows: PACK.readings.rows.map((r) => ({ ...r, reads: {} })) } }), /was not read/);
});

test('the way without a ladder: every question read, the best yes stated', () => {
  const rows = always(PACK), pick = (q) => { const r = row(rows, q); return [r.by, r.stated, r.right, r.reads, r.line && r.line.quote]; };
  assert.deepEqual(pick('When is rent paid?'), ['deep', true, true, 7, RENT.quote]); assert.deepEqual(pick('How much is the deposit?'), ['deep', true, true, 7, ROW.quote]); assert.deepEqual(pick('How long is the notice?'), ['deep', true, true, 7, NOTICE.quote]);
  assert.deepEqual(pick('Is there a cat?'), ['person', false, false, 7, null]); assert.deepEqual(pick('Who insures it?'), ['deep', true, false, 7, DEPOSIT.quote]); assert.equal(row(rows, 'Is there a cat?').first, false);
  assert.deepEqual(rows.map((r) => r.q), asked(PACK));
});

test('one letter of the quoted words is changed, and nothing else', () => {
  assert.equal(touched(PAGES[0].text, DEPOSIT.quote), PAGES[0].text.replace('The deposit', 'xhe deposit')); assert.equal(touched('a xyz b', 'xyz'), 'a yyz b'); assert.equal(touched('see (£5) now', '(£5)'), 'see (£x) now');
});

test('a kept answer comes back from the record, and not from a changed page', async () => {
  const rows = await climbed(PACK); assert.deepEqual(await paid(PACK, rows, setOf), { kept: 3, back: 3, same: 3, called: 0, changed: 3, stood: 0 });
  assert.deepEqual(await paid(PACK, rows, async () => PACK.readings.set), { kept: 3, back: 3, same: 3, called: 0, changed: 3, stood: 0 }, 'even when the mark of the pages is the same, the line no longer reads back');
  const lost = rows.map((r) => (r.by === 'small' ? { ...r, line: at('The Tenant shall pay nothing.', RENT.where) } : r)); assert.deepEqual(await paid({ ...PACK, pages: PAGES }, lost.filter((r) => r.by === 'deep'), setOf), { kept: 2, back: 2, same: 2, called: 0, changed: 2, stood: 0 });
  await assert.rejects(paid(PACK, lost, setOf));
  const twice = [{ q: 'When is rent paid?', stated: true, by: 'small', line: RENT }, { q: 'when is rent paid', stated: true, by: 'deep', line: DEPOSIT }]; assert.deepEqual(await paid(PACK, twice, setOf), { kept: 2, back: 2, same: 1, called: 0, changed: 2, stood: 0 }, 'a question kept twice comes back with the newest line, which is not the first one');
});

test('before the readers are open: the nearest lines by words alone', () => {
  assert.deepEqual(closed(PACK), { asked: 4, first: 4, among: 4 }); assert.deepEqual(closed({ ...PACK, answerable: [{ ...PACK.answerable[0], q: 'Who keeps the garden tidy, the tenant?' }, { ...PACK.answerable[0], q: 'xyzzy?' }] }), { asked: 2, first: 0, among: 1 }); assert.deepEqual(closed({ ...PACK, answerable: [] }), { asked: 0, first: 0, among: 0 });
});

const T = { requests: 5, elsewhere: 0, bodies: 0 };
test('everything counted once', async () => {
  const m = await measure([PACK], { records: PACK.readings }, T, setOf);
  assert.deepEqual(m.fixed, { asked: 6, stated: 3, right: 2, wrong: 1, person: 3, first: 1, among: 1, reads: 17, small: 1, deep: 2, unanswerable: 2, held: 2 }); assert.deepEqual([m.always.stated, m.always.right, m.always.wrong, m.always.reads, m.always.held], [5, 3, 2, 42, 1]);
  assert.deepEqual(Object.keys(m.byPack), ['records']); assert.deepEqual(m.byPack.records, m.fixed); assert.deepEqual(Object.keys(m.byWay), ['absent', 'near miss', 'other words', 'short', 'their words']); assert.deepEqual([m.byWay['other words'].asked, m.byWay['other words'].wrong], [2, 1]);
  assert.deepEqual(m.quotes, { lines: 15, lost: 0 }); assert.deepEqual(m.second, { asked: 6, same: 6, apart: [] }); assert.deepEqual(m.record.same, 3); assert.deepEqual(m.closed, closed(PACK)); assert.deepEqual((await measure([PACK, PACK], {}, T, setOf)).closed.asked, 8); assert.equal(m.traffic, T); assert.deepEqual(m.rule, RULE);
  assert.deepEqual(m.wrong, [{ pack: 'records', q: 'Who tends the garden?', by: 'deep', where: DEPOSIT.where, quote: DEPOSIT.quote, answerable: true }]); assert.ok(Array.isArray(m.moved));
  const other = { ...PACK.readings, rows: PACK.readings.rows.map((r) => (r.q === 'When is rent paid?' ? { ...r, look: { ...r.look, agree: false } } : r.q === 'Is there a cat?' ? { ...r, look: { ...r.look, near: [ROW] } } : r)) }, d = await measure([PACK], { records: other }, T, setOf);
  assert.deepEqual(d.second, { asked: 6, same: 5, apart: [{ pack: 'records', q: 'When is rent paid?', here: 'small', there: 'deep' }] }, 'who answered and with which line; what is shown to a person besides may differ');
  assert.deepEqual((await measure([PACK], {}, T, setOf)).second, { asked: 6, same: 0, apart: [] });
  const torn = { ...PACK, readings: { ...PACK.readings, rows: PACK.readings.rows.map((r) => (r.q === 'Is there a cat?' ? { ...r, look: { ...r.look, near: [at('a cat', 'Lease.txt, page 1')] } } : r)) } }; assert.equal((await measure([torn], {}, T, setOf)).quotes.lost, 1);
  const calm = { ...PACK, readings: { ...PACK.readings, rows: PACK.readings.rows.map((r) => (r.q === 'When is rent paid?' ? { ...r, look: { ...r.look, h: 0.81 } } : r)) } }, g = await measure([calm], {}, T, setOf); assert.deepEqual(g.moved, [{ pack: 'records', q: 'When is rent paid?', fixed: 'deep', gep: 'small', right: [true, true] }], 'a running baseline of 0.82 lets it through, a line at 0.8 does not');
});

test('every bar, on both of its sides', () => {
  const t = (o) => ({ asked: 150, stated: 100, right: 93, wrong: 7, person: 50, first: 4, among: 8, reads: 300, small: 60, deep: 40, unanswerable: 60, held: 54, ...o });
  const base = { fixed: t(), gep: t({ right: 96 }), always: t({ right: 100, wrong: 8, reads: 600 }), record: { kept: 100, back: 100, same: 100, called: 0, changed: 100, stood: 0 }, quotes: { lines: 400, lost: 0 }, second: { asked: 150, same: 147, apart: [] }, traffic: T, closed: { asked: 80, first: 40, among: 60 } };
  const red = (o) => ruling({ ...base, ...o }).filter((c) => !c.pass).map((c) => c.id); assert.deepEqual(red({}), []); assert.deepEqual(ruling(base).map((c) => c.id), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11']);
  assert.deepEqual(red({ fixed: t({ first: 3 }) }), ['C1']); assert.deepEqual(red({ fixed: t({ right: 92, first: 5 }) }), ['C2']); assert.deepEqual(red({ fixed: t({ wrong: 8 }), gep: t({ right: 96, wrong: 8 }) }), ['C2']); assert.deepEqual(red({ always: t({ right: 100, wrong: 8, reads: 599 }) }), ['C3']);
  assert.deepEqual(red({ quotes: { lines: 400, lost: 1 } }), ['C4']); assert.deepEqual(red({ quotes: { lines: 0, lost: 0 } }), ['C4']); assert.deepEqual(red({ fixed: t({ held: 53 }) }), ['C5']);
  for (const [k, id] of [['kept', 'C6'], ['same', 'C6'], ['changed', 'C7']]) assert.deepEqual(red({ record: { ...base.record, [k]: 99 } }), [id]); assert.deepEqual(red({ record: { ...base.record, called: 1 } }), ['C6']); assert.deepEqual(red({ record: { ...base.record, stood: 1 } }), ['C7']);
  assert.deepEqual(red({ second: { asked: 150, same: 146 } }), ['C8']); assert.deepEqual(red({ traffic: { ...T, elsewhere: 1 } }), ['C10']); assert.deepEqual(red({ traffic: { ...T, bodies: 1 } }), ['C10']); assert.deepEqual(red({ traffic: { ...T, requests: 0 } }), ['C10']);
  assert.deepEqual(red({ closed: { asked: 80, first: 40, among: 59 } }), ['C11']); assert.deepEqual(red({ closed: { asked: 0, first: 0, among: 0 } }), ['C11']);
  for (const [g, wins] of [[{ right: 95 }, false], [{ right: 96, wrong: 8 }, false], [{ right: 93, reads: 270 }, true], [{ right: 93, reads: 271 }, false], [{ right: 92, reads: 100 }, false]]) assert.deepEqual(red({ gep: t(g) }), wins ? [] : ['C9'], JSON.stringify(g));
  assert.deepEqual(red({ fixed: t({ stated: 0, right: 0, wrong: 0, first: 97 }), record: { ...base.record, kept: 0, same: 0, changed: 0 } }), ['C2', 'C9'], 'a rule that never speaks is not right');
  const says = Object.fromEntries(ruling(base).map((c) => [c.id, c])); assert.equal(says.C1.got, '93 stated and 4 shown first, against 100'); assert.equal(says.C2.got, '93 of 100 right (93.0%); 7 wrong against 8'); assert.equal(says.C2.bar, '93% right, and fewer wrong'); assert.equal(says.C3.got, '300 lines read against 600 (50.0%)'); assert.equal(says.C5.got, '54 of 60 (90.0%)');
  assert.deepEqual(BARS, { short: 3, right: 0.93, reads: 0.5, person: 0.9, same: 147, more: 3, fewer: 0.9, closed: 0.75 }); assert.equal(S.tally, tally); assert.deepEqual(tally([]).asked, 0);
});
