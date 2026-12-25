// What the question box says: the words on a card, what may be chosen on it, and that no word of a file or a question is ever read as a page's own code. The buttons themselves are pressed in a browser (tools/walk.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST, STEPS, questionsIn, answerOf, outcome, lineSays, tallyOf, rowsOf, others, cardOf, find, how, esc, count } from './cards.mjs';
import { keep, RULE } from './ladder.mjs';
import { KEPT } from './reading.mjs';
import R from '../record/record.mjs';

const SET = 'a1b2c3d4e5f6', PAGE = 'The Tenant shall pay the rent monthly.\nThe deposit is £500 and is   held by the agent.', files = { pages: 1, set: SET, kept: 0, text: () => PAGE, list: [{ where: 'Lease.pdf, page 1', text: PAGE }] };
const RENT = { quote: 'The Tenant shall pay the rent monthly.', where: 'Lease.pdf, page 1', label: 'clause 4.1', heading: 'Rent' }, DEPOSIT = { quote: 'The deposit is £500 and is held by the agent.', where: 'Lease.pdf, page 1', label: 'paragraph 2', heading: null };
const path = [{ who: 'record', did: 'not asked before' }, { who: 'small', did: 'words and meaning agree on one line' }], res = (more) => ({ question: 'Who pays?', by: 'small', kind: 'answer', line: RENT, near: [RENT, DEPOSIT], why: '', reads: 0, path, entry: null, ...more });
const entry = (by, person = 'Dana Price', from = files) => keep(R.newBook('Q'), { question: 'Who pays?', by, person, files: from, line: RENT, product: 'Sovereign Law' }).entry;
const ask = (more) => res({ by: 'person', kind: 'ask', line: null, why: 'no line it read answers the question', ...more }), x = (r, more) => ({ question: 'Who pays?', files, r, kept: '', todo: 'Load the files, then ask again.', ...more });
const buttons = (html) => [...html.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]);

test('a pasted questionnaire is one question to a line, each once, without its numbers', () => {
  assert.deepEqual(questionsIn('1. Who pays the rent?\n\n (2) When is it due?\n• who pays the RENT\n- Is there a deposit?\n3) 24/7 cover?\n2026 accounts?\n ? \n'), ['who pays the RENT', 'When is it due?', 'Is there a deposit?', '24/7 cover?', '2026 accounts?']);
  assert.deepEqual(questionsIn(''), []); assert.deepEqual(questionsIn(null), []); assert.equal(MOST, 200);
});

test('a card says whose answer it is', () => {
  assert.deepEqual(answerOf(res()), { who: 'the small reader', says: 'Answered by the small reader.' }); assert.deepEqual(answerOf(res({ by: 'deep' })), { who: 'the deeper reader', says: 'Answered by the deeper reader.' });
  assert.deepEqual(answerOf(res({ by: 'person', who: 'Dana Price' })), { who: 'Dana Price', says: 'Answered by Dana Price.' }); assert.equal(answerOf(res({ by: 'person', who: 'Dana Price', kind: 'none' })).says, 'Dana Price says the files do not answer it. The nearest line:');
  assert.equal(answerOf(ask()).says, 'A person decides: no line it read answers the question.'); assert.equal(answerOf(ask({ why: 'the readers are not open' })).says, 'The readers are not open, so these are the nearest lines by words alone.'); assert.equal(answerOf(ask()).who, '');
  const from = (e, kind = 'answer') => answerOf(res({ by: 'record', kind, entry: e }));
  assert.deepEqual(from(entry('deep')), { who: 'the deeper reader', says: 'On the record: answered by the deeper reader, from 1 page.' }); assert.deepEqual(from(entry('person')), { who: 'Dana Price', says: 'On the record: answered by Dana Price, from 1 page.' });
  assert.equal(from(entry('none'), 'none').says, 'On the record: Dana Price says the files do not answer it, from 1 page. The nearest line:'); assert.equal(from(entry('small', '', { ...files, pages: 0 })).says, 'On the record: answered by the small reader, from the record alone.');
});

test('the line under the box says how the run ended', () => {
  const y = (r, more) => outcome([x(r, more)]);
  assert.equal(y(res()), 'Answered, with its line.'); assert.equal(y(res({ by: 'deep', reads: 1 })), 'Answered, with its line. The deeper reader read 1 line.'); assert.equal(y(ask({ reads: 4 })), 'No clear answer. The nearest lines are below. The deeper reader read 4 lines.');
  assert.equal(y(res({ by: 'record', entry: entry('deep') })), 'Answered from the record. Nothing was read again.'); assert.equal(y(ask(), { files: null }), 'Not on the record, and no files are open.');
  const many = [x(res()), x(res({ by: 'deep', reads: 2 })), x(ask({ reads: 4 })), x(res({ by: 'record', entry: entry('deep') }))];
  assert.equal(outcome(many), '4 questions: 3 answered, 1 for a person. The deeper reader read 6 lines.'); assert.equal(outcome(many, 3, true), '4 questions: 3 answered, 1 for a person. The deeper reader read 6 lines. Stopped with 3 left. The first 200 were asked.');
  assert.deepEqual(tallyOf(many), { record: 1, small: 1, deep: 1, person: 1, open: 1, reads: 6 });
});

