// elements.test.mjs — the first domain reads both real sources whole, answers each claim the way its rule says
// (supports, contradicts, silent), compares decimals exactly, reads plain sentences into the one claim shape, names
// every subject a claim mentions, splits by a fixed hash, and never throws on garbage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import E from '../kernel/elements.mjs';

const P = E.parsePubchem(readFileSync(new URL('../sources/pubchem-periodic-table.json', import.meta.url), 'utf8'));
const W = E.parseWikidata(readFileSync(new URL('../sources/wikidata-elements.json', import.meta.url), 'utf8'));
const c = (subject, relation, value) => ({ subject, relation, value });
const pc = (rows) => JSON.stringify({ Table: { Columns: { Column: ['AtomicNumber', 'Symbol', 'Name', 'AtomicWeight'] }, Row: rows.map((r) => ({ Cell: r })) } });
const wd = (bindings) => JSON.stringify({ results: { bindings } });
const lit = (v) => ({ value: v });
const D = E.DALTON;

test('both real sources are read whole: 118 elements each, first and last included, no problems', () => {
  assert.equal(Object.keys(P.rows).length, 118); assert.deepEqual(P.problems, []);
  assert.equal(Object.keys(W.rows).length, 118); assert.deepEqual(W.problems, []);
  assert.deepEqual([P.rows[1].symbol, P.rows[118].symbol, W.rows[1].name, W.rows[118].symbol], [['H'], ['Og'], ['hydrogen'], ['Og']]);
});

test('claimOf keeps one shape and refuses everything else', () => {
  assert.deepEqual(E.claimOf(c(26, 'symbol', ' Fe ')), c(26, 'symbol', 'Fe'));
  assert.deepEqual(E.claimOf(c(1, 'name', 'x')), c(1, 'name', 'x'));
  assert.deepEqual(E.claimOf(c(118, 'weight', '1')), c(118, 'weight', '1'));
  assert.deepEqual(E.claimOf(c(5, 'name', 'a'.repeat(64))).value.length, 64);
  for (const bad of [null, undefined, 'Fe', 7, c(0, 'symbol', 'X'), c(119, 'symbol', 'X'), c(2.5, 'symbol', 'X'), c('26', 'symbol', 'Fe'), c(26, 'colour', 'grey'), c(26, 'symbol', '  '), c(26, 'symbol', 7), c(5, 'name', 'a'.repeat(65))]) assert.equal(E.claimOf(bad), null, JSON.stringify(bad));
});

test('a stated decimal is the interval its digits allow, compared exactly, touching counts as meeting', () => {
  assert.deepEqual(E.interval('55.84'), { lo: 55835n, hi: 55845n, s: 3 });
  assert.deepEqual(E.interval('12'), { lo: 115n, hi: 125n, s: 1 });
  for (const bad of ['', '1.', '.5', '-1', '1e3', 'abc', null, 12]) assert.equal(E.interval(bad), null, String(bad));
  assert.equal(E.meets(E.interval('1.0'), E.interval('1.1')), true, '0.95 to 1.05 touches 1.05 to 1.15');
  assert.equal(E.meets(E.interval('1.1'), E.interval('1.0')), true, 'the same, the other way round');
  assert.equal(E.meets(E.interval('1.0'), E.interval('1.2')), false);
  assert.equal(E.meets(E.interval('1.2'), E.interval('1.0')), false);
  assert.equal(E.meets(E.interval('2'), E.interval('2.4')), true, 'different scales');
  assert.equal(E.meets(null, E.interval('1')), false); assert.equal(E.meets(E.interval('1'), null), false); assert.equal(E.meets(null, null), false);
});

