// The judge of the third sealed test, held to small cases worked out by hand: what counts as right, what each way of doing it would have given, which rule is left in charge, what the record does afterwards, and every bar on both of its sides.
import test from 'node:test';
import assert from 'node:assert/strict';
import S, { PACKS, DEEP, BARS, order, asked, filesOf, right, climbed, always, closed, touched, paid, tally, worth, winner, measure, ruling } from './score.mjs';
import { kept, toRead, slim } from './reread.mjs';
import { sentence, file } from './words.mjs';
import { RULE } from '../ladder.mjs';
import { openFiles, look as lookAt } from '../reading.mjs';
import { setOf } from '../desk.mjs';

const PAGES = [
  { where: 'Lease.txt, page 1', text: 'The Tenant shall pay the rent monthly.\nThe deposit is £500 and is\nheld by the agent.\nEither party may end this lease' },
  { where: 'Lease.txt, page 2', text: 'on two months’ notice.\nThe garden is kept tidy.\nThe garden is kept tidy.' },
  { where: 'Notes.csv, page 1', text: 'Item,Amount\nDeposit,£500\nRent,£900' },
];
const at = (quote, where) => ({ quote, where, label: 'paragraph 1', heading: null });
const RENT = at('The Tenant shall pay the rent monthly.', 'Lease.txt, page 1'), DEPOSIT = at('The deposit is £500 and is held by the agent.', 'Lease.txt, page 1'), NOTICE = at('on two months’ notice.', 'Lease.txt, page 2'), GARDEN = at('The garden is kept tidy.', 'Lease.txt, page 2'), ROW = at('Deposit,£500', 'Notes.csv, page 1');
const LINES = [RENT, DEPOSIT, NOTICE, GARDEN, ROW, RENT, DEPOSIT, NOTICE], yes = (line, score = 2e6) => ({ verdict: 'ANSWER', score, line }), nay = (line) => ({ verdict: 'REFUSE', score: -1e6, line });
const reads = (some) => Object.fromEntries(LINES.map((l, i) => [i, some[i] || nay(l)]));
const look = (first, agree = 0) => { const ids = [first, ...LINES.map((_, i) => i).filter((i) => i !== first)]; return { open: true, asks: null, lines: LINES.length, read: ids.map((id) => ({ id, agree: id === first ? agree : 0, line: LINES[id] })), order: ids, near: [LINES[first], GARDEN] }; };
const x = (q, file, line, must, way = 'their words', also) => ({ q, file, line, must, way, ...(also ? { also } : {}) });
const PACK = {
  name: 'records', pages: PAGES,
  answerable: [x('When is rent paid?', 'Lease.txt', 'The Tenant shall pay the rent monthly.', 'monthly'), x('How much is the deposit?', 'Lease.txt', 'The deposit is £500', '£500', 'short', [{ file: 'Notes.csv', line: 'Deposit,£500', must: '£500' }]), x('How long is the notice?', 'Lease.txt', 'Either party may end this lease on two months’ notice.', 'two months', 'other words'), x('Who tends the garden?', 'Lease.txt', 'The garden is kept tidy.', 'garden', 'other words')],
  unanswerable: [{ q: 'Is there a cat?', kind: 'absent', why: 'no cat' }, { q: 'Who insures it?', kind: 'near miss', why: 'no insurer' }],
  readings: { set: '', rows: [
    { q: 'When is rent paid?', look: look(0, 1), reads: reads({ 0: yes(RENT) }) },
    { q: 'How much is the deposit?', look: look(3), reads: reads({ 1: yes(DEPOSIT), 4: yes(ROW, 3e6) }) },
    { q: 'How long is the notice?', look: look(2), reads: reads({ 2: yes(NOTICE, 1e6) }) },
    { q: 'Who tends the garden?', look: look(0), reads: reads({ 1: yes(DEPOSIT) }) },
    { q: 'Is there a cat?', look: look(0), reads: reads({}) },
    { q: 'Who insures it?', look: look(1), reads: reads({ 6: yes(DEPOSIT, 5e5) }) },
  ] },
};
PACK.readings.set = await setOf(PAGES);
// two rules these cases are worked out by hand with; that the coordinator's own is used when none is given has a test of its own
const TWO = { v: 'by hand', depth: 4, entropy: { agree: 1000000, doubt: 2400000, line: 1750000, sure: 2600000 }, fixed: { agree: 0, doubt: 0, line: 1400000, sure: 1400000 } }, up = (pack, use) => climbed(pack, use, TWO), count = (packs, second, before, traffic = T) => measure(packs, second, traffic, setOf, before, TWO);
const row = (rows, q) => rows.find((r) => r.q === q), other = (q, more) => ({ ...PACK, readings: { ...PACK.readings, rows: PACK.readings.rows.map((r) => (r.q === q ? { ...r, ...more } : r)) } });
const CAT = 'Is there a cat?', RENTQ = 'When is rent paid?', PARTED = other(CAT, { reads: reads({ 0: yes(RENT, 1.5e6) }) });     // a likely line that nothing else speaks for: the fixed rule states it, the entropy rule does not

