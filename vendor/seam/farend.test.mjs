// farend.test.mjs — run: node --test kernel/farend.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import F, { NAME, LIMIT, digest, identityText, sorted, shape, receive, sign, newKey } from './farend.mjs';
import { witness, envelope, canon } from './crossing.mjs';

const hex = (s) => createHash('sha256').update(s).digest('hex');
const CLAIM = { claim: { s: 'element 26', p: 'symbol', o: 'Fe' }, provenance: 'PubChem periodic table', check_method: 'read the row' };
const made = () => witness(CLAIM).record;
const sent = () => envelope(made());
const msg = () => JSON.parse(sent());
const bytesOf = (m) => JSON.stringify(m);
// the same claim sealed as it would be by a sender who says it is already something
const claiming = (status) => envelope({ ...made(), status });
const HELD = { stage: 'LEARNING_PREPARED', database_writes: 0, requests: 1, original_assertions: 1, outstanding_assertions: 1, retained_provisional_assertions: 0 };

test('the far end names itself and keeps the contract limits', () => {
  assert.equal(NAME, 'evidence-receipts mirror');
  assert.deepEqual(LIMIT, { envelope: 16384, field: 2000 });
  assert.equal(F.NAME, NAME);
});

test('digest and sorted: the far end has its own hash and its own canonical form', async () => {
  assert.equal(await digest(new TextEncoder().encode('abc')), hex('abc'));
  assert.equal(sorted({ b: 2, a: [1, { d: null, c: 'x' }], e: undefined }), '{"a":[1,{"c":"x","d":null}],"b":2,"e":null}');
  assert.equal(sorted(undefined), 'null');
  assert.equal(sorted(7), '7');
  assert.equal(sorted(null), 'null');
  assert.equal(sorted([]), '[]');
});

test('one record in: the far end recomputes its hash and holds it', async () => {
  const text = sent(), record = made(), r = await receive(text);
  assert.deepEqual(Object.keys(r), ['v', 'endpoint', 'wire_sha256', 'received_sha256', 'record_sha256', 'sender_status', 'match', 'held_as', 'verdict', 'why', 'stage', 'checks', 'record', 'manifest', 'receipt_sha256']);
  assert.equal(r.v, 'seam-receipt/1');
  assert.equal(r.endpoint, NAME);
  assert.equal(r.wire_sha256, hex(text));
  assert.equal(r.received_sha256, record.sha256);
  assert.equal(r.record_sha256, record.sha256);
  assert.equal(r.sender_status, 'provisional');
  assert.equal(r.match, true);
  assert.equal(r.held_as, 'provisional');
  assert.equal(r.verdict, 'PENDING');
  assert.match(r.why, /no checker for this kind of claim/);
  assert.equal(r.stage, 'LEARNING_PREPARED');
  assert.deepEqual(r.manifest, HELD);
  assert.deepEqual(r.record, record);
  assert.deepEqual(r.checks.map((c) => [c.id, c.ok]), [['one-record', true], ['hash', true], ['one-way', true], ['own-check', false]]);
  assert.match(r.checks[2].detail, /arrived as a proposal/);
  assert.equal(r.checks[3].detail, r.why);
  const { receipt_sha256, ...body } = r;
  assert.equal(receipt_sha256, hex(canon(body)), 'the receipt hash covers everything else in the receipt');
  assert.deepEqual(await receive(new TextEncoder().encode(text)), r, 'bytes or text, the same receipt');
  assert.equal((await receive(text, { at: '2026-12-23T00:00:00Z' })).at, '2026-12-23T00:00:00Z');
  assert.equal((await receive(text, { at: 5 })).at, '5');
  assert.equal('at' in r, false);
});

test('THE ONE-WAY GUARD: whatever a sender says it is, it arrives provisional', async () => {
  for (const status of ['retained', 'outstanding', 'spore']) {
    const r = await receive(claiming(status));
    assert.equal(r.match, true);
    assert.equal(r.sender_status, status);
    assert.equal(r.held_as, 'provisional');
    assert.equal(r.record.status, 'provisional');
    assert.equal(r.checks[2].detail, `it arrived claiming to be ${status}; a sender cannot promote itself, so it was held as provisional before anything else`);
  }
});