test('the table holds the words, the place and whose answer it is', () => {
  assert.deepEqual(rowsOf([x(res()), x(ask()), x(res({ by: 'person', kind: 'none', who: 'Dana Price' }))]), [
    { question: 'Who pays?', answer: RENT.quote, where: RENT.where, who: 'the small reader' }, { question: 'Who pays?', answer: '', where: '', who: 'waits for a person' }, { question: 'Who pays?', answer: 'The files do not say.', where: '', who: 'Dana Price' }]);
});

test('what a person may choose: the likeliest line first, and never the answer already given', () => {
  assert.deepEqual(others(res()), [DEPOSIT]); assert.deepEqual(others(ask()), [RENT, DEPOSIT]); assert.deepEqual(others(ask({ line: DEPOSIT, near: [RENT] })), [DEPOSIT, RENT]);
  assert.deepEqual(others(res({ near: [{ ...RENT, where: 'Copy.pdf, page 1' }] })).length, 1); assert.deepEqual(others(res({ near: [{ ...RENT }] })), []);
});

test('the buttons on a card are the ones that make sense for it', () => {
  assert.deepEqual(buttons(cardOf(x(res()))), ['keep', 'line', 'words', 'none']);
  assert.deepEqual(buttons(cardOf(x(ask()))), ['line', 'line', 'words', 'none', 'waiting']);
  const empty = cardOf(x(ask({ near: [] }))); assert.deepEqual(buttons(empty), ['words']); assert.ok(empty.includes('No line here is near it.')); assert.ok(!cardOf(x(ask())).includes('No line here is near it.'));
  assert.deepEqual(buttons(cardOf(x(ask(), { files: null }))), []); assert.ok(cardOf(x(ask(), { files: null })).includes('Load the files, then ask again.'));
  assert.deepEqual(buttons(cardOf(x(res({ by: 'record', entry: entry('deep') })))), ['again', 'drop']); assert.deepEqual(buttons(cardOf(x(res({ by: 'record', entry: entry('deep') }), { files: null }))), ['drop']);
  const done = cardOf(x(res(), { kept: 'Kept on the record for Q.' })); assert.deepEqual(buttons(done), []); assert.ok(done.includes('Kept on the record for Q.'));
  assert.ok(cardOf(x(ask())).includes('ask-card wait')); assert.ok(!cardOf(x(res())).includes('ask-card wait')); assert.match(cardOf(x(ask({ line: DEPOSIT, near: [RENT] }))), /500[\s\S]*data-k="0"[\s\S]*monthly[\s\S]*data-k="1"/);
  assert.ok(cardOf(x(res())).includes('<b>Small reader:</b> words and meaning agree on one line.')); assert.ok(cardOf(x(res())).includes('Lease.pdf, page 1 · clause 4.1, Rent'));
});

test('a product that shows the answer itself gets the way there and the buttons alone', () => {
  const bare = cardOf(x(res()), true); assert.ok(!bare.includes('<h4>')); assert.ok(!bare.split('<details>')[0].includes(RENT.quote)); assert.ok(bare.includes('Answered by the small reader.')); assert.deepEqual(buttons(bare), ['keep', 'line', 'words', 'none']);
  for (const [kind, says] of [['answer', 'Answered by Dana Price.'], ['none', 'Dana Price says the files do not answer it.']]) { const chosen = cardOf(x(res({ by: 'person', who: 'Dana Price', kind }), { kept: 'Kept on the record for Q.' }), true); assert.ok(chosen.split('<details>')[0].includes(RENT.quote), 'the line a person chose is nowhere else on the page'); assert.ok(chosen.includes(says)); assert.ok(!chosen.includes('<h4>')); }
  const asks = cardOf(x(ask()), true); assert.ok(!asks.includes('A person decides')); assert.deepEqual(buttons(asks), ['line', 'line', 'words', 'none', 'waiting']);
});

test('words from a file, a question or a name are shown as words', () => {
  const bad = '"><img src=x onerror=alert(1)>\'&', line = { quote: bad, where: bad, label: bad, heading: bad }, all = [cardOf(x(res({ line, near: [line, { ...line, where: `${bad}2` }], path: [{ who: 'small', did: bad }] }), { question: bad })), cardOf(x(ask({ line, why: bad, near: [] }), { question: bad })), cardOf(x(ask(), { files: null, todo: bad })), cardOf(x(res(), { kept: bad })), cardOf(x(res({ by: 'person', who: bad }))), lineSays({ claim: { s: bad, p: `was answered by ${bad}, a person, from 1 page (set ${SET})` } })];
  for (const html of all) { assert.ok(!html.includes('<img'), html); assert.ok(html.includes('&lt;img')); }
  assert.equal(esc(null), ''); assert.equal(esc(`<&>"'`), '&lt;&amp;&gt;&quot;&#39;'); assert.equal(count(1, 'line'), '1 line'); assert.equal(count(0, 'line'), '0 lines'); assert.equal(count(2, 'was', 'were'), '2 were');
});