test('the real sources answer as their rules say', () => {
  const both = (claim) => [E.answer(P, claim), E.answer(W, claim)];
  assert.deepEqual(both(c(26, 'symbol', 'Fe')), ['supports', 'supports']);
  assert.deepEqual(both(c(26, 'symbol', 'fe')), ['contradicts', 'contradicts'], 'a symbol is compared letter for letter');
  assert.deepEqual(both(c(26, 'name', 'IRON')), ['supports', 'supports'], 'a name in any case');
  assert.deepEqual(both(c(13, 'name', 'Aluminum')), ['supports', 'contradicts'], 'two sources, two spellings');
  assert.deepEqual(both(c(26, 'weight', '55.845')), ['supports', 'supports']);
  assert.deepEqual(both(c(6, 'weight', '14.007')), ['contradicts', 'contradicts']);
  assert.deepEqual(both(c(26, 'weight', 'heavy')), ['silent', 'silent'], 'a weight that is not a decimal is not compared');
  assert.deepEqual(both(null), ['silent', 'silent']);
});

test('PubChem: rows outside 1 to 118 are problems, empty cells say nothing, a broken file says so', () => {
  const t = E.parsePubchem(pc([['1', 'H', 'Hydrogen', '1.0080'], ['118', 'Og', 'Oganesson', ''], ['0', 'Nn', 'Neutronium', '1'], ['119', 'Uue', 'Ununennium', '1'], ['x', 'Q', 'Q', '1'], ['2', '', 'Helium', 'heavy']]));
  assert.deepEqual(Object.keys(t.rows).sort(), ['1', '118', '2']);
  assert.equal(t.problems.length, 3);
  assert.deepEqual([t.rows[118].weight, t.rows[2].symbol, t.rows[2].name, t.rows[2].weight], [[], [], ['Helium'], []]);
  assert.equal(E.answer(t, c(118, 'weight', '294')), 'silent');
  assert.equal(E.answer(t, c(2, 'symbol', 'He')), 'silent', 'an empty cell is silence');
  assert.deepEqual(E.parsePubchem(JSON.stringify({ Table: { Columns: { Column: ['AtomicNumber', 'Symbol', 'Name'] }, Row: [] } })).problems, ['a column is missing']);
  for (const bad of ['', '{', 'null', '[]', 42, null]) assert.deepEqual(E.parsePubchem(bad), { rows: {}, problems: ['not a PubChem periodic table'] });
});