test('the questions are asked in an order that says nothing of their answers', () => {
  assert.deepEqual(order(['b', 'a', 'c']), order(['c', 'b', 'a'])); assert.deepEqual(order(['b', 'a', 'c']), ['c', 'b', 'a']);     // 2e7d…, 3e23…, ca97…
  assert.equal(asked(PACK).length, 6); assert.deepEqual([...asked(PACK)].sort(), PACK.readings.rows.map((r) => r.q).sort()); assert.deepEqual(PACKS, ['records', 'matter', 'tender', 'bundle', 'security', 'estate']); assert.equal(DEEP, 7);
});

test('a file is one piece, and its pages know their place in it', () => {
  const F = filesOf(PAGES), f = F.get('Lease.txt'); assert.deepEqual([...F.keys()], ['Lease.txt', 'Notes.csv']); assert.ok(f.text.includes('may end this lease on two months’ notice.'));
  const [a, b] = f.at.get('Lease.txt, page 2'); assert.ok(f.text.slice(a, b).startsWith('on two months’') && f.text.slice(a, b).endsWith('kept tidy.'));
});

test('right is the author’s own line, or part of it, holding the words that matter', () => {
  const F = filesOf(PAGES), [rent, deposit, notice, garden] = PACK.answerable;
  assert.ok(right(RENT, rent, F)); assert.ok(right(RENT, { ...rent, must: 'Monthly' }, F));
  assert.ok(right(DEPOSIT, deposit, F)); assert.ok(right(ROW, deposit, F), 'a second place the author named'); assert.ok(!right(ROW, { ...deposit, also: undefined }, F), 'the same words in a file that was not named');
  assert.ok(right(NOTICE, notice, F), 'a line that runs over the end of a page'); assert.ok(right(GARDEN, garden, F)); assert.ok(!right(RENT, garden, F));
  assert.ok(!right(at('Either party may end this lease', 'Lease.txt, page 1'), notice, F), 'the right line without the words that matter');
  assert.ok(!right(at('£500 and is', 'Lease.txt, page 1'), { file: 'Lease.txt', line: 'The deposit is', must: '£500' }, F), 'the words that matter, next to the line and not on it'); assert.ok(right(at('is £500 and is', 'Lease.txt, page 1'), { file: 'Lease.txt', line: 'The deposit is', must: '£500' }, F));
  assert.ok(right(at('Either party may end this lease', 'Lease.txt, page 1'), { ...notice, must: 'end this lease' }, F), 'the last words of a page');
  const cell = { file: 'Notes.csv', line: 'Deposit,', must: '£500' }; assert.ok(!right(at('£500', ROW.where), cell, F), 'words that begin where the line ends are not on it'); assert.ok(!right(at('Deposit,', ROW.where), { file: 'Notes.csv', line: '£500', must: 'Deposit' }, F), 'nor words that end where it begins');
  assert.ok(!right(at('The Tenant', 'Lease.txt, page 2'), { ...rent, must: 'Tenant' }, F), 'words that are not on the page it names'); assert.ok(!right(null, rent, F)); assert.ok(!right(at('x', 'Other.txt, page 1'), rent, F)); assert.ok(!right(at('', RENT.where), { ...rent, must: '' }, F));
});

