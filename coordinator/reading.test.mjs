// Reading: pages cut into the lines a person would point at, in the page's own words, and the small reader's look at them.
import test from 'node:test';
import assert from 'node:assert/strict';
import D, { LINE, FORM, NEAR, SHARP, KEPT, cut, partsOf, rowsOf, openFiles, nearestByWords, look, show, pointAt, REACH, BY } from './reading.mjs';

const page = (text, where = 'files/Access policy.pdf, page 1') => [{ where, text }];
const brief = (pages) => cut(pages).map((u) => `${u.label} [${u.heading ?? ''}] ${u.text}`);
const sq = (s) => s.replace(/\s+/g, ' ').trim();

test('a numbered heading is carried with its lines and never glued to them', () => {
  assert.deepEqual(brief(page('Northwind Ltd\nAccess Control Procedure\nDocument ID: PRO-002 | Version 2.1\n1. Joiners and leavers\nEvery access request is approved by the line manager before an account is created.\nLeavers lose all access on their last day.\n2. Access review\nAccess review takes place every quarter.')), [
    'heading [] Northwind Ltd', 'heading [Northwind Ltd] Access Control Procedure', 'paragraph 3 [Access Control Procedure] Document ID: PRO-002 | Version 2.1',
    'section 1 [Joiners and leavers] Every access request is approved by the line manager before an account is created. Leavers lose all access on their last day.', 'section 2 [Access review] Access review takes place every quarter.']);
});

test('a clause keeps its number as its label, under the heading above it', () => {
  assert.deepEqual(brief(page('4. Deposit\n4.1 The Tenant shall pay a deposit of £500 on signing this lease, to be held by the agent.\n4.2 The deposit is repaid within\n14 days of the end of the term, less any sum that is due to the Landlord on that date.\n4.3 No interest is paid on it.', 'Lease agreement.pdf, page 1')), [
    'clause 4.1 [Deposit] The Tenant shall pay a deposit of £500 on signing this lease, to be held by the agent.', 'clause 4.2 [Deposit] The deposit is repaid within 14 days of the end of the term, less any sum that is due to the Landlord on that date.', 'clause 4.3 [Deposit] No interest is paid on it.']);
  assert.equal(cut(page('7) The Tenant shall keep the garden tidy at all times.'))[0].label, 'paragraph 7');
  assert.deepEqual(brief(page('12 June 2026 was the day the keys were handed back to the agent.')), ['paragraph 1 [] 12 June 2026 was the day the keys were handed back to the agent.']);
  assert.equal(cut(page('12 Junipers were planted along the drive in the spring.'))[0].label, 'paragraph 12');
});

test('a wrapped line that starts with a number runs on; the clause that comes next does not', () => {
  const t = 'The Supplier shall reply to every written complaint it receives from the Council within\n10 working days and shall keep a record of it.';
  assert.deepEqual(brief(page(t)), [`paragraph 1 [] ${sq(t)}`]);
  const next = '2.1 The Supplier shall hold the insurances that are listed in the schedule to this document and\n2.2 The Supplier shall renew them every year without being asked.';
  assert.deepEqual(cut(page(next)).map((u) => u.label), ['paragraph 2.1', 'paragraph 2.2']);
});

test('a run of fields is one line of its own, up to a length', () => {
  assert.deepEqual(brief(page('OFFICE CIRCULAR\nReference: OP-818\nDate: 22 July 2022\nPrepared by: Priya Raman, Finance Director\nPlease submit your leave requests for the summer by the end of the month; cover is\nneeded for the first week of August.')), [
    'paragraph 1 [OFFICE CIRCULAR] Reference: OP-818 Date: 22 July 2022 Prepared by: Priya Raman, Finance Director', 'paragraph 2 [OFFICE CIRCULAR] Please submit your leave requests for the summer by the end of the month; cover is needed for the first week of August.']);
  const many = Array.from({ length: 12 }, (_, i) => `Field ${String.fromCharCode(65 + i)}: ${'word '.repeat(9)}end.`).join('\n'), u = cut(page(many));
  assert.ok(u.length > 1); assert.ok(u.every((x) => x.text.length <= FORM)); assert.ok(u.every((x) => x.text.startsWith('Field '))); assert.equal(u.map((x) => x.text).join(' '), sq(many));
  assert.equal(FORM, 300); assert.equal(LINE, 600);
  const field = (n) => `Note: ${'x'.repeat(n - 7)}.`;
  assert.deepEqual(cut(page(`${field(149)}\n${field(150)}`)).map((x) => x.text.length), [300]); assert.deepEqual(cut(page(`${field(150)}\n${field(150)}`)).map((x) => x.text.length), [150, 150]);
});

