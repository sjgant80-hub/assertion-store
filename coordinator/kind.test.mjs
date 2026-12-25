// What kind of answer a question asks for, and which lines could be it. Every question here is plain English of the sort people paste from a questionnaire.
import test from 'node:test';
import assert from 'node:assert/strict';
import K, { VALUE, asksFor, holds, could, agree } from './kind.mjs';

const says = (q) => { const a = asksFor(q); return a && a.says; }, want = (q) => { const a = asksFor(q); return a && a.want; };
const all = (what, list) => { for (const q of list) assert.equal(says(q), what, q); };

test('a question that names its kind plainly is asked for that kind', () => {
  all('a length of time', ['How long is the notice?', 'How soon must a loss be reported?', 'How quickly are complaints answered?', 'How often is it checked?', 'how frequently do they meet', 'How regularly is it serviced?', 'How promptly must we pay?', 'How late can it be?', 'How early may we leave?', 'How fast is the reply?', 'How much notice is needed?', 'How much time do we have?', 'How much warning is given?', 'How much longer does it run?', 'What is the notice period?', 'What is the review frequency?', 'What is the time limit for a claim?', 'What is their turnaround?']);
  all('a number', ['How many keys are there?', 'How many people sign it?']);
  all('an amount', ['How much is the deposit?', 'What is the monthly rent?', 'What is the fee if it is late?', 'What was the total cost?', 'What are the arrears?', 'What is the hourly charge per person?', 'Annual turnover', 'the deposit']);
  all('a figure', ['How large is the site?', 'How high is the fence?', 'How far is it?', 'What is the maximum?', 'What is the liability cap?', 'What was the headcount?', 'What is the speed limit threshold?']);
  all('a share', ['What percentage is held back?', 'What proportion of the invoice is kept?']);
  all('a reference', ['What is the invoice number?', 'What is our ref?', 'What is the postcode?']);
  all('a time', ['When does it end?', 'When was it signed?', 'If the roof leaks, when must it be fixed?']);
  all('a date', ['What is the deadline?', 'What date was it sent?', 'Which date was agreed?', 'What day is the bin emptied?', 'Which month is the review?', 'Which year was it built?', 'What week does it start?']);
  all('a time of day', ['What time does the gate shut?', 'Which time was agreed?']);
});

test('the kinds each asks for, the likeliest named first', () => {
  assert.deepEqual(want('How long is it?'), ['span', 'date', 'clock']); assert.deepEqual(want('How many are there?'), ['number']); assert.deepEqual(want('How much is it?'), ['money', 'share', 'figure']); assert.deepEqual(want('How big is it?'), ['figure']);
  assert.deepEqual(want('When is it due?'), ['date', 'span', 'clock', 'when']); assert.deepEqual(want('What is the date?'), ['date', 'span']); assert.deepEqual(want('What time is it?'), ['clock', 'span', 'date']); assert.deepEqual(want('What is the rent?'), ['money', 'share', 'figure']);
  assert.deepEqual(want('What is the limit on the speed cap?'), null); assert.deepEqual(want('What is the cap?'), ['figure', 'share', 'money']); assert.deepEqual(want('What percentage is it?'), ['share', 'figure']); assert.deepEqual(want('What is the postcode?'), ['code']); assert.deepEqual(want('What is the notice period?'), ['span', 'date', 'clock']);
});

test('a question that may be answered in any words asks for no kind', () => {
  all(null, ['Who pays the rent?', 'Where is it kept?', 'Why was it late?', 'Whose is the car?', 'How is it stored?', 'How does the alarm work?', 'What happens if we leave?', 'What is the deposit for?', 'What is the fee about?', 'What is the budget called?', 'What is the rent like?', 'What does the fee come with?', 'Which fee was waived?', 'Which rate applies?', 'What must the tenant do?', 'What day rate applies?', 'Tell us about the site.', 'Insurance', '']);
  all(null, ['Is there a notice period?', 'Are backups tested?', 'Does the rent rise?', 'Has it been paid?', 'Can we end it early?', 'Must we tell them how long it takes?', 'Isn’t the fee due?', 'Won’t the date move?']);
  for (const x of [null, undefined, 7, {}, [], '   ', '?!']) assert.equal(asksFor(x), null);
});