test('the ladder over the readings, by each of the two rules', async () => {
  const pick = (rows, q) => { const r = row(rows, q); return [r.by, r.stated, r.right, r.first, r.among, r.reads, r.way]; }, E = await up(PACK, 'entropy'), F = await up(PACK, 'fixed');
  assert.deepEqual(pick(E, RENTQ), ['deep', true, true, false, false, 1, 'their words'], 'it stands far enough ahead to stop at'); assert.deepEqual(pick(F, RENTQ), ['deep', true, true, false, false, 1, 'their words']);
  assert.deepEqual(pick(E, 'How much is the deposit?'), ['deep', true, true, false, false, 4, 'short']); assert.deepEqual(pick(F, 'How much is the deposit?'), ['deep', true, true, false, false, 3, 'short']);
  for (const rows of [E, F]) { assert.deepEqual(pick(rows, 'How long is the notice?'), ['person', false, false, true, true, 4, 'other words']); assert.deepEqual(pick(rows, CAT), ['person', false, false, false, false, 4, 'absent']); assert.deepEqual(pick(rows, 'Who insures it?'), ['person', false, false, false, false, 4, 'near miss']); assert.deepEqual(rows.map((r) => r.q), asked(PACK)); }
  assert.deepEqual(pick(E, 'Who tends the garden?'), ['deep', true, false, false, false, 4, 'other words'], 'the entropy rule reads on while a yes is only clear'); assert.deepEqual(pick(F, 'Who tends the garden?'), ['deep', true, false, false, false, 2, 'other words'], 'the fixed rule stops at the first clear yes'); assert.deepEqual([row(E, CAT).answerable, row(E, RENTQ).answerable], [false, true]);
  assert.deepEqual([row(await up(PARTED, 'entropy'), CAT).by, row(await up(PARTED, 'fixed'), CAT).by], ['person', 'deep']);
  const lifted = other(RENTQ, { reads: reads({ 0: yes(RENT, 1.2e6) }) }); assert.deepEqual([row(await up(lifted, 'entropy'), RENTQ).by, row(await up(lifted, 'fixed'), RENTQ).by], ['deep', 'person'], 'a weaker yes that words, meaning and the small reader’s own choice all speak for');
  const shown = row(await up(other('Who tends the garden?', { look: look(3), reads: reads({ 0: yes(RENT, 1e6) }) }), 'entropy'), 'Who tends the garden?'); assert.deepEqual([shown.stated, shown.first, shown.among], [false, false, true], 'the right line is shown, and not first');
  await assert.rejects(up({ ...PACK, readings: { rows: PACK.readings.rows.slice(1) } }, 'fixed'), /no readings for: When is rent paid/); await assert.rejects(up({ ...PACK, readings: { rows: PACK.readings.rows.map((r) => ({ ...r, reads: {} })) } }, 'fixed'), /was not read/);
});

test('the way without a ladder: every question read, the best yes stated', () => {
  const rows = always(PACK), pick = (q) => { const r = row(rows, q); return [r.by, r.stated, r.right, r.reads, r.line && r.line.quote]; };
  assert.deepEqual(pick(RENTQ), ['deep', true, true, 7, RENT.quote]); assert.deepEqual(pick('How much is the deposit?'), ['deep', true, true, 7, ROW.quote]); assert.deepEqual(pick('How long is the notice?'), ['deep', true, true, 7, NOTICE.quote]);
  assert.deepEqual(pick(CAT), ['person', false, false, 7, null]); assert.deepEqual(pick('Who insures it?'), ['deep', true, false, 7, DEPOSIT.quote]); assert.equal(row(rows, CAT).first, false);
  assert.deepEqual(rows.map((r) => r.q), asked(PACK));
});