test('an email heads what is under it with its day, its sender and its subject', () => {
  const u = cut(page('From: Naomi Fenwick <nf@corvane.example>\nTo: Helena Voss <hv@corvane.example>\nDate: 25 August 2022\nSubject: Westbrook newsletter\n\nWestbrook has invited us to its open day for customers.\n\nFrom: Helena Voss\nDate: 26 August 2022\n\nI cannot go, sorry.', 'mail/chain.txt, page 1'));
  assert.deepEqual(u.map((x) => x.heading), [null, 'Email, 25 August 2022, Naomi Fenwick, Westbrook newsletter', 'Email, 25 August 2022, Naomi Fenwick, Westbrook newsletter', 'Email, 26 August 2022, Helena Voss']);
  assert.equal(u[0].text, 'From: Naomi Fenwick <nf@corvane.example> To: Helena Voss <hv@corvane.example> Date: 25 August 2022 Subject: Westbrook newsletter');
  assert.equal(cut(page('3. Notes\nThe first note is here for all to read, and it is a long one.\nFrom: Al\n\nHi there all.')).at(-1).label, 'paragraph 3');      // an email is not in the section above it
  assert.equal(cut(page('To: Al\nFrom: Bo\n\nHi there all.')).at(-1).heading, null);
});

test('a list of names is a line each, and a short line ends its paragraph', () => {
  assert.deepEqual(brief(page('Attendees\nPriya Shah\nTom Reed\nMinutes of the last meeting\nThe minutes were read and agreed by everybody who was there on the day.')), [
    'heading [] Attendees', 'heading [Attendees] Priya Shah', 'heading [Attendees] Tom Reed', 'heading [Attendees] Minutes of the last meeting', 'paragraph 5 [Minutes of the last meeting] The minutes were read and agreed by everybody who was there on the day.']);
  assert.deepEqual(brief(page('INVOICE\nDeck gloves 7 543.00\nFilters 10 436.00\nTotal due: £979.00\nTerms are thirty days from the date that is at the top of this page.')), [
    'paragraph 1 [INVOICE] Deck gloves 7 543.00', 'paragraph 2 [INVOICE] Filters 10 436.00', 'paragraph 3 [INVOICE] Total due: £979.00', 'paragraph 4 [INVOICE] Terms are thirty days from the date that is at the top of this page.']);
});

test('a line that stops short of the page ends its paragraph; one that fills six tenths of it does not', () => {
  const at = (n) => cut(page(`A${'b'.repeat(49)}\nc${'d'.repeat(n - 1)}\nEf gh ij kl.`)).length;
  assert.equal(at(30), 1); assert.equal(at(29), 2);
});

test('what reads as a heading: few words, a capital first, no full stop, and something under it', () => {
  const after = 'This is the text that sits under it, and it is long enough to be a paragraph.', is = (h) => cut(page(`${h}\n${after}`)).at(-1).heading === h.replace(/^\d+\.\s/, '');
  for (const h of ['Scope', 'Roles and responsibilities', '3. Scope', 'What the Supplier will do in the first year', '“Defined terms”', 'A'.repeat(68) + ' b', 'INVOICE 8208']) assert.equal(is(h), true, h);
  for (const h of ['scope', 'Scope.', 'Scope,', 'Scope;', 'Scope:', 'Scope!', 'Scope?', 'A line of ten words is too long for a heading', 'A'.repeat(70) + ' b', 'Gloves 7 543.00', 'Fees 1,50', 'Owner: the board', 'A 1', 'It is repaid within', 'Paid to THE']) assert.equal(is(h), false, h);
  assert.deepEqual(brief(page(`Scope\nand so on it goes. ${after}`)), [`paragraph 1 [] Scope and so on it goes. ${after}`]);                  // the next line carries on from it, so it is no heading
  assert.deepEqual(brief(page('Everything is agreed.\nThe End')), ['paragraph 1 [] Everything is agreed. The End']);                        // nothing under it
  assert.deepEqual(brief(page(`${after.slice(0, -1)} and\nThe Agent\n${after}`)), [`paragraph 1 [] ${after.slice(0, -1)} and The Agent`, `paragraph 2 [] ${after}`]);       // in the middle of a sentence
});

