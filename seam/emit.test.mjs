// emit.test.mjs — the page-to-record emitter, attacked. What matters: it must never invent a claim the page does
// not make, never seal a record the contract would refuse, and never drop a page claim quietly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { claimsOn, recordOf, seal, envelopeOf, identityText, WIRE, FIELDS } from './emit.mjs';
import { shape, identityText as farIdentity, digest as farDigest } from '../vendor/seam/farend.mjs';

const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const el = (map) => ({ querySelector: (s) => map[s] ?? null, textContent: map.textContent ?? '' });
const card = ({ n, lab, src, href, wl, wn }) => el({
  '.n': n === undefined ? null : { textContent: n },
  '.lab': lab === undefined ? null : { textContent: lab },
  '.wl': wl === undefined ? null : { textContent: wl },
  '.wn': wn === undefined ? null : { textContent: wn },
  'a.src': src === undefined ? null : { textContent: src, getAttribute: () => href, href },
});
const page = (...cards) => ({ querySelectorAll: () => cards });

test('a stat card with a receipt becomes one claim: the figure is the object', () => {
  const [c] = claimsOn(page(card({ n: '139', lab: 'Right, of 144 sealed problems.', src: 'receipt: the set', href: 'https://x/y' })));
  assert.equal(c.o, '139');
  assert.equal(c.s, 'Right, of 144 sealed problems.');
  assert.equal(c.p, 'is shown on this page as');
  assert.equal(c.provenance, 'receipt: the set');
  assert.match(c.check_method, /read it back from https:\/\/x\/y/);
});

test('a win card is read the same way, from its own two classes', () => {
  const [c] = claimsOn(page(card({ wn: '94%', wl: 'of what the model reads is kept', src: 'receipt', href: 'data/parity.json' })));
  assert.equal(c.o, '94%');
  assert.equal(c.s, 'of what the model reads is kept');
});

test('A FIGURE WITH NO RECEIPT MAKES NO RECORD — a page cannot assert without citing', () => {
  assert.deepEqual(claimsOn(page(card({ n: '139', lab: 'no source for this' }))), []);
  assert.deepEqual(claimsOn(page(card({ n: '139', lab: 'empty href', src: 'receipt', href: '' }))), []);
});

test('a card the page itself marks "not a claim" is not made into one', () => {
  assert.deepEqual(claimsOn(page(card({ n: '44', lab: 'The practice round. It set the settings and is not a claim.', src: 'r', href: 'h' }))), []);
  assert.deepEqual(claimsOn(page(card({ n: '44', lab: 'NOT A CLAIM', src: 'r', href: 'h' }))), []);
});

test('an empty card makes nothing, and cards are read in page order', () => {
  assert.deepEqual(claimsOn(page(card({ src: 'r', href: 'h' }))), []);
  const cs = claimsOn(page(
    card({ n: '1', lab: 'first', src: 'r1', href: 'h1' }),
    card({ n: '2', lab: 'second', src: 'r2', href: 'h2' }),
  ));
  assert.deepEqual(cs.map((c) => c.o), ['1', '2']);
});

test('a hostile page never throws: it yields nothing', () => {
  for (const bad of [null, undefined, 0, '', [], {}, { querySelectorAll: null }, { querySelectorAll: () => { throw new Error('x'); } }]) {
    assert.deepEqual(claimsOn(bad), []);
  }
  const nasty = page({ querySelector: () => { throw new Error('boom'); } });
  assert.deepEqual(claimsOn(nasty), []);
  const getterBomb = page({ querySelector: (s) => (s === 'a.src' ? { get textContent() { throw new Error('x'); }, getAttribute: () => 'h', get href() { throw new Error('x'); } } : { textContent: 'x' }) });
  assert.equal(Array.isArray(claimsOn(getterBomb)), true);
});