test('one letter of the quoted words is changed, and nothing else', () => {
  assert.equal(touched(PAGES[0].text, DEPOSIT.quote), PAGES[0].text.replace('The deposit', 'xhe deposit')); assert.equal(touched('a xyz b', 'xyz'), 'a yyz b'); assert.equal(touched('see (£5) now', '(£5)'), 'see (£x) now');
});

test('a kept answer comes back from the record, and not from a changed page', async () => {
  const rows = await up(PACK, 'entropy'), all = { kept: 3, back: 3, same: 3, called: 0, changed: 3, stood: 0 }; assert.deepEqual(await paid(PACK, rows, setOf), all);
  assert.deepEqual(await paid(PACK, rows, async () => PACK.readings.set), all, 'even when the mark of the pages is the same, the line no longer reads back');
  await assert.rejects(paid(PACK, rows.map((r) => (r.q === RENTQ ? { ...r, line: at('The Tenant shall pay nothing.', RENT.where) } : r)), setOf));
  const twice = [{ q: RENTQ, stated: true, by: 'deep', line: RENT }, { q: 'when is rent paid', stated: true, by: 'deep', line: DEPOSIT }]; assert.deepEqual(await paid(PACK, twice, setOf), { kept: 2, back: 2, same: 1, called: 0, changed: 2, stood: 0 }, 'a question kept twice comes back with the newest line, which is not the first one');
  const lost = [{ q: RENTQ, stated: true, by: 'deep', line: RENT }], none = { ...PACK, readings: { ...PACK.readings, set: 'another set' } }; assert.deepEqual(await paid(none, lost, async () => ''), { kept: 1, back: 0, same: 0, called: 1, changed: 1, stood: 0 }, 'an answer that does not come back from the record is asked of a reader, and that is counted');
});

test('before the readers are open: the nearest lines by words alone', () => {
  assert.deepEqual(closed(PACK), { asked: 4, first: 4, among: 4 }); assert.deepEqual(closed({ ...PACK, answerable: [{ ...PACK.answerable[0], q: 'Who keeps the garden tidy, the tenant?' }, { ...PACK.answerable[0], q: 'xyzzy?' }] }), { asked: 2, first: 0, among: 1 }); assert.deepEqual(closed({ ...PACK, answerable: [] }), { asked: 0, first: 0, among: 0 });
});

test('which rule is in charge: a wrong answer costs five right ones, and a tie leaves the fixed one', () => {
  const t = (r, w) => ({ right: r, wrong: w }); assert.equal(worth(t(50, 3)), 35); assert.equal(worth(t(0, 0)), 0);
  assert.equal(winner(t(50, 3), t(45, 3)), 'entropy'); assert.equal(winner(t(49, 3), t(45, 3)), 'fixed'); assert.equal(winner(t(45, 3), t(45, 3)), 'fixed'); assert.equal(winner(t(45, 2), t(45, 3)), 'entropy'); assert.equal(winner(t(40, 3), t(45, 3)), 'fixed'); assert.equal(winner(t(46, 3), t(50, 4)), 'fixed');
});