test('a heading, a section and a column row carry on to the next page of the same file, not to the next file', () => {
  const u = cut([{ where: 'a.pdf, page 1', text: '5. Fees\nThe fee is £90 a day and is paid monthly in arrears.' }, { where: 'a.pdf, page 2', text: 'It rises each April with the index.' }, { where: 'b.pdf, page 1', text: 'It is paid by the client in full.' }]);
  assert.deepEqual(u.map((x) => [x.where, x.label, x.heading, x.topic, x.id]), [['a.pdf, page 1', 'section 5', 'Fees', 0, 0], ['a.pdf, page 2', 'section 5', 'Fees', 0, 1], ['b.pdf, page 1', 'paragraph 1', null, 1, 2]]);
  const t = cut([{ where: 't.csv, page 1', text: 'Name,Role\nAl,Cook' }, { where: 't.csv, page 2', text: 'Bo,Guard\nCy,Nurse' }, { where: 'a.pdf, page 1', text: 'It is paid by the client in full.' }]);
  assert.deepEqual(t.map((x) => [x.text, x.topic]), [['Name,Role', 0], ['Name: Al; Role: Cook', 0], ['Name: Bo; Role: Guard', 0], ['Name: Cy; Role: Nurse', 0], ['It is paid by the client in full.', 1]]);
  assert.equal(cut([{ where: 'dir/01-Tenancy_Agreement.pdf, page 12', text: 'It is paid by the client in full.' }])[0].file, '01 Tenancy Agreement.pdf');
});

test('a table is a line for each row, named by its columns, and quoted as the page has it', () => {
  const u = cut(page('Northwind - Risk register\nRisk ID,Risk,Owner\nR-01,"Data lost, or stolen",IT Manager\n\nR-02,,Chief Executive', 'records/risk-register.csv, page 1'));
  assert.deepEqual(u.map((x) => [x.label, x.heading, x.text, x.row]), [
    ['paragraph 1', null, 'Northwind - Risk register', null], ['column names', 'Northwind - Risk register', 'Risk ID,Risk,Owner', null],
    ['row 1', 'Northwind - Risk register', 'Risk ID: R-01; Risk: Data lost, or stolen; Owner: IT Manager', 'R-01,"Data lost, or stolen",IT Manager'], ['row 2', 'Northwind - Risk register', 'Risk ID: R-02; Owner: Chief Executive', 'R-02,,Chief Executive']]);
  assert.equal(cut(page('A\tB\n1, 2\tx', 'T.TSV, page 1'))[1].text, 'A: 1, 2; B: x');
  assert.deepEqual(cut(page('A,B\n1,2\n1,2,3', 't.csv, page 1')).map((x) => x.text), ['A,B', 'A: 1; B: 2', 'A: 1; B: 2; 3']);
  const long = `x,${'word '.repeat(400)}`, w = cut(page(`A,B\n1,2\n${long}`, 't.csv, page 1'));
  assert.ok(w.slice(2).length > 1); assert.ok(w.slice(2).every((x) => x.row === null && x.text.length <= LINE));                                     // a row no record can quote is read as text
  assert.deepEqual(cut(page('just words\nmore words', 't.csv, page 1')).map((x) => [x.text, x.row]), [['just words', null], ['more words', null]]);
  assert.equal(cut(page('A,B\n1,2', 'notes on csv.txt, page 1'))[0].row, null);
  assert.deepEqual(cut(page('Staff\nat 1 May\nName,Role\nAl,Cook', 's.csv, page 1')).map((x) => x.text), ['Staff', 'at 1 May', 'Name,Role', 'Name: Al; Role: Cook']);        // half the rows are enough to show how wide it is
  const wide = (n) => cut(page(`A,B\n1,2\nx,${'y'.repeat(n - 2)}`, 's.csv, page 1'))[2].row; assert.equal(wide(1900).length, 1900); assert.equal(wide(1901), null);
});