test('a question on the record reads as one in the panel’s list', () => {
  assert.equal(lineSays(entry('small')), '<b>Who pays?</b> Answered by the small reader, from 1 page.'); assert.equal(lineSays(entry('person')), '<b>Who pays?</b> Answered by Dana Price, from 1 page.');
  assert.equal(lineSays(entry('none')), '<b>Who pays?</b> Dana Price says 1 page does not answer it. This is the nearest line.'); assert.equal(lineSays(entry('none', 'Dana Price', { ...files, pages: 12 })), '<b>Who pays?</b> Dana Price says 12 pages do not answer it. This is the nearest line.'); assert.equal(lineSays(entry('none', 'Dana Price', { ...files, pages: 0 })), '<b>Who pays?</b> Dana Price says the record alone does not answer it. This is the nearest line.');
  assert.equal(lineSays(entry('waiting')), '<b>Who pays?</b> It waits for a person. This is the nearest line.'); assert.equal(lineSays({ claim: { s: 'a', p: 'is evidenced by the line' } }), ''); assert.equal(lineSays(null), '');
});

test('pasted words are found on the page that holds them, whole', () => {
  assert.deepEqual(find(files, '  The deposit is £500 and is\nheld by the agent. '), { quote: 'The deposit is £500 and is held by the agent.', where: 'Lease.pdf, page 1' });
  for (const w of ['', '  ', null, 'he Tenant shall pay', 'The deposit is £600']) assert.equal(find(files, w), null);
  assert.equal(find({ list: [{ where: 'a', text: 'party' }, { where: 'b', text: 'a part of it' }] }, 'part').where, 'b');
});

test('a row of a table is shown with its column names under it; any other line needs none', () => {
  const row = { id: 3, quote: 'Customer portal,IT Manager,22', where: 'access.csv, page 1', label: 'row 2', heading: null, text: 'System: Customer portal; Owner: IT <b>Manager</b>; Rights: 22' }, ask = (l) => cardOf({ question: 'Who owns it?', files: {}, kept: '', r: { by: 'deep', kind: 'answer', line: l, near: [], reads: 1, why: '', path: [] } });
  const t = ask(row); assert.ok(t.includes('<blockquote>Customer portal,IT Manager,22</blockquote><p class="ask-row">System: Customer portal; Owner: IT &lt;b&gt;Manager&lt;/b&gt;; Rights: 22</p>')); assert.ok(t.includes('access.csv, page 1 · row 2'));
  for (const l of [{ ...row, label: 'paragraph 2' }, { ...row, text: row.quote }, { ...row, text: undefined }, { ...row, label: undefined }]) assert.ok(!ask(l).includes('ask-row'));
  assert.ok(cardOf({ question: 'q', files: {}, kept: '', r: { by: 'person', kind: 'ask', line: null, near: [row], reads: 0, why: 'x', path: [] } }).includes('class="ask-row"'));
});

test('the fold says what the rule in use does, and what was measured once it has been', () => {
  const at = (use, more) => how('', { ...RULE, use, ...more }).replace(/<[^>]+>/g, ''), open = at('entropy'), plain = at('fixed'); assert.equal(how(''), how('', RULE));
  const bare = at('fixed', { fixed: { ...RULE.fixed, agree: 0 } }); assert.ok(open.includes('one at a time, at most four, and stops early only when it is sure. A yes is clear when its score, raised where words and meaning agree, passes a mark fixed before the test. Nothing is stated without one.')); assert.ok(open.includes('measured as entropy, the estate’s reading of GEP by Gary W. Floyd.')); assert.ok(bare.includes('one at a time, at most four, and stops at the first clear yes. A yes is clear when its score passes a mark fixed before the test. Nothing is stated without one.')); assert.equal(plain.includes('raised where words and meaning agree'), RULE.fixed.agree > 0); assert.ok(!plain.includes('entropy')); assert.ok(at('fixed', { depth: 6 }).includes('at most six,'));
  for (const t of [open, plain]) { assert.ok(!/undefined|null|NaN/.test(t)); assert.ok(t.includes('It never answers by itself.')); assert.ok(t.includes('Press Keep under an answer and it is saved here.')); assert.ok(t.includes('If the answer takes more than one line, ask for each part.')); assert.ok(t.split('\n').every((p) => p.split(/\s+/).length <= 50), 'no wall of words'); } assert.ok(how('It was right 9 times in 10.').includes('<p>It was right 9 times in 10.</p>'));
  assert.deepEqual(Object.keys(STEPS), ['record', 'small', 'deep', 'person']); assert.equal(KEPT, 'on the record');
});