test('a sealed record is exactly the contract\'s six fields and nothing else', async () => {
  const r = await seal({ s: 'a', p: 'b', o: 'c', provenance: 'd', check_method: 'e' }, async (t) => sha(t));
  assert.deepEqual(Object.keys(r).sort(), [...FIELDS].sort());
  assert.deepEqual(Object.keys(r.claim).sort(), ['o', 'p', 's']);
  assert.equal(r.status, 'provisional');
  assert.equal(r.confidence, 0);
  assert.match(r.sha256, /^[0-9a-f]{64}$/);
});

test('THE HASH IS THE CONTRACT\'S: the far end, written apart, recomputes the same one', async () => {
  const r = await seal({ s: 'Element 26', p: 'SYMBOL', o: '  Fe  ', provenance: ' PubChem periodic table ', check_method: ' read row 26 ' }, async (t) => sha(t));
  assert.equal(await farDigest(new TextEncoder().encode(farIdentity(r))), r.sha256);
});

test('the hash folds case and space in the claim, and trims only the rest', async () => {
  const a = await seal({ s: 'Element   26', p: 'Symbol', o: 'FE', provenance: 'PubChem', check_method: 'row 26' }, async (t) => sha(t));
  const b = await seal({ s: ' element 26 ', p: 'symbol', o: 'fe', provenance: 'PubChem', check_method: 'row 26' }, async (t) => sha(t));
  assert.equal(a.sha256, b.sha256, 'case and runs of space in the claim do not change what is claimed');
  const c = await seal({ s: 'element 26', p: 'symbol', o: 'fe', provenance: 'pubchem', check_method: 'row 26' }, async (t) => sha(t));
  assert.notEqual(a.sha256, c.sha256, 'a different source is a different record');
});

test('an envelope the emitter writes is one the far end accepts as shaped', async () => {
  const r = await seal({ s: 'a', p: 'b', o: 'c', provenance: 'd', check_method: 'e' }, async (t) => sha(t));
  const body = envelopeOf(r);
  assert.equal(shape(JSON.parse(body)), null);
  const msg = JSON.parse(body);
  assert.equal(msg.v, WIRE);
  assert.deepEqual(Object.keys(msg).sort(), ['record', 'v']);
});

test('every claim a real house page makes seals into an envelope the far end accepts', async () => {
  const cs = claimsOn(page(
    card({ n: '1,784', lab: 'Public repositories.', src: 'receipt: the repositories', href: 'https://github.com/x' }),
    card({ n: '0', lab: 'Changes to the model without a person.', src: 'receipt: the gate', href: 'https://x/#loop' }),
  ));
  assert.equal(cs.length, 2);
  for (const c of cs) {
    const body = envelopeOf(await seal(c, async (t) => sha(t)));
    assert.equal(shape(JSON.parse(body)), null, c.o);
    assert.ok(new TextEncoder().encode(body).length <= 16384);
  }
});

test('recordOf fills a missing part with a mark rather than an empty field the contract refuses', () => {
  const r = recordOf({});
  assert.equal(r.claim.s, '-');
  assert.equal(r.claim.o, '-');
  assert.equal(r.provenance, '-');
  assert.equal(r.check_method, '-');
  assert.equal(recordOf(null).claim.p, 'is shown on this page as');
});

test('long text is cut to the contract\'s field limit, never past it', () => {
  const r = recordOf({ s: 'x'.repeat(5000), o: 'y'.repeat(5000), provenance: 'z'.repeat(5000), check_method: 'w'.repeat(5000) });
  assert.equal(r.claim.s.length, 200);
  assert.equal(r.claim.o.length, 2000);
  assert.equal(r.provenance.length, 400);
  assert.equal(r.check_method.length, 400);
});

test('identityText covers the claim and where it came from, and NOT the status or confidence', () => {
  const base = { claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'd', check_method: 'e', status: 'provisional', confidence: 0 };
  assert.equal(identityText(base), identityText({ ...base, status: 'retained', confidence: 1 }));
  assert.notEqual(identityText(base), identityText({ ...base, provenance: 'other' }));
  assert.equal(identityText(null), identityText({ claim: {} }));
});

// ── the boundaries the mutation gate named ──