test('rows: a quotation mark holds a comma and a line break', () => {
  assert.deepEqual(rowsOf('a,"b, c\nd",e\n,,\nf'), [{ raw: 'a,"b, c d",e', cells: ['a', 'b, c d', 'e'] }, { raw: 'f', cells: ['f'] }]);
  assert.deepEqual(rowsOf('a\tb', '\t'), [{ raw: 'a b', cells: ['a', 'b'] }]); assert.deepEqual(rowsOf(''), []); assert.deepEqual(rowsOf(null), []);
});

test('a long paragraph is cut at a sentence, and a long sentence between words', () => {
  assert.deepEqual(partsOf('One two. Three four! Five six? Seven; eight nine', 20), ['One two. Three four!', 'Five six? Seven;', 'eight nine']);
  assert.deepEqual(partsOf('aaa bbb ccc ddd. Ee.', 8), ['aaa bbb', 'ccc ddd.', 'Ee.']); assert.deepEqual(partsOf('ab cd', 5), ['ab cd']); assert.deepEqual(partsOf('ab cde', 5), ['ab', 'cde']); assert.deepEqual(partsOf('Ab. cde fgh.', 8), ['Ab.', 'cde fgh.']);
  assert.deepEqual(partsOf(''), []); assert.deepEqual(partsOf(null), []); assert.equal(partsOf('x'.repeat(700) + ' y').length, 2); assert.equal(partsOf(`${'word '.repeat(119)}last.`).length, 1);
  const u = cut(page(Array.from({ length: 20 }, (_, i) => `Sentence number ${i} goes on for long enough to fill most of one line of the page here.`).join('\n')));
  assert.ok(u.length > 1); assert.ok(u.every((x) => x.text.length <= LINE && x.text.endsWith('.')));
});

test('every line of any page is in that page word for word, and only a heading or a number is left to its label', () => {
  const bits = ['1. Scope', '2.1 The Tenant shall pay', 'Date: 3 May 2026', 'From: Al <a@b.example>', '', 'and so it goes on until the end of the line, which is a long one.', 'ANNEX', '• item one', '(a) the first', 'It is late.', '14 days', '£5.00', 'x', '\t', '“Quoted” words', 'Total 9 543.00', '￿', '--'];
  let seed = 7; const pick = () => bits[(seed = (seed * 1103515245 + 12345) % 2147483648) % bits.length];
  for (let i = 0; i < 300; i++) {
    const text = Array.from({ length: 1 + (i % 25) }, pick).join('\n'), where = i % 7 === 0 ? 't.csv, page 1' : 'd.pdf, page 3', u = cut([{ where, text }]), all = sq(text);
    for (const x of u) { assert.ok(all.includes(x.row || x.text), `${JSON.stringify(text)} → ${x.text}`); assert.equal(x.where, where); }
    const have = u.map((x) => `${x.row || x.text} ${x.heading} ${x.label}`).join(' ');
    if (where.startsWith('d')) for (const w of all.split(' ')) if (w.length > 2 && !/^\d/.test(w)) assert.ok(have.includes(w) || text.split('\n').at(-1).includes(w), `${JSON.stringify(text)} lost ${w}`);
  }
});