test('the noun a question is about is the one before the first small word, and marks and spaces around it are nothing', () => {
  assert.equal(says('  “What  is   the notice period  for the flat?”'), 'a length of time'); assert.equal(says('What is the size of the deposit?'), 'a figure'); assert.equal(says('What is the name of the fee?'), null);
  assert.equal(says('If it is late, how much is charged?'), 'an amount'); assert.equal(says('For the garage, what is the rent?'), 'an amount'); assert.equal(says('What is an estimate?'), 'an amount'); assert.equal(says('What is your price?'), 'an amount'); assert.equal(says('What will be the cost?'), 'an amount');
  assert.equal(says('What time limit applies?'), 'a time of day'); assert.equal(says('What is the time limit?'), 'a length of time'); assert.equal(says('What is the start-date?'), 'a date'); assert.equal(says('WHAT IS THE RENT'), 'an amount');
});

const yes = (k, list) => { for (const t of list) assert.ok(VALUE[k].test(t), `${k} is in: ${t}`); }, no = (k, list) => { for (const t of list) assert.ok(!VALUE[k].test(t), `${k} is not in: ${t}`); };
test('what counts as each kind in a line', () => {
  yes('money', ['It is £90.', 'It costs $ 5', '€7 a day', 'a sum of 1,250.00 in all', 'forty pounds', '30 pence', 'Entry is free.', 'at no extra charge', 'no cost', 'repaired at cost', 'nil']); no('money', ['The fee is fixed.', 'costly', '12 days', 'a freehold']);
  yes('share', ['5% of it', '12.5 %', 'ten per cent', 'forty percent', 'half of it', 'a third', 'in quarters of a day', 'in equal parts', 'a fair proportion', 'paid in full', 'all of it']); no('share', ['It is shared.', 'on the behalf', '5 days']);
  yes('span', ['within 14 days', 'two months', 'a twenty-one day limit', '30 working days', 'half an hour', 'an hour', 'weekly', 'annually', 'every Monday', 'each spring', 'per quarter', 'every second working day', 'once', 'twice', 'immediately', 'as soon as it is found', 'overnight', 'until it is sold', 'the next working day', 'by the end of June', 'by close of business']); no('span', ['It is long.', 'on Monday', 'the days gone', 'an onceover']);
  yes('date', ['2026-03-04', '3/4/26', '03.04.2026', '4 March', '4th of March 2026', 'March 2026', 'Mondays', 'since 2019', 'in the autumn', 'at Christmas', 'on each anniversary', 'by May', 'late June', 'the first of the month', 'the last day', 'the 12th of it', 'tomorrow']); no('date', ['It may end.', 'they march on', 'in 14 days', 'room 1850']);
  yes('clock', ['at 09:30', 'at 5.45', '6pm', '11 am', 'noon', 'at midnight', 'nine o’clock']); no('clock', ['in 5 days', 'I am 11', 'the clock']);
  yes('when', ['when it rains', 'before it ends', 'if it is late', 'not yet']); no('when', ['Rent: £90', 'The blue door']);
  yes('number', ['three keys', '12 doors', 'none', 'no keys', 'both', 'a pair', 'a dozen', 'an owner', 'single']); no('number', ['keys', 'some doors']);
  yes('figure', ['B4', 'half', 'no', 'unlimited', 'twice']); no('figure', ['a lot', 'an owner']);
  yes('code', ['INV-1']); no('code', ['none']);
  assert.deepEqual(Object.keys(VALUE), ['money', 'share', 'span', 'date', 'clock', 'when', 'number', 'figure', 'code']); assert.ok(Object.isFrozen(VALUE));
});

test('a line could answer when it holds one of the kinds, and any line could when none is asked for', () => {
  const long = could('How long is the notice?'); assert.ok(long('Notice is two months.')); assert.ok(long('It ends on 4 March.')); assert.ok(!long('Notice must be in writing.'));
  const who = could('Who pays?'); assert.ok(who('The Tenant pays.')); assert.ok(who('x'));
  assert.ok(holds(null, 'anything')); assert.ok(holds({ want: ['code', 'money'] }, 'It is  £4')); assert.ok(!holds({ want: ['money'] }, 'It is free-standing'.replace('free-', ''))); assert.ok(!holds(asksFor('How many?'), null));
});