const T = { requests: 5, elsewhere: 0, bodies: 0 }, old = (...packs) => ({ rule: { ...TWO, use: 'fixed' }, readings: Object.fromEntries(packs.map((p) => [p.name, p.readings])) });
test('everything counted once', async () => {
  const m = await count([PACK], { records: PACK.readings }, old(PACK)), { v, depth, entropy, fixed } = TWO;
  assert.equal(m.inCharge, 'fixed'); assert.deepEqual(m.fixed, { asked: 6, stated: 3, right: 2, wrong: 1, person: 3, first: 1, among: 1, reads: 18, unanswerable: 2, held: 2 }); assert.deepEqual(m.entropy, { ...m.fixed, reads: 21 }); assert.deepEqual([m.always.stated, m.always.right, m.always.wrong, m.always.reads, m.always.held], [5, 3, 2, 42, 1]);
  assert.deepEqual(m.rules, { v, depth, entropy, fixed }); assert.equal(m.v, 'coordinator-proof/3'); assert.equal(m.traffic, T); assert.deepEqual(m.moved, []);
  assert.deepEqual(Object.keys(m.byPack), ['records']); assert.deepEqual(m.byPack.records, m.fixed); assert.deepEqual(Object.keys(m.byWay), ['absent', 'near miss', 'other words', 'short', 'their words']); assert.deepEqual([m.byWay['other words'].asked, m.byWay['other words'].wrong], [2, 1]);
  assert.deepEqual(m.quotes, { lines: 21, lost: 0 }); assert.deepEqual(m.second, { asked: 6, same: 6, apart: [] }); assert.deepEqual(m.record, { kept: 3, back: 3, same: 3, called: 0, changed: 3, stood: 0 }); assert.deepEqual(m.closed, closed(PACK));
  assert.deepEqual(m.wrong, [{ pack: 'records', q: 'Who tends the garden?', where: DEPOSIT.where, quote: DEPOSIT.quote, answerable: true }]);
  const two = await count([PACK, { ...PACK, name: 'matter' }], { matter: PACK.readings }, old(PACK, { ...PACK, name: 'matter' })); assert.deepEqual([two.closed.asked, two.fixed.asked, two.entropy.asked, two.always.asked, two.record.kept, two.quotes.lines], [8, 12, 12, 12, 6, 42]); assert.deepEqual(two.second, { asked: 12, same: 6, apart: [] }, 'a pack that was not read twice does not count as the same'); assert.deepEqual(Object.keys(two.byPack), ['matter', 'records']);
});

test('the coordinator’s own rule is the one judged when none is given', async () => {
  const { v, depth, entropy, fixed } = RULE, m = await measure([PACK], {}, T, setOf, old(PACK)); assert.deepEqual(m.rules, { v, depth, entropy, fixed }); for (const use of ['entropy', 'fixed']) assert.deepEqual(await climbed(PACK, use), await climbed(PACK, use, RULE));
});

test('what is counted is what the rule in charge does, and where the two part is on file', async () => {
  const m = await count([PARTED], { records: PARTED.readings }, old(PARTED)); assert.equal(m.inCharge, 'entropy'); assert.deepEqual([m.entropy.wrong, m.fixed.wrong, m.entropy.held, m.fixed.held], [1, 2, 2, 1]);
  assert.deepEqual(m.moved, [{ pack: 'records', q: CAT, entropy: 'a person', fixed: 'wrong' }]); assert.deepEqual(m.byPack.records, m.entropy); assert.equal(m.record.kept, 3); assert.equal(m.wrong.length, 1);
  const lifted = other(RENTQ, { reads: reads({ 0: yes(RENT, 1.2e6) }) }), n = await count([lifted], {}, old(lifted)); assert.equal(n.inCharge, 'fixed'); assert.deepEqual(n.moved, [{ pack: 'records', q: RENTQ, fixed: 'a person', entropy: 'right' }]); assert.deepEqual(n.second, { asked: 6, same: 0, apart: [] });
});

test('the reader of the round before: the same questions, its own readings and its own rule', async () => {
  const same = await count([PACK], {}, old(PACK)); assert.deepEqual(same.before, same.fixed);
  const quiet = { ...PACK, readings: other(RENTQ, { reads: reads({ 0: yes(RENT, 1.2e6) }) }).readings }, was = await count([PACK], {}, old(quiet)); assert.deepEqual([was.before.right, was.before.asked, was.fixed.right], [was.fixed.right - 1, 6, 2]);
  const low = old(quiet), kinder = await count([PACK], {}, { ...low, rule: { ...low.rule, fixed: { ...low.rule.fixed, line: 1.1e6 } } }); assert.equal(kinder.before.right, 2, 'its own line, not the one in charge now');
});