test('a page that is not open is read by its proved lines, each under what it was kept about', () => {
  const u = cut([{ where: 'a.pdf, page 1', text: '5. Fees\nThe fee is £90 a day and is paid monthly in arrears.' }, { where: 'b/Backup-policy.pdf, page 2', kept: [['ISO 27001 A.8.13', 'Backups are tested every quarter.'], ['', 'Scope']] }]);
  assert.deepEqual(u.slice(1), [{ id: 1, topic: 1, file: 'Backup policy.pdf', where: 'b/Backup-policy.pdf, page 2', label: 'on the record', heading: 'ISO 27001 A.8.13', text: 'Backups are tested every quarter.', row: 'Backups are tested every quarter.' }, { id: 2, topic: 1, file: 'Backup policy.pdf', where: 'b/Backup-policy.pdf, page 2', label: KEPT, heading: null, text: 'Scope', row: 'Scope' }]);
  const long = cut([{ where: 'r.csv, page 1', kept: [['Q', `${'word '.repeat(300)}end.`]] }]); assert.ok(long.length > 1); assert.ok(long.every((x) => x.heading === 'Q' && x.text.length <= LINE));
  const f = openFiles([{ where: 'b.pdf, page 2', kept: [['ISO 27001 A.8.13', 'Backups are tested every quarter.']] }]); assert.equal(look(f, 'When are backups tested?').near[0].quote, 'Backups are tested every quarter.');
});

test('a line from the record is quoted whole, as it was proved, never one sentence of it', () => {
  const WHOLE = 'Every access request is approved by the line manager before an account is created. User registration is recorded in the access register.', f = openFiles([{ where: 'p.pdf, page 1', kept: [['', WHOLE]] }, { where: 'q.pdf, page 1', text: 'Visitors sign in at the front desk.' }]);
  assert.equal(look(f, 'Where is user registration recorded?').near[0].quote, WHOLE); assert.equal(pointAt(f, 0, { from: 90, to: 110 }, 'Where is user registration recorded?').quote, WHOLE);
  // a long one is read in parts, and is still one line: shown once, and whole
  const long = `${Array.from({ length: 30 }, (_, i) => `Clause ${i + 1} covers paint and nothing else.`).join(' ')}`, g = openFiles([{ where: 'l.pdf, page 1', kept: [['', long]] }, { where: 'q.pdf, page 1', text: 'Paint is kept in the shed.' }]); assert.ok(g.units.length > 2);
  const got = look(g, 'Which clause covers paint?').near; assert.deepEqual(got.filter((l) => l.where === 'l.pdf, page 1').map((l) => l.quote), [long]); assert.equal(got.length, 2);
});

test('junk gives no lines and never throws', () => {
  for (const x of [null, undefined, 7, 'x', {}, [null, 7, {}, { where: '' }, { where: ' ', text: 'x y' }, { where: 'a' }, { where: 'a', text: 7 }]]) assert.deepEqual(cut(x), []);
  assert.deepEqual(cut(page('a\r\n\r\nbc')).map((u) => u.text), ['bc']);
  const f = openFiles(null); assert.deepEqual(f.units, []);
  assert.deepEqual(look(f, 'Who?'), { asks: null, lines: 0, read: [], order: [], near: [] }); assert.equal(look(f, 'How long is it?').asks, 'a length of time'); assert.deepEqual(look(f, 'Who?', { q: { rows: [[1]], kept: [[1]], spans: [] }, meaning: new Map() }), { asks: null, lines: 0, read: [], order: [], near: [] });
  assert.deepEqual(look(f, null).near, []); assert.equal(pointAt(f, 0, { from: 0, to: 0 }, 'q'), null);
});

const LEASE = [{ where: 'Lease agreement.txt, page 1', text: '1. Rent\n1.1 The Tenant shall pay the rent of £900 on the first day of each month.\n1.2 The Landlord shall insure the building against fire and flood at its own cost.\n2. Ending\n2.1 Either party may end this lease by two months written notice to the other party.\n2.2 The Tenant shall leave the garden tidy and the windows clean on the last day.' }, { where: 'staff.csv, page 1', text: 'Name,Role\nAl Green,Caretaker\nBo Marsh,Gardener\nCy North,Nurse\nDi Webb,Driver\nEd Fox,Porter' }];
const F = openFiles(LEASE), id = (w) => F.units.findIndex((u) => u.text.includes(w));
// a stand-in for the model: a question and a line are a direction each, so what is near is chosen here
const seen = (at, near = 0) => ({ q: { rows: [[1, 0]], kept: [[1, 0]], spans: [] }, meaning: new Map(F.units.map((u) => [u.id, new Map([[0, [u.id === at ? [1, 0] : [near, 1]]]])])) });