test('the top of an email answers who wrote and when, and nothing else', () => {
  const top = 'From: Al Green <al@x.example> To: Bo Marsh Date: 3 May 2026 09:14 Subject: Rent of £900 a month', body = 'The rent is £900 a month.';
  for (const q of ['How much is the rent?', 'How long is the lease?', 'What must we do?']) assert.equal(could(q)(top), false, q);
  for (const q of ['Who wrote about the rent?', 'To whom was it?', 'Whose email is it?', 'When was it?', 'What date is it?', 'What day was that?', 'Who sent it?', 'What did he send?', 'What is the subject?', 'Who was copied?', 'Was Bo emailed?', 'What was written?']) assert.equal(could(q)(top), true, q);
  assert.equal(could('How much is the rent?')(body), true); assert.equal(could('How much is the rent?')(`Sent: £4. ${top}`), true, 'only when it is the top'); assert.equal(could('How much is it?')('From: £4 a day'), true); assert.equal(could('How much is it?')('From: Al\n Sent: 4 May'), false);
});

test('a form with its blanks still to fill in answers nothing', () => {
  for (const t of ['The rent is [Amount] a month, £900 at most.', 'Signed: ____ on 3 May 2026', 'within [Notice period] days, being 14 days']) { assert.equal(could('How much is it?')(t), false, t); assert.equal(could('Who signs?')(t), false, t); }
  for (const t of ['The rent [see clause 4] is £900.', 'It is £900 [A].', 'It is £900 [2026] EWCA', 'a_b_c £900', 'It is £900 ___']) assert.equal(could('How much is it?')(t), true, t);
});

test('a line that only asks answers nothing, unless what was asked is what is wanted', () => {
  const day = could('By what date must we start?'), who = could('Who starts?');
  for (const t of ['Q4 By what date in May can you start?', 'Can you start on 4 May?', 'Q4 Who starts on 4 May? And who stays?', ' Can you start on 4 May??  ']) { assert.equal(day(t), false, t); assert.equal(who(t), false, t); }
  for (const t of ['Q4 Can you start in May? Yes, on 4 May.', 'We start on 4 May.', 'We start on 4 May. Is that all right?', 'It starts on 4 May', 'Is it May? No! It is 4 June']) assert.equal(day(t), true, t);
  for (const q of ['What did they ask?', 'Which query is open?', 'What was the question?', 'What did she enquire about?', 'Any inquiry?', 'What was requested?', 'What did he want to know?', 'What does he want to know?', 'What do they wanted to know?']) assert.equal(could(q)('Can you start on 4 May?'), true, q);
  for (const q of ['What do they want?', 'What did they know?', 'What task is it?']) assert.equal(could(q)('Can you start on 4 May?'), false, q);
});

test('two lines back each other up when they give the same exact value of the kind asked for', () => {
  const money = asksFor('How much is it?'), time = asksFor('How long is it?'), date = asksFor('What is the date?'), many = asksFor('How many?');
  assert.ok(agree(money, 'The cap is £250,000.', 'Our invoice says £ 250,000')); assert.ok(!agree(money, 'The cap is £250,000.', 'The cap is £25,000.')); assert.ok(!agree(money, 'It is free.', 'Entry is free.'), 'no exact value, no backing');
  assert.ok(agree(time, 'Within Fourteen days.', 'in fourteen  days')); assert.ok(!agree(time, 'Within 14 days.', 'Within 28 days.')); assert.ok(agree(time, 'It ends on 4 March 2026', 'by 4 March 2026')); assert.ok(agree(date, 'on 2026-03-04', '2026-03-04 it was')); assert.ok(agree(many, 'three keys', 'has three')); assert.ok(agree(asksFor('What time is it?'), 'at 09:30', 'from 09:30 on')); assert.ok(agree(asksFor('What percentage is it?'), '5 %', '5%')); assert.ok(agree(asksFor('What is the invoice number?'), 'Invoice INV-204', 'see INV-204 of May'));
  assert.ok(!agree(null, '£4', '£4'), 'nothing was asked for, so nothing is the same value'); assert.ok(!agree(money, null, '£4')); assert.ok(!agree(asksFor('When is it?'), 'when it rains', 'when it rains'));
  assert.deepEqual(Object.keys(K), ['VALUE', 'asksFor', 'holds', 'could', 'agree']);
});
