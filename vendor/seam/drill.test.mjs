// drill.test.mjs — run: node --test kernel/drill.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import D, { turned, variants, bend, forgeries, drill, drillWitness } from './drill.mjs';
import { witness, envelope, canon } from './crossing.mjs';
import { receive } from './farend.mjs';

const VERDICT = JSON.parse(readFileSync(new URL('./fixtures/ms-verdict.json', import.meta.url), 'utf8'));
const SMALL = { claim: { s: 'a', p: 'b', o: 'c' }, provenance: 'p', check_method: 'm' };
const record = () => witness(SMALL).record;

test('variants: one character changed, taken out, put in, and bent where it can be', () => {
  assert.deepEqual(variants('abc', 1), ['a#c', 'ac', 'a#bc', 'aBc']);
  assert.deepEqual(variants('a#c', 1), ['a$c', 'ac', 'a##c']);
  assert.deepEqual(variants('ab', 0), ['#b', 'b', '#ab', 'Ab']);
  assert.deepEqual(variants('a1', 1), ['a#', 'a', 'a#1', 'a2']);
  assert.deepEqual([turned('a'), turned('Z'), turned('é'), turned('0'), turned('9'), turned(' '), turned('"'), turned('中')], ['A', 'z', 'É', '1', '0', null, null, null]);
});

test('the drill: every attack on a real crossing, counted, and none gets through', async () => {
  const sent = envelope(record());
  const d = await drill(SMALL);
  assert.equal(d.ok, true);
  assert.equal(d.v, 'seam-drill/1');
  assert.deepEqual(d.roundtrip, { sealed: record().sha256, returned: record().sha256, outcome: 'crossed-and-verified', sent_bytes: sent.length });
  let attacks = 0;
  for (let i = 0; i < sent.length; i += 1) attacks += variants(sent, i).length;
  assert.equal(d.transit.tried, attacks);
  assert.ok(attacks > 3 * sent.length);
  assert.equal(d.transit.accepted, 0);
  assert.equal(d.transit.refused_at_far_end + d.transit.caught_on_return, d.transit.tried);
  assert.ok(d.transit.refused_at_far_end > 0, 'some are refused outright');
  assert.ok(d.transit.caught_on_return > 0, 'some only show when the hashes are compared');
  assert.ok(d.reply.tried > 0);
  assert.equal(d.reply.accepted, 0);
  assert.equal(d.swap, 'not-the-same');
  assert.deepEqual(d.forged, { another_key: 'key-changed', signature_removed: 'key-changed' });
  assert.deepEqual(d.promotion, { tried: 3, promoted: 0 });
  assert.deepEqual(d.never, { crossed: 'supported', asked: 3, grounded: 0 });
});

test('the drill counts exactly: refusals at the far end, catches on return, and only changes to what a reply says', async () => {
  // a control character is written \u001a in JSON, so turning its "a" to "A" changes the spelling and not the content
  const claim = { claim: { s: 'a', p: 'b', o: 'c\u001ad' }, provenance: 'p', check_method: 'm' };
  const sent = envelope(witness(claim).record), reply = await receive(sent), d = await drill(claim);
  let refused = 0, caught = 0;
  for (let i = 0; i < sent.length; i += 1) for (const bent of variants(sent, i)) { if ((await receive(bent)).held_as === 'refused') refused += 1; else caught += 1; }
  assert.deepEqual(d.transit, { tried: refused + caught, refused_at_far_end: refused, caught_on_return: caught, accepted: 0 });
  assert.notEqual(refused, caught);
  const text = JSON.stringify(reply), real = canon(reply);
  let all = 0, changes = 0;
  for (let i = 0; i < text.length; i += 1) {
    for (const bent of variants(text, i)) {
      all += 1;
      let got;
      try { got = JSON.parse(bent); } catch { got = undefined; }
      if (got === undefined || canon(got) !== real) changes += 1;
    }
  }
  assert.ok(all > changes, 'at least one attack only respells the reply');
  assert.deepEqual(d.reply, { tried: changes, accepted: 0 });
});

test('the drill counts what gets through: a far end that ignores what it was sent is found out', async () => {
  const original = envelope(record());
  const d = await drill(SMALL, { far: () => receive(original) });
  assert.equal(d.transit.accepted, d.transit.tried, 'it answers every attack with the honest receipt');
  assert.equal(d.transit.caught_on_return + d.transit.refused_at_far_end, 0);
  assert.equal(d.swap, 'crossed-and-verified');
});

test('the drill counts promotions: a far end that believes a sender is found out', async () => {
  const believing = async (bytes) => {
    const r = await receive(bytes);
    let status = 'refused';
    try { status = JSON.parse(bytes).record.status; } catch { /* not a record at all */ }
    return { ...r, held_as: status };
  };
  const d = await drill(SMALL, { far: believing });
  assert.deepEqual(d.promotion, { tried: 3, promoted: 3 });
});

test('the drill says why when there is nothing to attack', async () => {
  assert.match((await drill({})).why, /./);
  assert.equal((await drill(null)).ok, false);
  const wide = 'é'.repeat(2000);
  assert.deepEqual(await drill({ claim: { s: wide, p: wide, o: wide }, provenance: wide, check_method: wide }), { ok: false, why: 'the record is too large to send' });
  assert.equal((await drill(SMALL, { far: 'not a function' })).ok, true, 'a far end that is not one is ignored');
});

test('bend: a number goes up by one, a flag turns over, anything else stays', () => {
  assert.equal(bend(2), 3);
  assert.equal(bend(true), false);
  assert.equal(bend(false), true);
  assert.equal(bend('x'), null);
  assert.equal(bend([1]), null);
  assert.equal(bend(null), null);
});

test('forgeries: every count and flag, the badge and the anchor, each changed once', () => {
  const list = forgeries(VERDICT);
  assert.equal(list.length, 15, '8 summary figures, 5 per-file figures, the badge and the anchor');
  assert.equal(new Set(list.map((v) => JSON.stringify(v))).size, 15, 'all different');
  assert.ok(list.every((v) => JSON.stringify(v) !== JSON.stringify(VERDICT)));
  assert.equal(list.at(-1).hash.endsWith('0'), !VERDICT.hash.endsWith('0'));
  assert.equal(forgeries({ ...VERDICT, hash: `${'a'.repeat(63)}0` }).at(-1).hash, `${'a'.repeat(63)}1`);
});

test('the witness drill: a real verdict is read, every forgery is refused', async () => {
  assert.deepEqual(await drillWitness(VERDICT), { ok: true, sealed: witness({ witness: VERDICT }).record.sha256, tried: 15, accepted: 0 });
  assert.equal((await drillWitness({ ...VERDICT, badge: true })).ok, false);
  assert.equal(typeof D.drill, 'function');
});