const ids = (list) => list.map((x) => x.id), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
test('with the readers closed: nothing is to be read, and the nearest lines are shown', () => {
  assert.equal(F.units[nearestByWords(F, 'Who insures the building?', 3)[0]].text, 'The Landlord shall insure the building against fire and flood at its own cost.'); assert.equal(nearestByWords(F, 'the tenant shall', 1).length, 1); assert.deepEqual(nearestByWords(F, null, 5), []);
  const L = look(F, 'Who shall insure the building?'); assert.deepEqual([L.asks, L.lines, L.read, L.order], [null, 10, [], []]);
  assert.deepEqual(L.near[0], { id: id('insure'), quote: 'The Landlord shall insure the building against fire and flood at its own cost.', where: 'Lease agreement.txt, page 1', label: 'clause 1.2', heading: 'Rent', text: F.units[id('insure')].text }); assert.equal(L.near.length, 3);
  assert.deepEqual(look(F, 'Who feeds the penguins?').near, []);
});

test('a line that says it in other words is found, though it shares no word with the question', () => {
  const G = openFiles([{ where: 'a.txt, page 1', text: 'Paint is kept in the main shed of the firm.\n\nAccess is reviewed by the IT Lead every quarter of the year.\n\nThe kettle is descaled on the last Friday of each month.' }]);
  assert.equal(look(G, 'Who looks over the logins?').near[0].id, 1); assert.deepEqual(nearestByWords(G, 'Who looks over the logins?', 9), [1]);
  assert.equal(look(F, 'When does the lease finish?').near[0].id, id('two months'));
  const H = openFiles([{ where: 'a.txt, page 1', text: 'Hours\nThe desk is staffed from nine until five.\n\nFees\nNinety for each day on the site.' }]); assert.deepEqual(H.units.map((u) => u.heading), ['Hours', 'Fees']); assert.deepEqual(nearestByWords(H, 'What price?', 9), [1], 'the heading over a line counts with it');
  const D2 = openFiles([{ where: 'a.txt, page 1', text: 'The tenant died in spring.\n\nThe firm logged a death.' }]); assert.deepEqual(nearestByWords(D2, 'death', 9), [1, 0], 'of two that say it in other words alike, the one with the very word');
  const D3 = openFiles([{ where: 'a.txt, page 1', text: 'The firm logged a death.\n\nThe tenant died and the fee was waived.' }]); assert.deepEqual(nearestByWords(D3, 'Is there a price on a death?', 9), [1, 0], 'and a line that says all of it in other words comes before one that has a single word of it');
});

test('a line that cannot be the answer is shown after those that can, and one that only repeats the question last', () => {
  const G = openFiles([{ where: 'a.txt, page 1', text: 'The notice is given in writing and the notice is signed.\n\nNotice of the works is given two days before they start on site.' }]);
  assert.deepEqual(ids(look(G, 'How is notice given?').near), [0, 1]); assert.deepEqual(ids(look(G, 'How long is the notice given?').near), [1, 0]);
  const H = openFiles([{ where: 't.csv, page 1', text: 'Name,Role\nAl Green,Caretaker\nBo Marsh,Gardener\nCy North,Nurse' }]); assert.deepEqual(ids(look(H, 'What is the name and role of Al Green?').near).at(0), 1); assert.equal(nearestByWords(H, 'name role', 9).at(-1), 0);
  assert.deepEqual(BY, { other: 0.7, learnt: 0.6, chosen: 0.3, unfit: 0.4, echo: 0.1 });
});

test('with no model open, a learnt word brings up a line that shares none of the question’s, by its text or by its heading alone', () => {
  const G = openFiles([{ where: 'a.txt, page 1', text: 'The yard is swept on Fridays.\n\nThe brochure is printed in two colours.\n\nThis Agreement terminates on 4 March.' }]); assert.equal(ids(look(G, 'When does it end?').near)[0], 2);
  const H = openFiles([{ where: 'b.txt, page 1', text: 'Sweeping\nThe yard is done on Fridays by two people.\n\nTermination\nThe other side must be told on 4 March.' }]); assert.equal(H.units.find((u) => u.id === ids(look(H, 'When does it end?').near)[0]).heading, 'Termination');
});