test('a card with a figure but no meaning, and one with a meaning but no figure, both make a claim', () => {
  // only a card with NEITHER is skipped: `lab === '' && n === ''`
  const justN = claimsOn(page(card({ n: '12', src: 'r', href: 'h' })));
  assert.equal(justN.length, 1);
  assert.equal(justN[0].o, '12');
  const justLab = claimsOn(page(card({ lab: 'a statement with no figure', src: 'r', href: 'h' })));
  assert.equal(justLab.length, 1);
  assert.equal(justLab[0].o, 'a statement with no figure');
  assert.deepEqual(claimsOn(page(card({ n: '', lab: '', src: 'r', href: 'h' }))), []);
});

test('the receipt link is the href the PAGE WROTE, not the one the browser resolved it to', () => {
  // a real anchor's getAttribute('href') is "data/gates.json" while its .href is the full resolved URL. The record
  // must carry what the page wrote, because that is what a reader checks the page against.
  const anchor = { textContent: 'receipt', getAttribute: () => 'data/gates.json', href: 'https://sjgant80-hub.github.io/x/data/gates.json' };
  const p1 = { querySelectorAll: () => [{ querySelector: (s) => ({ '.n': { textContent: '1' }, '.lab': { textContent: 'x' }, 'a.src': anchor }[s] ?? null) }] };
  const [c] = claimsOn(p1);
  assert.match(c.check_method, /read it back from data\/gates\.json$/);
  assert.doesNotMatch(c.check_method, /sjgant80-hub/);

  // an anchor with an empty attribute falls back to the resolved property rather than losing the claim
  const blank = { textContent: 'receipt', getAttribute: () => '', href: 'https://sjgant80-hub.github.io/x/' };
  const p2 = { querySelectorAll: () => [{ querySelector: (s) => ({ '.n': { textContent: '1' }, '.lab': { textContent: 'x' }, 'a.src': blank }[s] ?? null) }] };
  assert.match(claimsOn(p2)[0].check_method, /sjgant80-hub/);
});

test('a root or a card that is not an element yields nothing, never a half-read claim', () => {
  assert.deepEqual(claimsOn({ querySelectorAll: () => [null, undefined, 0, 'x'] }), []);
  assert.deepEqual(claimsOn({ querySelectorAll: () => [{}] }), []);              // no querySelector at all
  assert.deepEqual(claimsOn({ querySelectorAll: () => 'not an array' }), []);
});

test('seal takes a flat claim and a whole record alike, and both hash the same', async () => {
  const flat = { s: 'a', p: 'b', o: 'c', provenance: 'd', check_method: 'e' };
  const whole = { claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'd', check_method: 'e', status: 'retained', confidence: 1 };
  const x = await seal(flat, async (t) => sha(t));
  const y = await seal(whole, async (t) => sha(t));
  assert.equal(x.sha256, y.sha256);
  assert.equal(y.status, 'provisional', 'a record is always sealed as a proposal: a sender cannot promote itself');
  assert.equal(y.confidence, 0);
  const empty = await seal(null, async (t) => sha(t));
  assert.match(empty.sha256, /^[0-9a-f]{64}$/);
});

test('a card that shows a change seals the figure it stands on NOW, not the arrow between two', () => {
  const changed = { querySelectorAll: () => [{ querySelector: (s) => ({
    '.n .now': { textContent: '139' }, '.n': { textContent: '34 → 139' }, '.lab': { textContent: 'Right, of 144 sealed problems.' },
    'a.src': { textContent: 'receipt', getAttribute: () => 'h', href: 'h' } }[s] ?? null) }] };
  const [c] = claimsOn(changed);
  assert.equal(c.o, '139');
  // and with no .now it falls back to the whole figure rather than losing the claim
  const plain = { querySelectorAll: () => [{ querySelector: (s) => ({
    '.n': { textContent: '1,784' }, '.lab': { textContent: 'Public repositories.' },
    'a.src': { textContent: 'receipt', getAttribute: () => 'h', href: 'h' } }[s] ?? null) }] };
  assert.equal(claimsOn(plain)[0].o, '1,784');
});