test('Wikidata: one value once, bounds when both are given, daltons only, and two voices are silence', () => {
  const t = E.parseWikidata(wd([
    { n: lit('1'), symbol: lit('H'), name: lit('hydrogen'), amount: lit('1.008'), lower: lit('1.0078'), upper: lit('1.0082'), unit: lit(D) },
    { n: lit('1'), symbol: lit('H'), name: lit('hydrogen'), amount: lit('1.008'), lower: lit('1.0078'), upper: lit('1.0082'), unit: lit(D) },
    { n: lit('2'), symbol: lit('He'), name: lit(''), amount: lit('4.0026'), lower: lit('4.0025'), unit: lit(D) },
    { n: lit('3'), symbol: lit('Li'), amount: lit('6.94'), unit: lit('http://www.wikidata.org/entity/Q11570') },
    { n: lit('4'), symbol: lit('Be'), amount: lit('9.0122') },
    { n: lit('5'), symbol: lit('B'), amount: lit('10.81'), lower: lit('10.806'), upper: lit('10.821'), unit: lit(D) },
    { n: lit('5'), symbol: lit('B'), amount: lit('10.81'), lower: lit('10.806'), upper: lit('10.822'), unit: lit(D) },
    { n: lit('6'), symbol: lit('C'), amount: lit('12.0'), unit: lit(D) },
    { n: lit('6'), symbol: lit('Cx'), amount: lit('120'), unit: lit(D) },
    { n: lit('7'), symbol: lit('N'), amount: lit('14.0'), lower: lit('14.1'), upper: lit('14.0'), unit: lit(D) },
    { n: lit('8'), symbol: lit('O'), amount: lit('16'), lower: lit('15.999'), upper: lit('15.999'), unit: lit(D) },
    { n: lit('9'), symbol: lit('F'), amount: lit('heavy'), unit: lit(D) },
    { n: lit('10'), symbol: lit('Ne'), amount: lit('20.18'), lower: lit('20.17'), upper: lit('x'), unit: lit(D) },
    { n: lit('11'), symbol: lit('Na'), amount: lit('22.99'), lower: lit('y'), upper: lit('23.0'), unit: lit(D) },
    { n: lit('0'), symbol: lit('Nn') }, { n: lit('abc') },
  ]));
  assert.deepEqual(t.rows[1].symbol, ['H']); assert.equal(t.rows[1].weight.length, 1, 'the same value twice is one value');
  assert.deepEqual(t.rows[1].weight[0], { lo: 10078n, hi: 10082n, s: 4 });
  assert.deepEqual(t.rows[2].name, [], 'an empty name is no name');
  assert.deepEqual(t.rows[2].weight, [{ lo: 400255n, hi: 400265n, s: 5 }], 'one bound only: the amount\'s own digits');
  assert.deepEqual([t.rows[3].weight, t.rows[4].weight], [[], []], 'not daltons, or no unit: silent');
  assert.equal(t.rows[5].weight.length, 2, 'bounds that differ are two voices');
  assert.equal(t.rows[6].weight.length, 2, 'equal numbers at different scales are two values');
  assert.deepEqual(t.rows[6].symbol, ['C', 'Cx']);
  assert.deepEqual(t.rows[7].weight, [], 'a lower bound above the upper is no interval');
  assert.deepEqual(t.rows[8].weight, [{ lo: 15999n, hi: 15999n, s: 3 }], 'equal bounds are a point');
  assert.deepEqual(t.rows[9].weight, []);
  assert.deepEqual([t.rows[10].weight, t.rows[11].weight, t.rows[11].symbol], [[], [], ['Na']], 'a bound that is not a decimal: no weight, and the reading goes on');
  assert.equal(t.problems.length, 2);
  assert.equal(E.answer(t, c(6, 'symbol', 'C')), 'silent', 'two voices, one matching: silent');
  assert.equal(E.answer(t, c(6, 'symbol', 'Zz')), 'contradicts', 'two voices, none matching: contradicts');
  assert.equal(E.answer(t, c(8, 'weight', '15.999')), 'supports');
  assert.equal(E.answer(t, c(3, 'weight', '6.94')), 'silent');
  assert.equal(E.answer(t, c(12, 'symbol', 'Mg')), 'silent', 'a subject the source does not have');
  for (const bad of ['', 'x', '{}', 'null', null]) assert.deepEqual(E.parseWikidata(bad), { rows: {}, problems: ['not a Wikidata query result'] });
});

test('answer is silent on anything that is not a table, a row or a claim', () => {
  for (const t of [null, undefined, {}, { rows: null }, { rows: {} }, { rows: { 26: { symbol: 'Fe' } } }, { rows: { 26: { symbol: [] } } }, 'x']) assert.equal(E.answer(t, c(26, 'symbol', 'Fe')), 'silent', JSON.stringify(t));
});

test('a claim names its own subject and any element its value names', () => {
  assert.deepEqual(E.mentions(c(27, 'symbol', 'Fe'), [P, W]), [26, 27]);
  assert.deepEqual(E.mentions(c(80, 'name', 'gold'), [P]), [79, 80], 'by name, any case');
  assert.deepEqual(E.mentions(c(80, 'name', 'GOLD'), [W]), [79, 80]);
  assert.deepEqual(E.mentions(c(26, 'weight', '55.845'), [P, W]), [26]);
  assert.deepEqual(E.mentions(c(26, 'symbol', 'Fe'), [P, null, {}, 'x']), [26]);
  assert.deepEqual(E.mentions(c(26, 'symbol', 'Fe'), 'not a list'), [26]);
  assert.deepEqual(E.mentions(null, [P]), []);
});