test('with the readers open: how far words, meaning and its own choice agree on each line', () => {
  const at = id('insure'), L = look(F, 'Who shall insure the building?', seen(at));
  assert.deepEqual(ids(L.read), [1, 0, 2, 3, 4, 5, 6, 7]); assert.deepEqual(L.order, ids(L.read)); assert.ok(L.read[0].agree > 0.999999); assert.ok(L.read[4].agree < 1e-9); assert.deepEqual(L.near, L.read.slice(0, 3).map((x) => x.line)); assert.equal(L.near[0].quote, F.units[at].text); assert.deepEqual([L.asks, L.lines], [null, 10]);
  const share = 1 / (1 + 7 * Math.exp(-0.05 * SHARP)), close = look(F, 'Who shall insure the building?', seen(at, 0.95)); near(close.read[0].agree, (2 + share) / 3); near(close.read[7].agree, (share * Math.exp(-0.05 * SHARP)) / 3); assert.deepEqual([NEAR, SHARP, REACH], [8, 40, 40]);
  const other = look(F, 'Who shall insure the building?', seen(id('garden'))); assert.deepEqual(other.order.slice(0, 3), [at, id('garden'), 0]); near(other.read[0].agree, 2 / 3); near(other.read[1].agree, 1 / 3);
  const lost = look(F, 'Who feeds the penguins?', seen(id('garden'))); assert.deepEqual(lost.order.slice(0, 2), [id('garden'), 0]); near(lost.read[0].agree, 1 / 3); assert.equal(lost.near[0].quote, F.units[id('garden')].text);
});

test('only lines that hold what was asked for are passed on to be read, and the order of the others is kept beside them', () => {
  const L = look(F, 'How long is the notice to end the lease?', seen(id('garden')));
  assert.equal(L.asks, 'a length of time'); assert.deepEqual(ids(L.read), [2, 3, 0]); assert.deepEqual(L.order, [2, 3, 0, 1, 4, 5, 6, 7]); assert.deepEqual(ids(L.near), [2, 3, 0]);
  const few = look(F, 'How much is the rent?', seen(id('Gardener'))); assert.deepEqual([ids(few.read), ids(few.near)], [[0, 2], [0, 2, 6]], 'when fewer than three could be the answer, the nearest of the others are shown after them');
  const G = openFiles([{ where: 'a.txt, page 1', text: 'Notice is given in writing.\n\nThe form is signed by hand and sent by post.\n\nThe hall is swept by the porter.\n\nThe gate is locked by the guard.' }]), none = look(G, 'How long is the notice?', { q: { rows: [[1, 0]], kept: [[1, 0]], spans: [] }, meaning: new Map(G.units.map((u) => [u.id, new Map([[0, [[1 - u.id / 10, 0]]]])])) });
  assert.deepEqual(none.read, []); assert.deepEqual(none.order, ids(G.units)); assert.deepEqual(ids(none.near), [0, 1, 2], 'with nothing to read, the nearest are shown all the same');
});

test('a line is looked for down to the fortieth by meaning, and eight at most are passed on', () => {
  const words = Array.from({ length: 60 }, (_, i) => String.fromCharCode(97 + (i % 26)).repeat(4) + String.fromCharCode(97 + Math.floor(i / 26))), make = (paid) => openFiles([{ where: 'a.txt, page 1', text: words.map((w, i) => `The ${w} is ${paid.includes(i) ? '£5 a go' : 'in its own place'} here.`).join('\n\n') }]);
  const down = (f) => ({ q: { rows: [[1, 0]], kept: [[1, 0]], spans: [] }, meaning: new Map(f.units.map((u) => [u.id, new Map([[0, [[1 - u.id / 100, 0]]]])])) }), ask = (paid) => { const f = make(paid); assert.equal(f.units.length, 60); return ids(look(f, 'How much is the penguin?', down(f)).read); };
  assert.deepEqual(ask([39]), [39]); assert.deepEqual(ask([40]), []); assert.deepEqual(ask([3, 5, 7, 9, 11, 13, 15, 17, 19]), [3, 5, 7, 9, 11, 13, 15, 17]);
});