test('the second runtime: the same step with the same line, or it is named', async () => {
  const against = async (q, more) => (await count([PACK], { records: other(q, more).readings }, old(PACK))).second;
  assert.deepEqual(await against(RENTQ, { reads: reads({ 0: yes(RENT, 1.3e6) }) }), { asked: 6, same: 5, apart: [{ pack: 'records', q: RENTQ, here: 'deep', there: 'person' }] });
  assert.deepEqual(await against(RENTQ, { reads: reads({ 0: yes(DEPOSIT) }) }), { asked: 6, same: 5, apart: [{ pack: 'records', q: RENTQ, here: 'deep', there: 'deep' }] }, 'another line is not the same answer'); assert.equal((await against(CAT, { look: look(4) })).same, 6, 'what is shown to a person besides may differ');
});

test('a line that is not on its page is counted as lost, stated or shown', async () => {
  const false1 = at('a cat', 'Lease.txt, page 1'), l = look(0), shown = other(CAT, { look: { ...l, read: l.read.map((r) => (r.id === 0 ? { ...r, line: false1 } : r)) }, reads: reads({ 0: nay(false1) }) }); assert.equal((await count([shown], {}, old(shown))).quotes.lost, 1);
});

test('every bar, on both of its sides', () => {
  const t = (o) => ({ asked: 300, stated: 100, right: 93, wrong: 7, person: 200, first: 40, among: 66, reads: 1000, unanswerable: 120, held: 108, ...o });
  const base = { inCharge: 'entropy', entropy: t(), fixed: t({ right: 88, reads: 900 }), always: t({ right: 133, wrong: 8, reads: 2000 }), record: { kept: 100, back: 100, same: 100, called: 0, changed: 100, stood: 0 }, quotes: { lines: 400, lost: 0 }, second: { asked: 300, same: 294, apart: [] }, traffic: T, closed: { asked: 180, first: 90, among: 135 }, before: t({ right: 60 }) };
  const red = (o) => ruling({ ...base, ...o }).filter((c) => !c.pass).map((c) => c.id), ours = (o) => ({ entropy: t(o) }); assert.deepEqual(red({}), []); assert.deepEqual(ruling(base).map((c) => c.id), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13']);
  assert.deepEqual(red(ours({ first: 39 })), ['C1']); assert.deepEqual(red(ours({ right: 92, first: 41, among: 67 })), ['C2']); assert.deepEqual(red(ours({ wrong: 8 })), ['C2']); assert.deepEqual(red({ always: t({ right: 133, wrong: 8, reads: 1999 }) }), ['C3']); assert.deepEqual(red(ours({ among: 65 })), ['C12']);
  assert.deepEqual(red({ quotes: { lines: 400, lost: 1 } }), ['C4']); assert.deepEqual(red({ quotes: { lines: 0, lost: 0 } }), ['C4']); assert.deepEqual(red(ours({ held: 107 })), ['C5']);
  for (const [k, id] of [['kept', 'C6'], ['same', 'C6'], ['changed', 'C7']]) assert.deepEqual(red({ record: { ...base.record, [k]: 99 } }), [id]); assert.deepEqual(red({ record: { ...base.record, called: 1 } }), ['C6']); assert.deepEqual(red({ record: { ...base.record, stood: 1 } }), ['C7']);
  assert.deepEqual(red({ second: { asked: 300, same: 293 } }), ['C8']); assert.deepEqual(red({ traffic: { ...T, elsewhere: 1 } }), ['C10']); assert.deepEqual(red({ traffic: { ...T, bodies: 1 } }), ['C10']); assert.deepEqual(red({ traffic: { ...T, requests: 0 } }), ['C10']);
  assert.deepEqual(red({ closed: { asked: 180, first: 90, among: 134 } }), ['C11']); assert.deepEqual(red({ closed: { asked: 0, first: 0, among: 0 } }), ['C11']);
  assert.deepEqual(red({ before: t({ right: 78 }) }), []); assert.deepEqual(red({ before: t({ right: 79 }) }), ['C13']); assert.deepEqual(red({ before: t({ right: 93, wrong: 10 }) }), ['C13'], 'worth more, and no more of them right'); assert.deepEqual(red({ before: t({ right: 92, wrong: 10 }) }), []);
  const last = (among) => ruling({ ...base, entropy: t({ asked: 220, right: 50, among }) }).find((c) => c.id === 'C12').pass; assert.deepEqual([last(38), last(37)], [true, false], 'at the bar exactly is over it: 88 of 100');
  assert.deepEqual(red({ inCharge: 'fixed', fixed: t(), entropy: t({ right: 0, held: 0 }) }), ['C9'], 'the rule in charge is the one that is ruled on');
  assert.deepEqual(red({ entropy: t({ stated: 0, right: 0, wrong: 0, first: 133, among: 160 }), record: { ...base.record, kept: 0, same: 0, changed: 0 } }), ['C2', 'C13'], 'a rule that never speaks is not right, and is worth nothing');
  const says = Object.fromEntries(ruling(base).map((c) => [c.id, c])); assert.equal(says.C1.got, '93 stated and 40 shown first, against 133'); assert.equal(says.C2.got, '93 of 100 right (93.0%); 7 wrong against 8'); assert.equal(says.C2.bar, '93% right, and fewer wrong'); assert.equal(says.C3.got, '1000 lines read against 2000 (50.0%)'); assert.equal(says.C5.got, '108 of 120 (90.0%)');
  assert.equal(says.C8.bar, '98%'); assert.equal(says.C9.got, 'entropy: 93 right and 7 wrong, worth 58; fixed: 88 right and 7 wrong, worth 53'); assert.equal(says.C9.bar, 'worth 5 more, a wrong answer costing 5 right ones'); assert.equal(says.C12.got, '93 given and 66 shown, of 180 (88.3%)');
  assert.deepEqual(BARS, { right: 0.93, reads: 0.5, person: 0.9, same: 0.98, price: 5, lead: 5, closed: 0.75, found: 0.88, schooled: 15 }); assert.equal(says.C13.got, 'schooled: 93 right and 7 wrong, worth 58; before: 60 right and 7 wrong, worth 25'); assert.equal(says.C13.bar, 'more right, and worth 15 more'); assert.equal(S.tally, tally); assert.deepEqual(tally([]).asked, 0);
});

test('what is kept of a look is enough to climb again, and everything either way could ask for is read', () => {
  const l = { order: [3, 1, 2, 0, 4, 5, 6, 7, 8], read: [{ id: 8 }, { id: 1 }, { id: 9 }, { id: 5 }, { id: 0 }] }; assert.deepEqual(toRead(l, 4), [3, 1, 2, 0, 4, 5, 6, 8, 9]); assert.equal(slim(null), null);
  const F = openFiles(PAGES), whole = lookAt(F, 'When is rent paid?'), k = kept({ ...whole, open: true, read: [{ id: 0, agree: 0.5, line: whole.near[0], more: 1 }] }), line = { id: whole.near[0].id, quote: whole.near[0].quote, where: whole.near[0].where, label: whole.near[0].label, heading: whole.near[0].heading };
  assert.deepEqual(Object.keys(k), ['open', 'asks', 'lines', 'read', 'order', 'near']); assert.deepEqual(k.read, [{ id: 0, agree: 0.5, line }]); assert.deepEqual(k.near[0], line); assert.equal(k.lines, F.units.length); assert.ok(!('text' in k.near[0]));
});

test('the result in one sentence, of the rule in charge', () => {
  const t = { asked: 300, stated: 110, right: 104, wrong: 6, person: 190, first: 40, among: 60, unanswerable: 120, held: 115 }, r = { inCharge: 'fixed', fixed: t, entropy: { ...t, right: 1 } };
  assert.equal(sentence(r), 'Tested on 300 questions about files nobody who built it had seen. It answered 110 by itself, 104 right and 6 wrong, and handed 190 to a person. The files do answer 180 of the questions, and for 164 of those it gave or showed the right line. Of the 120 they do not answer, 115 went to a person.');
  assert.ok(file(r).startsWith('// measured.mjs')); assert.ok(file(r).includes('proof-3/run.json')); assert.ok(file(r).endsWith(`export const MEASURED = ${JSON.stringify(sentence(r))};\n`));
});
