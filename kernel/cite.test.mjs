// cite.test.mjs — the general checker, attacked. The question these ask is not "does it pass a true claim" but
// "can anything unsupported get past it", because that is the only way a trust rail fails that matters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citeChecker, readsBack, locate, runIn, DOMAIN } from './cite.mjs';

const DOC = [
  'clause 14.1 The landlord shall keep the structure and exterior in repair.',
  'clause 14.2 The tenant shall pay the water charges each quarter.',
  'clause 15 Notice shall be given in writing to the address in clause 2.',
  'clause 16 The deposit is one thousand two hundred pounds.',
].join('\n');
const SOURCES = { 'Tenancy agreement, 14 March 2024': DOC };
const check = citeChecker({ sources: SOURCES, owner: 'Acme Ltd' });
const rec = (o, provenance = 'Tenancy agreement, 14 March 2024', check_method = 'clause 14.2', s = 'clause 14.2', p = 'says') =>
  ({ claim: { s, p, o }, provenance, check_method, status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });

test('a true claim, quoted at a real place, is retained with its quote', () => {
  const r = check(rec('The tenant shall pay the water charges each quarter'));
  assert.equal(r.held_as, 'retained');
  assert.match(r.quote, /tenant shall pay the water charges/);
});

test('THE PARTY SWAP: every word present, the claim reversed — refused', () => {
  // both parties are in this document, so a bag of words scores this highly. It must still be refused.
  const r = check(rec('The landlord shall pay the water charges each quarter', 'Tenancy agreement, 14 March 2024', 'Tenancy agreement, 14 March 2024'));
  assert.equal(r.held_as, 'refused', r.why);
});

test('THE NUMBER SWAP: a real clause, a changed figure — refused', () => {
  const r = check(rec('The deposit is two thousand four hundred pounds', 'Tenancy agreement, 14 March 2024', 'clause 16', 'clause 16'));
  assert.equal(r.held_as, 'refused', r.why);
});

test('THE NEGATION: the source says shall, the claim says shall not — refused', () => {
  const r = check(rec('The tenant shall not pay the water charges each quarter'));
  assert.equal(r.held_as, 'refused', r.why);
});

test('A SOURCE THIS OWNER DOES NOT HOLD is refused, never checked against another owner\'s', () => {
  const r = check(rec('The deposit is five thousand pounds', 'Side letter, 2 June 2025', 'clause 9'));
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /holds no source/);
});

test('ONE STORE PER OWNER: two checkers cannot see each other\'s sources', () => {
  const mine = citeChecker({ sources: { 'My notes': 'the roof was fixed on 2 May' }, owner: 'Simon' });
  const theirs = citeChecker({ sources: { 'Their notes': 'the boiler was fixed on 3 May' }, owner: 'Acme Ltd' });
  assert.equal(mine(rec('the boiler was fixed on 3 May', 'Their notes', 'Their notes', 'the boiler', 'was')).held_as, 'refused');
  assert.equal(theirs(rec('the roof was fixed on 2 May', 'My notes', 'My notes', 'the roof', 'was')).held_as, 'refused');
  assert.equal(mine(rec('the roof was fixed on 2 May', 'My notes', 'My notes', 'the roof', 'was')).held_as, 'retained');
});

test('a place that is not in the document is refused, not held', () => {
  const r = check(rec('The tenant shall pay the water charges', 'Tenancy agreement, 14 March 2024', 'clause 99', 'clause 99'));
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /points at no part/);
});

test('an empty or missing provenance is refused', () => {
  assert.equal(check(rec('anything at all', '', 'clause 1')).held_as, 'refused');
  assert.equal(check(rec('', 'Tenancy agreement, 14 March 2024', 'clause 14.2')).held_as, 'refused');
});

test('garbage never throws: it earns a refusal', () => {
  for (const bad of [null, undefined, 0, '', [], {}, { claim: null }, { claim: {} }, { claim: { s: 1, p: 2, o: 3 } }]) {
    const r = check(bad);
    assert.equal(r.held_as, 'refused');
    assert.equal(typeof r.why, 'string');
  }
});

test('a hostile record with getters that throw earns a refusal', () => {
  const nasty = { get claim() { throw new Error('boom'); }, provenance: 'x', check_method: 'y' };
  assert.equal(check(nasty).held_as, 'refused');
});