test('the sentence shown is the nearest one, or the first that holds what was asked for when that one does not', () => {
  const FIRST = 'The notice to end the agreement must be signed by hand, by the party who gives it or by somebody with the power to sign for that party, and sent to the other party at the address in this agreement.';
  const G = openFiles([{ where: 'a.txt, page 1', text: `${FIRST} The kettle is cleaned by the porter. Three months is the shortest for a shop. Two months is the shortest for a home.` }]), say = (q) => look(G, q).near[0].quote;
  assert.equal(say('Who signs the notice to end the agreement by hand?'), FIRST); assert.equal(say('How long is the notice to end the agreement by hand?'), 'Three months is the shortest for a shop.');
  assert.equal(say('What is the notice number to end the agreement signed by hand?'), FIRST, 'none holds it: the nearest');
});

test('a row is quoted whole and as it stands, whoever points at it', () => {
  const at = id('Gardener'), L = look(F, 'What is the role of Bo Marsh?', seen(at));
  assert.equal(L.read[0].line.quote, 'Bo Marsh,Gardener'); assert.equal(L.near[0].quote, 'Bo Marsh,Gardener'); assert.equal(L.near[0].text, 'Name: Bo Marsh; Role: Gardener');
  assert.deepEqual(pointAt(F, at, { from: 0, to: 0 }, 'Who is the gardener?'), { id: at, quote: 'Bo Marsh,Gardener', where: 'staff.csv, page 1', label: 'row 2', heading: null, text: 'Name: Bo Marsh; Role: Gardener' });
});

test('a long line from the record is cut in parts to be read, and is one line in every list', () => {
  const long = Array.from({ length: 30 }, (_, i) => `Clause ${i + 1} covers paint and nothing else.`).join(' '), G = openFiles([{ where: 'l.pdf, page 1', kept: [['', long]] }, { where: 'm.pdf, page 1', kept: [['', long]] }, { where: 'q.pdf, page 1', text: 'Paint is kept in the shed.' }]), n = G.units.length; assert.ok(n > 4);
  const L = look(G, 'Which clause covers paint?', { q: { rows: [[1, 0]], kept: [[1, 0]], spans: [] }, meaning: new Map(G.units.map((u) => [u.id, new Map([[0, [[1 - u.id / 100, 0]]]])])) }); assert.equal(L.read.length, 3); assert.equal(L.order.length, 3); assert.deepEqual(L.near.map((l) => l.where).sort(), ['l.pdf, page 1', 'm.pdf, page 1', 'q.pdf, page 1']);
  const twice = openFiles([{ where: 'a.pdf, page 1', text: 'Paint is kept in the shed.' }, { where: 'b.pdf, page 1', text: 'Paint is kept in the shed.' }, { where: 'c.pdf, page 1', text: 'The paint shop is shut at night.' }]); assert.deepEqual(ids(look(twice, 'Where is paint kept?').near), [0, 2], 'the same words in two files are shown once');
});

test('the deeper reader’s sentence is quoted, unless it is about the other party', () => {
  const at = id('rent of'), r = { from: 0, to: 0 };
  assert.equal(pointAt(F, at, r, 'What must the tenant pay?').quote, 'The Tenant shall pay the rent of £900 on the first day of each month.');
  assert.equal(pointAt(F, at, r, 'What must the landlord pay?'), null); assert.equal(pointAt(F, 999, r, 'q'), null); assert.equal(pointAt(F, at, null, 'q'), null); assert.equal(pointAt(F, at, 'x', 'q'), null);
  assert.deepEqual(show(F, at, 'x'), { id: at, quote: 'x', where: 'Lease agreement.txt, page 1', label: 'clause 1.1', heading: 'Rent', text: F.units[at].text });
  assert.deepEqual(Object.keys(D), ['LINE', 'FORM', 'NEAR', 'SHARP', 'REACH', 'BY', 'KEPT', 'cut', 'partsOf', 'rowsOf', 'openFiles', 'nearestByWords', 'look', 'show', 'pointAt']);
});