test('plain sentences are read into the one shape, in every form, or say why not', () => {
  const T = [P, W], ok = (s, subject, relation, value) => assert.deepEqual(E.read(s, T), { ok: true, claim: c(subject, relation, value) }, s);
  ok('The symbol of element 26 is Fe.', 26, 'symbol', 'Fe');
  ok('symbol for iron is Fe', 26, 'symbol', 'Fe');
  ok('Iron has the symbol Fe', 26, 'symbol', 'Fe');
  ok('Fe is the symbol of element 26', 26, 'symbol', 'Fe');
  ok('the name of atomic number 79 is Gold', 79, 'name', 'Gold');
  ok('Au is called gold', 79, 'name', 'gold');
  ok('the standard atomic weight of carbon is 12.011', 6, 'weight', '12.011');
  ok('element 6 has an atomic weight of 12.011', 6, 'weight', '12.011');
  ok('element 27 is Fe', 27, 'symbol', 'Fe');
  ok('element 26 is   iron', 26, 'name', 'iron');
  const why = (s) => E.read(s, T).why;
  assert.match(why('the symbol of unobtainium is Uo'), /no element called "unobtainium"/);
  assert.match(why('element 300 is X'), /not a claim about an element/);
  assert.match(why('hello there'), /could not read that/);
  assert.match(why(''), /say one short sentence/);
  assert.match(why(null), /say one short sentence/);
  const long = 'the name of element 26 is ' + 'a'.repeat(174);
  assert.equal(long.length, 200); assert.match(why(long), /not a claim about an element/, 'two hundred characters are read');
  assert.match(why(long + 'a'), /say one short sentence/, 'more are not');
  assert.match(E.read('the symbol of iron is Fe', 'no tables').why, /no element called "iron"/);
  assert.equal(E.read('element 26 is Fe', null).ok, true, 'a number needs no table');
});

test('the split is fixed by hash: below 171 is training, 171 itself is not, and only whole numbers', () => {
  assert.equal(E.trained(823), true, 'first byte 170');
  assert.equal(E.trained(254), false, 'first byte 171');
  assert.equal(E.trained(26), false, 'first byte 174');
  assert.equal(E.trained('x'), false, 'not a whole number, though its byte is 77');
  assert.equal(E.trained(1.5), false);
  const inTraining = Array.from({ length: 118 }, (_, i) => i + 1).filter(E.trained).length;
  assert.equal(inTraining, 68, 'on the 118 elements the rule puts 68 in training and 50 held out');
});

test('where each source is looked up', () => {
  assert.equal(E.locator('pubchem', c(26, 'symbol', 'Fe')), 'AtomicNumber=26');
  assert.equal(E.locator('wikidata', c(26, 'symbol', 'Fe')), 'P1086=26');
});

test('two claims agree when they say the same of one subject, by the rule of the relation', () => {
  assert.equal(E.agree(c(26, 'symbol', 'Fe'), c(26, 'symbol', 'Fe')), true);
  assert.equal(E.agree(c(26, 'symbol', 'Fe'), c(26, 'symbol', 'FE')), false);
  assert.equal(E.agree(c(26, 'name', 'Iron'), c(26, 'name', 'iron')), true);
  assert.equal(E.agree(c(26, 'weight', '55.84'), c(26, 'weight', '55.845')), true);
  assert.equal(E.agree(c(26, 'weight', '55.7'), c(26, 'weight', '55.9')), false);
  assert.equal(E.agree(c(26, 'symbol', 'Fe'), c(27, 'symbol', 'Fe')), false, 'another subject');
  assert.equal(E.agree(c(26, 'symbol', 'Fe'), c(26, 'name', 'Fe')), false, 'another relation');
  assert.equal(E.agree(null, c(26, 'symbol', 'Fe')), false); assert.equal(E.agree(c(26, 'symbol', 'Fe'), null), false);
  assert.deepEqual(Object.keys(E.domain).sort(), ['agree', 'answer', 'canonical', 'claimOf', 'id', 'independent', 'locator', 'mentions', 'method', 'parse', 'relations', 'trained']);
  assert.deepEqual([E.domain.canonical, E.domain.independent, E.domain.id], ['pubchem', ['wikidata'], 'elements/1']);
});