test('locate: pages, lines and named parts, and null when they are not there', () => {
  assert.match(locate(DOC, 'clause 16'), /one thousand two hundred/);
  assert.equal(locate(DOC, 'clause 99'), null);
  assert.match(locate('a\nb\nc', 'line 2'), /b/);
  assert.equal(locate('a\nb', 'line 7'), null);
  assert.match(locate('one\fTWO\fthree', 'page 2'), /TWO/);
  assert.equal(locate('one\ftwo', 'page 9'), null);
  assert.equal(locate('', 'clause 1'), null);
  assert.equal(locate(DOC, 'no part named here'), DOC);     // the whole source when no part is named
});

test('readsBack: verbatim and in-order pass; a bag of the same words does not', () => {
  assert.equal(readsBack('the tenant shall pay', 'the tenant shall pay').ok, true);
  assert.equal(readsBack('the tenant shall pay the charges', 'tenant shall pay').ok, true);
  assert.equal(readsBack('the tenant shall pay. the landlord shall repair.', 'the landlord shall pay').ok, false);
  assert.equal(readsBack('', 'x').ok, false);
  assert.equal(readsBack('x', '').ok, false);
});

test('the domain says what it is, for the record each check writes', () => {
  assert.equal(DOMAIN.id, 'cite/1');
  assert.equal(typeof DOMAIN.method, 'string');
});

// ── the boundaries the mutation gate named: each of these fails if one comparison or guard is nudged ──

test('locate: the first and the last page, and one past each', () => {
  const d = 'ONE\fTWO\fTHREE';
  assert.match(locate(d, 'page 1'), /ONE/);
  assert.match(locate(d, 'page 3'), /THREE/);
  assert.equal(locate(d, 'page 4'), null);
  assert.equal(locate(d, 'page 0'), null);          // i >= 0 — page 0 is not a page
});

test('locate: the first and the last line, and one past each', () => {
  const d = 'a\nb\nc';
  assert.match(locate(d, 'line 1'), /a/);
  assert.match(locate(d, 'line 3'), /c/);
  assert.equal(locate(d, 'line 4'), null);
  assert.equal(locate(d, 'line 0'), null);
  assert.match(locate('only one row', 'row 1'), /only one row/);
});

test('locate: a one-page source ignores a page number and gives the whole source', () => {
  assert.equal(locate('no form feed here', 'page 2'), 'no form feed here');   // pages.length > 1 is the guard
});

test('readsBack: a run exactly as long as the sentence, and one word longer', () => {
  assert.equal(readsBack('tenant pays water', 'tenant pays water').ok, true);        // need.length === hay.length
  assert.equal(readsBack('tenant pays water', 'tenant pays water quarterly').ok, false); // need.length > hay.length
  assert.equal(readsBack('tenant pays water quarterly', 'tenant pays water').ok, true);
});

test('readsBack: an empty claim matches nothing, and an empty claim is not "everything"', () => {
  assert.equal(readsBack('anything', '   ').ok, false);                 // need.length === 0 must not pass
  assert.equal(readsBack('   ', 'anything').ok, false);
});

test('readsBack: a mismatch at the LAST word of the run is still a mismatch', () => {
  assert.equal(readsBack('the tenant shall pay the water charges', 'tenant shall pay the water bills').ok, false);
});

test('readsBack: the verbatim path needs the claim actually present, not merely non-empty', () => {
  const r = readsBack('the tenant shall pay the water charges each quarter', 'water charges');
  assert.equal(r.ok, true);
  assert.equal(r.coverage, 1);
  assert.match(r.quote, /tenant shall pay/);       // it quotes the SENTENCE, not the fragment
});

test('readsBack: words all present but out of order says so, and does not say words are missing', () => {
  const r = readsBack('the tenant shall pay the water charges. the landlord shall repair.', 'the landlord shall pay the water charges');
  assert.equal(r.ok, false);
  assert.match(r.why, /do not read back in order|not this sense/);
  assert.doesNotMatch(r.why, /are not in it/);     // missing.length === 0 takes the other branch
});

test('readsBack: a claim whose words are simply absent names them', () => {
  const r = readsBack('the tenant shall pay the water charges', 'the freeholder shall insure the building');
  assert.equal(r.ok, false);
  assert.match(r.why, /are not in it/);
  assert.match(r.why, /freeholder|insure|building/);
});