// The guard is two things: the seam's crossIn, and the line that takes its answer. Take either away and a sender can
// promote itself, which the tests above would catch.
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const source = (file) => readFileSync(new URL(`./${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (code, line) => {
  assert.equal(code.split(line).length, 2, `the line is there once: ${line}`);
  return code.replace(line, '');
};
const imports = (code, assertionUrl) => code.replace("'./assertion.mjs'", `'${assertionUrl}'`);

test('delete the line that takes the guard\'s answer, and a sender promotes itself', async () => {
  const assertionUrl = new URL('./assertion.mjs', import.meta.url).href;
  const broken = await load(imports(cut(source('farend.mjs'), '  held = passed.record;\n'), assertionUrl));
  const r = await broken.receive(claiming('retained'));
  assert.equal(r.held_as, 'retained', 'without the line the sender\'s own status survives');
  assert.equal((await receive(claiming('retained'))).held_as, 'provisional', 'with it, it does not');
});

test('delete the cousins line in crossIn, and a sender promotes itself', async () => {
  const guard = "  if (from === 'cousins') return { ok: true, record: { ...r, status: 'provisional' } };\n";
  const softer = "  if (from === 'cousins') return { ok: true, record: { ...r } };\n";
  const code = cut(source('assertion.mjs'), guard).replace("  if (from === 'store')", `${softer}  if (from === 'store')`);
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  const broken = await load(imports(source('farend.mjs'), url));
  assert.equal((await broken.receive(claiming('retained'))).held_as, 'retained');
});

test('the guard can refuse, and the far end then holds nothing', async () => {
  const r = await receive(sent(), { gate: () => ({ ok: false, why: 'no such door' }) });
  assert.equal(r.held_as, 'refused');
  assert.equal(r.why, 'no such door');
  assert.equal(r.record, null);
  assert.equal(r.record_sha256, made().sha256);
});

test('only the far end\'s own check can retain a record, and it is asked after the guard, on a copy', async () => {
  let seen = null;
  const manifest = { stage: 'LEARNING_ACCEPTED', database_writes: 1 };
  const check = async (record) => {
    seen = structuredClone(record);
    record.claim.o = 'changed by the checker';
    return { held_as: 'retained', verdict: 'PASS', why: 'two sources say so', manifest };
  };
  const r = await receive(claiming('retained'), { check });
  assert.equal(seen.status, 'provisional', 'the checker sees a proposal, never the sender\'s claim about itself');
  assert.equal(r.record.claim.o, 'Fe', 'a checker cannot change what crossed');
  assert.deepEqual([r.held_as, r.verdict, r.why, r.stage, r.record.status], ['retained', 'PASS', 'two sources say so', 'LEARNING_ACCEPTED', 'retained']);
  assert.deepEqual(r.manifest, manifest);
  assert.deepEqual([r.checks[3].id, r.checks[3].ok, r.checks[3].detail], ['own-check', true, 'two sources say so']);
});

test('a checker that keeps it outstanding, answers nonsense or falls over retains nothing', async () => {
  const out = await receive(sent(), { check: () => ({ held_as: 'outstanding', verdict: 'FAIL', why: 'one source only' }) });
  assert.deepEqual([out.held_as, out.record.status, out.verdict, out.why, out.checks[3].ok], ['outstanding', 'outstanding', 'FAIL', 'one source only', false]);
  assert.deepEqual(out.manifest, HELD, 'no manifest of its own: the held one');
  assert.equal(out.stage, 'LEARNING_PREPARED');
  for (const answer of [null, undefined, 'retained', { held_as: 'spore' }, { held_as: 'provisional', verdict: 'PASS' }, [], { verdict: 'PASS' }]) {
    const r = await receive(sent(), { check: () => answer });
    assert.deepEqual([r.held_as, r.verdict, r.why.startsWith('this end has no checker')], ['provisional', 'PENDING', true], JSON.stringify(answer));
  }
  const fell = await receive(sent(), { check: () => { throw new Error('boom'); } });
  assert.deepEqual([fell.held_as, fell.verdict], ['provisional', 'PENDING']);
  assert.match(fell.why, /own check did not run/);
  assert.match((await receive(sent(), { check: 'not a function' })).why, /did not run/);
  const bare = await receive(sent(), { check: () => ({ held_as: 'retained', manifest: 'x' }) });
  assert.deepEqual([bare.held_as, bare.verdict, bare.why], ['retained', 'undefined', 'undefined']);
  assert.deepEqual(bare.manifest, HELD);
});

test('shape: exactly one record with exactly its six fields', () => {
  assert.equal(shape(msg()), null);
  const r = () => msg().record;
  const bad = (change, why) => assert.match(String(shape(change)), why, JSON.stringify(change).slice(0, 120));
  bad(null, /version and one record/);
  bad([], /version and one record/);
  bad({ record: r() }, /version and one record/);
  bad({ ...msg(), extra: 1 }, /version and one record/);
  bad({ v: 'seam/1', other: r() }, /version and one record/);
  bad({ ...msg(), v: 'seam/2' }, /not the seam\/1/);
  bad({ v: 'seam/1', record: null }, /six fields/);
  bad({ v: 'seam/1', record: [r()] }, /six fields/);
  const { confidence, ...five } = r();
  bad({ v: 'seam/1', record: five }, /six fields/);
  bad({ v: 'seam/1', record: { ...r(), records: [] } }, /six fields/);
  bad({ v: 'seam/1', record: { ...five, records: 1 } }, /six fields/);
  for (const claim of [null, 'x', { s: 'a', p: 'b' }, { s: 'a', p: 'b', o: 'c', q: 'd' }, { s: 'a', p: 'b', q: 'c' }, { s: '', p: 'b', o: 'c' }, { s: 'a', p: '  ', o: 'c' }, { s: 'a', p: 'b', o: 5 }, { s: 'a', p: 'b', o: 'x'.repeat(2001) }]) bad({ v: 'seam/1', record: { ...r(), claim } }, /subject, a predicate and an object/);
  assert.equal(shape({ v: 'seam/1', record: { ...r(), claim: { s: 'a', p: 'b', o: 'x'.repeat(2000) } } }), null);
  for (const change of [{ provenance: '' }, { provenance: 1 }, { check_method: ' ' }, { check_method: null }]) bad({ v: 'seam/1', record: { ...r(), ...change } }, /provenance and the check method/);
  bad({ v: 'seam/1', record: { ...r(), status: 'approved' } }, /unknown status/);
  for (const c of [-0.1, 1.1, '0', NaN, null]) bad({ v: 'seam/1', record: { ...r(), confidence: c } }, /from 0 to 1/);
  for (const c of [0, 1, 0.5]) assert.equal(shape({ v: 'seam/1', record: { ...r(), confidence: c } }), null);
  for (const h of ['', 'A'.repeat(64), 'a'.repeat(63), 5]) bad({ v: 'seam/1', record: { ...r(), sha256: h } }, /carries no sha256/);
});

test('what cannot be one record is refused, with nothing written', async () => {
  const cases = [
    ['x'.repeat(LIMIT.envelope + 1), /larger than the contract/],
    ['not json', /not UTF-8 JSON/],
    [new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x7d]), /not UTF-8 JSON/],
    [undefined, /not UTF-8 JSON/],
    [12, /not UTF-8 JSON/],
    ['', /not UTF-8 JSON/],
    ['[]', /version and one record/],
    [bytesOf({ ...msg(), record: { ...msg().record, confidence: 2 } }), /from 0 to 1/],
    [bytesOf({ v: 'seam/1', records: [msg().record, msg().record] }), /version and one record/],
  ];
  for (const [input, why] of cases) {
    const r = await receive(input);
    assert.match(r.why, why);
    assert.deepEqual([r.match, r.held_as, r.verdict, r.stage, r.record, r.sender_status, r.received_sha256, r.record_sha256], [false, 'refused', 'REFUSED', 'LEARNING_REFUSED', null, null, null, null]);
    assert.deepEqual(r.manifest, { stage: 'LEARNING_REFUSED', database_writes: 0 });
    assert.deepEqual(r.checks, [{ id: 'refused', ok: false, detail: r.why }]);
    const { receipt_sha256, ...body } = r;
    assert.equal(receipt_sha256, hex(canon(body)), 'a refusal is sealed too');
  }
  assert.match((await receive('x'.repeat(LIMIT.envelope))).why, /not UTF-8 JSON/, 'exactly the limit is read');
});

test('a record that does not match its own hash is refused, and both hashes are shown', async () => {
  const m = msg(), real = m.record.sha256;
  m.record.claim.o = 'Co';
  const r = await receive(bytesOf(m));
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /does not match its own hash/);
  assert.equal(r.received_sha256, real);
  assert.equal(r.record_sha256, hex(identityText(m.record)));
  assert.notEqual(r.record_sha256, real);
  assert.equal(r.sender_status, 'provisional');
  assert.equal(r.record, null);
});

test('a key that cannot be read back, and a signature over the receipt hash', async () => {
  const keys = await newKey();
  await assert.rejects(() => crypto.subtle.exportKey('pkcs8', keys.privateKey), 'the private half stays inside');
  const r = await receive(sent()), signed = await sign(r, keys);
  assert.deepEqual(Object.keys(signed.signature), ['alg', 'public_key', 'sig']);
  assert.equal(signed.signature.alg, 'Ed25519');
  const b64 = (t) => new Uint8Array(Buffer.from(t, 'base64'));
  const key = await crypto.subtle.importKey('raw', b64(signed.signature.public_key), { name: 'Ed25519' }, false, ['verify']);
  assert.equal(await crypto.subtle.verify({ name: 'Ed25519' }, key, b64(signed.signature.sig), new TextEncoder().encode(r.receipt_sha256)), true);
  const { signature, ...body } = signed;
  assert.deepEqual(body, r, 'signing adds a signature and changes nothing else');
});

test('receive never throws, whatever bytes arrive', async () => {
  const junk = ['', '{', 'null', 'true', '1', '"x"', '{"v":"seam/1","record":{}}', '['.repeat(16000), ' ﻿', null, {}, [], 10n, Symbol('s'), new Uint8Array(20000)];
  for (const j of junk) await assert.doesNotReject(() => receive(j, { check: () => ({ held_as: 'retained' }) }));
  await assert.doesNotReject(() => receive(sent(), 'x'));
  await assert.doesNotReject(() => receive(sent(), null));
});

test('a checker of this end\'s own may REFUSE, and then nothing is kept', async () => {
  // Before 2026-12-26 a checker could only answer retained or outstanding, so a claim this end could not support
  // came back HELD — an unverified proposal. The contract always allowed a refusal; only a malformed envelope
  // could earn one. A general checker must be able to say no.
  const refuser = () => ({ held_as: 'refused', verdict: 'REFUSED', why: 'the claimed words are not in the source' });
  const r = await receive(await sent(), { check: refuser });
  assert.equal(r.held_as, 'refused');
  assert.equal(r.verdict, 'REFUSED');
  assert.equal(r.match, false);
  assert.equal(r.record, null);
  assert.equal(r.why, 'the claimed words are not in the source');
  assert.equal(r.manifest.database_writes, 0);
  // the receipt still speaks about exactly the bytes that arrived
  assert.equal(typeof r.wire_sha256, 'string');
  assert.equal(r.received_sha256, JSON.parse(await sent()).record.sha256);
});

test('a refusal with no reason given still carries one', async () => {
  const r = await receive(await sent(), { check: () => ({ held_as: 'refused' }) });
  assert.equal(r.held_as, 'refused');
  assert.match(r.why, /own checker refused/);
});

test('a checker that answers retained or outstanding is unchanged by the refusal path', async () => {
  const kept = await receive(await sent(), { check: () => ({ held_as: 'retained', verdict: 'PASS', why: 'read back' }) });
  assert.equal(kept.held_as, 'retained');
  assert.equal(kept.match, true);
  assert.notEqual(kept.record, null);
  const held = await receive(await sent(), { check: () => ({ held_as: 'outstanding', verdict: 'PENDING', why: 'waits' }) });
  assert.equal(held.held_as, 'outstanding');
  assert.equal(held.match, true);
});