test('the owner is named in a refusal, and defaults when none is given', () => {
  const named = citeChecker({ sources: { 'A': 'x' }, owner: 'Acme Ltd' });
  const plain = citeChecker({ sources: { 'A': 'x' } });
  assert.match(named(rec('y', 'Nowhere', 'clause 1')).why, /Acme Ltd holds no source/);
  assert.match(plain(rec('y', 'Nowhere', 'clause 1')).why, /this owner holds no source/);
});

test('the source is found by its exact name first, then by a name that contains it', () => {
  const c = citeChecker({ sources: { 'Tenancy agreement, 14 March 2024': DOC }, owner: 'o' });
  assert.equal(c(rec('The tenant shall pay the water charges each quarter', 'Tenancy agreement, 14 March 2024', 'clause 14.2')).held_as, 'retained');
  assert.equal(c(rec('The tenant shall pay the water charges each quarter', 'Tenancy agreement', 'clause 14.2')).held_as, 'retained');
  assert.equal(c(rec('The tenant shall pay the water charges each quarter', 'Completely different paper', 'clause 14.2')).held_as, 'refused');
});

test('a checker with no sources at all refuses everything, and does not throw', () => {
  const empty = citeChecker({ sources: {} });
  assert.equal(empty(rec('anything', 'anything', 'anywhere')).held_as, 'refused');
  assert.equal(citeChecker(null)(rec('a', 'b', 'c')).held_as, 'refused');
  assert.equal(citeChecker(undefined)(rec('a', 'b', 'c')).held_as, 'refused');
});

test('a record that is an array, or whose claim is an array, is refused', () => {
  assert.equal(check([]).held_as, 'refused');
  assert.equal(check({ claim: [], provenance: 'Tenancy agreement, 14 March 2024', check_method: 'clause 14.2' }).held_as, 'refused');
});

test('a non-string claim object is read as text, never trusted as one', () => {
  const r = check({ claim: { s: 'clause 14.2', p: 'says', o: 12345 }, provenance: 'Tenancy agreement, 14 March 2024', check_method: 'clause 14.2', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(r.held_as, 'refused');
});

test('a retained check reports the quote, the source and the manifest the store writes by', () => {
  const r = check(rec('The tenant shall pay the water charges each quarter'));
  assert.equal(r.held_as, 'retained');
  assert.equal(r.source, 'Tenancy agreement, 14 March 2024');
  assert.equal(r.manifest.retained_provisional_assertions, 1);
  assert.equal(r.manifest.database_writes, 1);
  assert.equal(citeChecker({ sources: {} })(rec('x', 'y', 'z')).manifest.database_writes, 0);
});

// ── the last eight the gate named: the verbatim path was short-circuiting the order path in the tests above ──

test('runIn: a run at the very end, a need as long as the haystack, and one longer', () => {
  assert.equal(runIn(['a', 'b', 'c'], ['b', 'c']), 1);        // ends exactly at the end: i + need.length <= hay.length
  assert.equal(runIn(['a', 'b', 'c'], ['a', 'b', 'c']), 0);   // need.length === hay.length must still match
  assert.equal(runIn(['a', 'b'], ['a', 'b', 'c']), -1);       // need longer than hay
  assert.equal(runIn(['a', 'b', 'c'], ['a', 'b']), 0);        // a run followed by more words still matches
  assert.equal(runIn(['a', 'b', 'c'], []), -1);               // an empty need matches nothing
  assert.equal(runIn([], ['a']), -1);
  assert.equal(runIn(['a', 'x', 'c'], ['a', 'b', 'c']), -1);  // a mismatch in the middle
  assert.equal(runIn(['a', 'b', 'x'], ['a', 'b', 'c']), -1);  // a mismatch at the LAST word of the run
});

test('readsBack by ORDER not verbatim: a run that ends at the end of the sentence', () => {
  // not verbatim (the source has no "the" before water), so this can only pass through the in-order run
  const r = readsBack('the roof leaks. the landlord shall pay water', 'landlord shall pay the water');
  assert.equal(r.ok, true, r.why);
  assert.match(r.quote, /landlord shall pay water/);
});

test('readsBack by ORDER not verbatim: a run at the start with more words after it', () => {
  const r = readsBack('tenant shall pay water charges every quarter', 'tenant shall pay the water');
  assert.equal(r.ok, true, r.why);
});

test('readsBack: an empty passage or an empty claim says there is nothing to read', () => {
  assert.equal(readsBack('', 'the tenant shall pay').why, 'there is nothing to read');
  assert.equal(readsBack('the tenant shall pay', '').why, 'there is nothing to read');
  assert.equal(readsBack('', '').why, 'there is nothing to read');
});

test('a claim that ADDS a negation and one that DROPS one are told apart in words', () => {
  const src = { 'Doc': 'The tenant shall pay the water charges.' };
  const c = citeChecker({ sources: src, owner: 'o' });
  const added = c(rec('The tenant shall not pay the water charges', 'Doc', 'Doc'));
  assert.equal(added.held_as, 'refused');
  assert.match(added.why, /adds a negation \(not\)/);

  const src2 = { 'Doc2': 'The tenant shall not pay the water charges.' };
  const c2 = citeChecker({ sources: src2, owner: 'o' });
  const dropped = c2(rec('The tenant shall pay the water charges', 'Doc2', 'Doc2'));
  assert.equal(dropped.held_as, 'refused');
  assert.match(dropped.why, /drops a negation the source makes/);
});

test('a record whose claim is not an object is named as unreadable, not as a failed check', () => {
  const r = check({ claim: 'not an object', provenance: 'Tenancy agreement, 14 March 2024', check_method: 'clause 14.2' });
  assert.equal(r.held_as, 'refused');
  assert.equal(r.why, 'that is not a record this checker can read');
  const r2 = check(null);
  assert.equal(r2.why, 'that is not a record this checker can read');
});

test('a claim or a provenance that is not text is refused in its own words, never coerced into a match', () => {
  // The mutation gate found this: if the text guard stops coercing, a provenance of [] folds to '' and then
  // matches the FIRST source this owner holds by the contains-rule — an uncited claim checked against a real
  // document. Each of these must refuse, and must refuse for the stated reason.
  const c = citeChecker({ sources: { 'Tenancy agreement, 14 March 2024': DOC }, owner: 'Acme Ltd' });
  const mk = (o, provenance) => ({ claim: { s: 'clause 14.2', p: 'says', o }, provenance, check_method: 'clause 14.2', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });

  assert.equal(c(mk([], 'Tenancy agreement, 14 March 2024')).why, 'the claim says nothing to check');
  assert.equal(c(mk('', 'Tenancy agreement, 14 March 2024')).why, 'the claim says nothing to check');

  for (const empty of [[], '', null, undefined]) {
    const r = c(mk('The tenant shall pay the water charges each quarter', empty));
    assert.equal(r.held_as, 'refused');
    assert.equal(r.why, 'the claim names no source, so there is nothing to read it back from', 'provenance ' + JSON.stringify(empty));
  }
});

// ── the figure rule: a page's numbers, checked against the receipt each one cites ──
import { figureReadsBack, isFigure } from './cite.mjs';

const RECEIPT = { 'receipt: the verifier set': 'Right, of 144 sealed problems it had never seen: 139. Fake answers that fooled the checker: 0, out of 26,086 we threw at it.' };
const pageCheck = citeChecker({ sources: RECEIPT, owner: 'this page' });
const fig = (n, counts) => ({ claim: { s: counts, p: 'is shown on this page as', o: n }, provenance: 'receipt: the verifier set', check_method: 'read it back from the receipt', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });

test('a figure that is in its receipt, as what the page says it counts, is retained', () => {
  const r = pageCheck(fig('139', 'Right, of 144 sealed problems it had never seen.'));
  assert.equal(r.held_as, 'retained', r.why);
  assert.equal(r.rule, 'figure');
  assert.match(r.why, /100% of its words/);
});

test('THE WRONG FIGURE, cited to the RIGHT receipt — refused', () => {
  for (const wrong of ['140', '138', '1390', '13.9', '99']) {
    const r = pageCheck(fig(wrong, 'Right, of 144 sealed problems it had never seen.'));
    assert.equal(r.held_as, 'refused', `${wrong}: ${r.why}`);
  }
});

test('THE RIGHT FIGURE against the WRONG MEANING — refused', () => {
  // 139 is genuinely in this receipt, but not as the number of fake answers that fooled the checker
  const r = pageCheck(fig('139', 'Fake answers that fooled the checker, out of 26,086 we threw at it.'));
  assert.equal(r.held_as, 'refused', r.why);
  assert.match(r.why, /not as what the page says it counts/);
});

test('a figure that is nowhere in the receipt says exactly that', () => {
  const r = pageCheck(fig('7777', 'Right, of 144 sealed problems it had never seen.'));
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /is not in the source at all/);
});

test('figures are read past commas, spaces, currency and percent signs', () => {
  assert.equal(isFigure('26,086'), true);
  assert.equal(isFigure('1 503 144'), true);
  assert.equal(isFigure('£1,200'), true);
  assert.equal(isFigure('97.6%'), true);
  assert.equal(isFigure('4.41x'), true);
  assert.equal(isFigure('0'), true);
  assert.equal(isFigure('-3'), true);
  assert.equal(isFigure('the tenant shall pay'), false);
  assert.equal(isFigure(''), false);
  assert.equal(isFigure('%'), false);          // a sign with no digits is not a figure
  assert.equal(isFigure(null), false);
  assert.equal(isFigure({}), false);
});

test('a comma-written figure matches a plainly written one and the other way round', () => {
  const src = { 'r': 'Planted bugs caught across these builds: 26086.' };
  const c = citeChecker({ sources: src, owner: 'o' });
  const mk = (n) => ({ claim: { s: 'Planted bugs caught across these builds', p: 'is', o: n }, provenance: 'r', check_method: 'r', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(c(mk('26,086')).held_as, 'retained');
  assert.equal(c(mk('26 086')).held_as, 'retained');
  assert.equal(c(mk('26086')).held_as, 'retained');
  assert.equal(c(mk('26087')).held_as, 'refused');
});

test('figureReadsBack: nothing to read, and a subject with no words of its own', () => {
  assert.equal(figureReadsBack('', '1', 'x').why, 'there is nothing to read');
  assert.equal(figureReadsBack('x', '', 'y').why, 'there is nothing to read');
  // no content words in the subject: the figure alone must still be present
  assert.equal(figureReadsBack('the total is 12', '12', '').ok, true);
  assert.equal(figureReadsBack('the total is 12', '13', '').ok, false);
});

test('the receipt says which rule ran, so nobody has to guess', () => {
  assert.equal(pageCheck(fig('139', 'Right, of 144 sealed problems it had never seen.')).rule, 'figure');
  const prose = citeChecker({ sources: { 'd': 'The tenant shall pay the water charges.' }, owner: 'o' });
  assert.equal(prose({ claim: { s: 'clause 14.2', p: 'says', o: 'The tenant shall pay the water charges' }, provenance: 'd', check_method: 'd', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) }).rule, 'passage');
});

test('EXACTLY at the bar passes: three of four words is 0.75, which is the bar, not below it', () => {
  // coverage('alpha beta gamma delta', 'alpha beta gamma 12') === 0.75 === MIN_COVERAGE
  const at = figureReadsBack('alpha beta gamma 12', '12', 'alpha beta gamma delta');
  assert.equal(at.coverage, 0.75);
  assert.equal(at.ok, true, 'a figure exactly at the bar must be retained, not refused');
  const below = figureReadsBack('alpha beta 12', '12', 'alpha beta gamma delta');
  assert.equal(below.coverage, 0.5);
  assert.equal(below.ok, false);
});

test('when two sentences carry the figure equally well, the FIRST is quoted', () => {
  const two = figureReadsBack('alpha beta gamma 12 here. alpha beta gamma 12 there.', '12', 'alpha beta gamma');
  assert.equal(two.ok, true);
  assert.match(two.quote, /here/);
  assert.doesNotMatch(two.quote, /there/);
});

test('a phrase that merely contains a number is not a figure, and takes the passage rule', () => {
  assert.equal(isFigure('abc123'), false);
  assert.equal(isFigure('144 sealed problems'), false);
  assert.equal(isFigure('clause 14.2'), false);
  assert.equal(isFigure('the 26,086 attacks'), false);
  // and it is really routed to the passage rule, not the figure rule
  const c = citeChecker({ sources: { 'd': 'we threw 26,086 attacks at it and none got through' }, owner: 'o' });
  const r = c({ claim: { s: 'the attacks', p: 'were', o: 'the 26,086 attacks' }, provenance: 'd', check_method: 'd', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(r.rule === 'figure', false, 'a phrase with a number in it must not take the figure rule');
});

// ── a machine-readable receipt: the figure at a named place, and what that does and does not earn ──
import { asLines, figureInData } from './cite.mjs';

const RUN = JSON.stringify({ v: 'run/2', u1: { bpcCarried: 2.74, bpcFrozen: 3.11 }, u2: { rightAlone: 0.77, toBigNode: 0.21 }, topics: ['Lysis pg1579'] });

test('asLines reads JSON as key paths, opens camelCase, and says no to things that are not JSON', () => {
  const l = asLines(RUN);
  assert.ok(l.some((x) => x === 'u1 bpc Carried = 2.74'), l.slice(0, 5).join(' | '));
  assert.ok(l.some((x) => x.startsWith('topics 0 =')));
  assert.equal(asLines('not json at all'), null);
  assert.equal(asLines(''), null);
  assert.equal(asLines('{ broken'), null);
  assert.equal(asLines('"a string"'), null);
  assert.equal(asLines('42'), null);
  assert.equal(asLines(null), null);
});

test('a figure in a machine-readable receipt is OUTSTANDING, never retained on the page\'s own wording', () => {
  const c = citeChecker({ sources: { 'receipt: the recorded run': RUN }, owner: 'this page' });
  const r = c({ claim: { s: 'bits per character on notes it had not read', p: 'is shown on this page as', o: '2.74' }, provenance: 'receipt: the recorded run', check_method: 'read it back from data/run.json', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(r.held_as, 'outstanding');
  assert.equal(r.verdict, 'PENDING');
  assert.equal(r.rule, 'figure-in-data');
  assert.match(r.why, /never says in words what it counts/);
  assert.match(r.quote, /2\.74/);
  assert.equal(r.manifest.retained_provisional_assertions, 0, 'outstanding writes nothing');
});

test('A FIGURE THAT IS NOT IN THE RECEIPT IS STILL REFUSED, machine-readable or not', () => {
  const c = citeChecker({ sources: { 'r': RUN }, owner: 'o' });
  const r = c({ claim: { s: 'anything at all', p: 'is', o: '9.99' }, provenance: 'r', check_method: 'r', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /is not in the receipt at all/);
});

test('when the receipt\'s own key names what the page counts, the figure IS retained', () => {
  const named = JSON.stringify({ 'planted bugs caught': 675 });
  const c = citeChecker({ sources: { 'r': named }, owner: 'o' });
  const r = c({ claim: { s: 'planted bugs caught', p: 'is', o: '675' }, provenance: 'r', check_method: 'r', status: 'provisional', confidence: 0, sha256: 'a'.repeat(64) });
  assert.equal(r.held_as, 'retained', r.why);
  assert.match(r.why, /names what the page says it counts/);
});

test('figureInData: the best-covering line is chosen, and an empty figure reads nothing', () => {
  const lines = asLines(JSON.stringify({ alpha: { beta: 5 }, gamma: { delta: 5 } }));
  assert.match(figureInData(lines, '5', 'alpha beta').quote, /alpha beta/);
  assert.match(figureInData(lines, '5', 'gamma delta').quote, /gamma delta/);
  assert.equal(figureInData(lines, '', 'x').why, 'there is nothing to read');
  assert.equal(figureInData(lines, '7', 'x').ok, false);
  // no words to go on: present at a named place is all that can be said
  assert.equal(figureInData(lines, '5', '').ok, true);
});

test('the boundaries of the machine-readable path, each one named by the gate', () => {
  // exactly at the bar is retained, just under it is outstanding
  const lines = ['alpha beta gamma delta = 12'];
  assert.equal(figureInData(lines, '12', 'alpha beta gamma zeta').coverage, 0.75);
  assert.equal(figureInData(lines, '12', 'alpha beta gamma zeta').held, 'retained');
  assert.equal(figureInData(['alpha beta = 12'], '12', 'alpha beta gamma zeta').held, 'outstanding');

  // when two lines cover equally, the FIRST is kept
  const tie = ['alpha beta = 5 first', 'alpha beta = 5 second'];
  assert.match(figureInData(tie, '5', 'alpha beta').quote, /first/);
  assert.doesNotMatch(figureInData(tie, '5', 'alpha beta').quote, /second/);

  // an empty string is not JSON, and neither is a bare array of nothing-objects
  assert.equal(asLines('   '), null);
  assert.deepEqual(asLines('[]'), []);
  assert.deepEqual(asLines('{}'), []);
  assert.equal(asLines('[1,2]').length, 2);

  // a figure that is only in the KEY and not in the value is still at a named place
  assert.equal(figureInData(['clause 14 says = nothing numeric'], '14', 'clause').ok, true);
  // and one that is in neither is not
  assert.equal(figureInData(['clause says = nothing numeric'], '14', 'clause').ok, false);
});
