// crossing.test.mjs — run: node --test kernel/crossing.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import C, { WIRE, REPLY, CROSSING, LIMIT, sha, canon, whole, cite, readWitness, witness, envelope, receiptHash, verifyReply, settle, exportCrossing, verifyCrossing, askCrossed, reverifySource, tally } from './crossing.mjs';
import { seal, intact } from './assertion.mjs';
import { receive, sign, newKey, sorted, identityText } from './farend.mjs';

const hex = (s) => createHash('sha256').update(s).digest('hex');
const here = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));
const VERDICT = here('ms-verdict.json'), RECEIPT = here('ms-receipt.json');
const CLAIM = { claim: { s: 'element 26', p: 'symbol', o: 'Fe' }, provenance: 'PubChem periodic table', check_method: 'read the row' };
const made = () => witness(CLAIM).record;
const keep = () => ({ held_as: 'retained', verdict: 'PASS', why: 'two sources say so' });
const text = (r) => JSON.stringify(r);
// a reply rewritten and re-hashed, as a far end that lies consistently would send it
const rehash = (r) => ({ ...r, receipt_sha256: receiptHash(r) });

test('the constants of the wire', () => {
  assert.deepEqual([WIRE, REPLY, CROSSING], ['seam/1', 'seam-receipt/1', 'seam-crossing/1']);
  assert.deepEqual(LIMIT, { envelope: 16384, field: 2000, source: 400000 });
  assert.equal(C.WIRE, WIRE);
});

test('sha and canon: the hash of text, and one spelling for one object whatever its key order', () => {
  assert.equal(sha('abc'), hex('abc'));
  assert.equal(sha(5), hex(''), 'only text is hashed');
  assert.equal(canon({ b: 2, a: [1, { d: null, c: 'x' }] }), '{"a":[1,{"c":"x","d":null}],"b":2}');
  assert.equal(canon(undefined), 'null');
  assert.equal(canon(true), 'true');
  assert.equal(canon({ b: 1, a: 2 }), canon({ a: 2, b: 1 }));
});

test('whole: a needle matches only as whole words and whole numbers', () => {
  const hit = (needle, hay) => whole(needle).test(hay);
  assert.equal(hit('7 years', 'kept for 7 years.'), true);
  assert.equal(hit('7 years', 'kept for 17 years'), false);
  assert.equal(hit('7 years', 'kept for 7 yearsX'), false);
  assert.equal(hit('years', 'kept for 7years'), false, 'not the tail of a word');
  assert.equal(hit('7', 'version 7.5'), false);
  assert.equal(hit('5', 'version 7.5'), false);
  assert.equal(hit('7', 'kept for 7.'), true, 'a full stop after a number is not part of it');
  assert.equal(hit('000', 'paid 1,000'), false);
  assert.equal(hit('1', 'paid 1,000'), false);
  assert.equal(hit('5', 'it is -5 degrees'), false, 'not the 5 inside minus five');
  assert.equal(hit('5', '-5 degrees'), false, 'at the start too');
  assert.equal(hit('12', 'dated 2026-12-23'), true, 'a hyphen between numbers is not a minus');
  assert.equal(hit('(b)', 'see (b) above'), true, 'punctuation needles match anywhere');
  assert.equal(hit('a.b', 'axb'), false, 'a dot is a dot');
  assert.equal(hit('5', 'the count is 5, then 6'), true, 'a comma followed by a space ends the number');
});

test('cite-or-refuse: the line must be in the source word for word, and it must say the object', () => {
  const source = 'Retention policy.\r\nSupplier records are retained for 7 Years\nafter the contract ends.';
  const ok = cite(source, 'retained for 7 Years after the contract ends', '7 years');
  assert.equal(ok.ok, true);
  assert.equal(ok.quote, 'retained for 7 Years after the contract ends');
  assert.equal(ok.source_sha256, hex(source.replace(/\r\n/g, '\n')), 'line endings do not change the source hash');
  assert.equal(ok.quote_sha256, hex(ok.quote));
  assert.equal(cite(source.replace(/\r\n/g, '\n'), ok.quote, '7 years').source_sha256, ok.source_sha256);
  assert.match(cite(source, 'retained for 7 years after', '7 years').why, /not in the source word for word/, 'the quote is case sensitive');
  assert.match(cite(source, 'retained for 7 Years', '10 years').why, /does not say "10 years"/);
  assert.match(cite(source, 'retained for 7 Years', '7 months').why, /does not say/);
  assert.match(cite('', 'x', 'y').why, /paste the source/);
  assert.match(cite('x', ' ', 'y').why, /quote the line/);
  assert.match(cite('x', 'x', '').why, /no object/);
  assert.match(cite(null, 'x', 'y').why, /paste the source/);
  const full = 'x '.repeat(LIMIT.source / 2);
  assert.equal(full.length, LIMIT.source);
  assert.equal(cite(full, 'x', 'x').ok, true, 'a source of exactly the limit is read');
  assert.match(cite(`${full}x`, 'x', 'x').why, /longer than/);
  const line = `x ${'y'.repeat(LIMIT.field - 2)}`;
  assert.equal(cite(line, line, line).ok, true, 'a line of exactly 2,000 characters');
  assert.match(cite(`${line}y`, `${line}y`, 'x').why, /at most 2,000/);
  assert.match(cite(`${line}y`, 'x', `${line}y`).why, /at most 2,000/);
  assert.doesNotThrow(() => cite('a'.repeat(LIMIT.source), 'a'.repeat(LIMIT.source), 'a'.repeat(LIMIT.source)), 'a huge quote is refused, not thrown');
});

test('readWitness: a verdict has its anchor recomputed; any change to what it covers is refused', () => {
  const r = readWitness(VERDICT);
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'witness-verdict');
  assert.equal(r.anchor, '52dd47c0fa30ae9ae24ad0dbb0337624d10ccad9d3270d8862818be90890e9f8');
  assert.deepEqual(r.claim, { s: 'index.js', p: 'mutation gate', o: '15 of 17 mutants killed, 2 survived' });
  assert.equal(r.provenance, `witness verdict, anchor ${VERDICT.hash}`);
  assert.equal(r.check_method, `witness re-run, gate ${VERDICT.specFingerprint}`);
  const bent = { ...VERDICT, summary: { ...VERDICT.summary, killed: 17 } };
  assert.match(readWitness(bent).why, /changed after it was made/);
  assert.match(readWitness({ ...VERDICT, badge: true }).why, /changed after/);
  assert.equal(readWitness({ ...VERDICT, summary: { ...VERDICT.summary, perFileReport: [] } }).ok, true, 'the survivor report is outside the anchor');
  const verdictFor = (badge, survived) => {
    const s = { files: 1, mutants: 17, killed: 17 - survived, survived, score: 1, clean: badge, core: 17 - survived, nonCore: survived, perFile: [{ file: 'index.js', total: 17, killed: 17 - survived, survived, score: 1, clean: badge }] };
    const body = { badge, spec: VERDICT.spec, specFingerprint: VERDICT.specFingerprint, summary: s, dominantTell: null };
    return { ...body, hash: hex(canon(body)) };
  };
  assert.deepEqual(readWitness(verdictFor(true, 0)).claim.o, 'clean, 17 of 17 mutants killed');
  assert.match(readWitness(verdictFor(true, 2)).why, /clean gate while mutants survived/);
  assert.equal(readWitness(verdictFor(false, 0)).claim.o, '17 of 17 mutants killed, 0 survived');
});

test('readWitness: a receipt is read as it stands, and an overclaim is refused', () => {
  const r = readWitness(RECEIPT);
  assert.deepEqual(r.claim, { s: 'ms', p: 'mutation gate', o: 'does not pass, 15 mutants killed, 2 survived' });
  assert.equal(r.kind, 'witness-receipt');
  assert.equal(r.provenance, `witness receipt, anchor ${RECEIPT.hash}`);
  assert.equal(r.check_method, `witness re-run, gate ${RECEIPT.benchmark.fingerprint}`);
  assert.equal(readWitness({ ...RECEIPT, verdict: { ...RECEIPT.verdict, badge: true }, admissible: true }).claim.o, 'passes, 15 mutants killed, 2 survived');
  assert.match(readWitness({ ...RECEIPT, admissible: true }).why, /pass its own verdict does not support/);
  for (const bad of [
    { ...RECEIPT, repo: ' ' }, { ...RECEIPT, hash: 'x' }, { ...RECEIPT, benchmark: { fingerprint: 'x' } },
    { ...RECEIPT, verdict: { ...RECEIPT.verdict, badge: 'no' } }, { ...RECEIPT, verdict: { ...RECEIPT.verdict, core: 1.5 } }, { ...RECEIPT, verdict: { ...RECEIPT.verdict, nonCore: null } },
  ]) assert.equal(readWitness(bad).ok, false, JSON.stringify(bad).slice(0, 80));
});

test('readWitness: anything else is not a witness file, and nothing throws', () => {
  for (const bad of [null, 1, 'x', [], {}, { summary: {} }, { verdict: {}, benchmark: null }, { summary: { perFile: [] }, spec: { benchmark: 'other', files: ['a'] } },
    { ...VERDICT, spec: { ...VERDICT.spec, files: [] } }, { ...VERDICT, spec: null }, { ...VERDICT, hash: 'ABC' }, { ...VERDICT, specFingerprint: 1 }, { ...VERDICT, summary: { ...VERDICT.summary, perFile: null } }]) assert.equal(readWitness(bad).ok, false);
  const toxic = { get summary() { throw new Error('no'); } };
  assert.equal(readWitness(toxic).ok, false);
});

test('readWitness: each rule of a verdict\'s shape on its own, with the anchor still right', () => {
  const anchored = (change) => {
    const body = { badge: VERDICT.badge, spec: VERDICT.spec, specFingerprint: VERDICT.specFingerprint, summary: VERDICT.summary, dominantTell: VERDICT.dominantTell, ...change };
    const { perFileReport, ...summary } = body.summary;
    return { ...body, hash: hex(canon({ ...body, summary })) };
  };
  assert.equal(readWitness(anchored({})).ok, true, 'the rebuilt verdict reads');
  const refused = (v, label) => assert.equal(readWitness(v).why, 'not a witness verdict', label);
  refused(anchored({ spec: null }), 'no spec');
  refused(anchored({ spec: { ...VERDICT.spec, benchmark: 'other' } }), 'another benchmark');
  refused(anchored({ spec: { ...VERDICT.spec, files: [] } }), 'no files');
  refused(anchored({ spec: { ...VERDICT.spec, files: 'index.js' } }), 'files that are not a list');
  refused(anchored({ summary: { ...VERDICT.summary, perFile: {} } }), 'no per-file figures');
  refused(anchored({ specFingerprint: 'abc' }), 'no gate fingerprint');
  refused({ ...anchored({}), hash: 'abc' }, 'no anchor');
  for (const x of [{}, { verdict: {} }, { benchmark: {} }, { verdict: {}, benchmark: null }]) assert.equal(readWitness(x).why, 'not a witness verdict or receipt', JSON.stringify(x));
});

test('settle: the far end\'s own words are what the accepted check shows', async () => {
  const sent = envelope(made()), reply = await receive(sent);
  assert.equal((await settle(sent, text(reply))).checks[3].detail, reply.why);
  assert.equal((await settle(sent, text(rehash({ ...reply, why: '' })))).checks[3].detail, 'the far end accepted it');
});

test('witness: a claim is sealed as a proposal with the seam\'s own seal', () => {
  const r = witness(CLAIM);
  assert.equal(r.ok, true);
  assert.equal(r.record.status, 'provisional');
  assert.equal(r.record.confidence, 0);
  assert.equal(r.record.sha256, seal({ ...CLAIM, status: 'provisional', confidence: 0 }).record.sha256);
  assert.deepEqual(r.evidence, { kind: 'asserted' });
  assert.equal(witness({ ...CLAIM, check_method: '' }).ok, false, 'a claim needs the method that checks it');
  assert.equal(witness({ ...CLAIM, provenance: '' }).ok, false);
  assert.equal(witness({ claim: { s: '', p: 'b', o: 'c' }, provenance: 'p', check_method: 'm' }).ok, false);
  for (const bad of [null, 1, 'x', [], {}]) assert.equal(witness(bad).ok, false);
  const toxic = { get claim() { throw new Error('no'); } };
  assert.equal(witness(toxic).ok, false);
});

test('witness: each part is at most 2,000 characters, exactly 2,000 included', () => {
  const at = 'x'.repeat(LIMIT.field), over = `${at}x`;
  assert.equal(witness({ claim: { s: at, p: at, o: at }, provenance: at, check_method: at }).ok, true);
  for (const k of ['s', 'p', 'o']) assert.match(witness({ ...CLAIM, claim: { ...CLAIM.claim, [k]: over } }).why, /2,000/);
  assert.match(witness({ ...CLAIM, provenance: over }).why, /2,000/);
  assert.match(witness({ ...CLAIM, check_method: over }).why, /2,000/);
});

test('witness with a source: cite-or-refuse binds the source into the record', () => {
  const source = 'Supplier records are retained for 7 years.';
  const x = { claim: { s: 'supplier records', p: 'are retained for', o: '7 years' }, provenance: 'policy v3', source, quote: 'retained for 7 years' };
  const r = witness(x);
  assert.equal(r.ok, true);
  assert.equal(r.evidence.kind, 'cited');
  assert.equal(r.evidence.quote, 'retained for 7 years');
  assert.equal(r.record.check_method, `cite-or-refuse: quote sha256:${hex('retained for 7 years')} in source sha256:${hex(source)}`);
  assert.equal(witness({ ...x, check_method: 'read by me' }).record.check_method.endsWith('; read by me'), true);
  assert.notEqual(witness({ ...x, source: `${source} Addendum.` }).record.sha256, r.record.sha256, 'a changed source is a different record');
  assert.match(witness({ ...x, claim: { ...x.claim, o: '10 years' } }).why, /does not say/);
  assert.match(witness({ ...x, source: '' }).why, /paste the source/, 'a quote with no source is refused');
  assert.match(witness({ ...x, quote: '' }).why, /quote the line/, 'a source with no quote is refused');
});

test('witness from a witness file: the claim comes from the file, and a subject can be named', () => {
  const r = witness({ witness: VERDICT });
  assert.deepEqual(r.record.claim, { s: 'index.js', p: 'mutation gate', o: '15 of 17 mutants killed, 2 survived' });
  assert.deepEqual(r.evidence, { kind: 'witness-verdict', anchor: VERDICT.hash });
  assert.equal(witness({ witness: VERDICT, subject: 'vercel/ms' }).record.claim.s, 'vercel/ms');
  assert.equal(witness({ witness: RECEIPT }).evidence.kind, 'witness-receipt');
  assert.equal(witness({ witness: { ...VERDICT, badge: true } }).ok, false);
  assert.equal(witness({ witness: null }).ok, false, 'an empty witness file is not a typed claim');
});

test('envelope: exactly one record and its six fields, or nothing', () => {
  const r = made();
  const e = JSON.parse(envelope({ ...r, extra: 'inside', claim: { ...r.claim, note: 'inside' } }));
  assert.deepEqual(Object.keys(e), ['record', 'v']);
  assert.equal(e.v, 'seam/1');
  assert.deepEqual(Object.keys(e.record), ['check_method', 'claim', 'confidence', 'provenance', 'sha256', 'status']);
  assert.deepEqual(e.record.claim, r.claim);
  assert.ok(!envelope({ ...r, extra: 'inside' }).includes('inside'));
  assert.equal(envelope({ ...r, claim: { ...r.claim, o: 'x' } }), null, 'a record that does not match its hash never goes');
  assert.equal(envelope(null), null);
  const big = seal({ claim: { s: 'é'.repeat(8100), p: 'b', o: 'c' }, provenance: 'p', check_method: 'm' }).record;
  assert.equal(envelope(big), null, 'more than 16,384 bytes');
  const room = (n) => seal({ claim: { s: 'x'.repeat(n), p: 'b', o: 'c' }, provenance: 'p', check_method: 'm', confidence: 0 }).record;
  const spare = LIMIT.envelope - envelope(room(1)).length + 1;
  assert.equal(new TextEncoder().encode(envelope(room(spare))).length, LIMIT.envelope, 'exactly the limit goes');
  assert.equal(envelope(room(spare + 1)), null);
});

test('receiptHash: everything but the hash and the signature', () => {
  const r = { v: 1, b: 2, receipt_sha256: 'x', signature: { sig: 'y' } };
  assert.equal(receiptHash(r), hex(canon({ v: 1, b: 2 })));
  assert.equal(receiptHash(null), '');
});

test('settle: verified only when the far end\'s hashes are ours', async () => {
  const record = made(), sent = envelope(record), reply = await receive(sent);
  const s = await settle(sent, text(reply));
  assert.equal(s.outcome, 'crossed-and-verified');
  assert.equal(s.ok, true);
  assert.equal(s.sealed, record.sha256);
  assert.equal(s.returned, record.sha256);
  assert.deepEqual(s.wire, { sent: hex(sent), received: hex(sent) });
  assert.equal(s.key, null);
  assert.deepEqual(s.reply, reply);
  assert.deepEqual(s.checks.map((c) => [c.id, c.ok]), [['reply', true], ['signature', true], ['key', true], ['accepted', true], ['record', true], ['bytes', true]]);
  assert.equal(s.checks[1].detail, 'the reply is not signed');
  assert.equal(s.checks[2].detail, 'no earlier key to compare at this address');
});

test('settle: a bent envelope is refused by the far end, and never verified here', async () => {
  const sent = envelope(made());
  const bent = sent.replace('"Fe"', '"Co"');
  const reply = await receive(bent);
  assert.equal(reply.held_as, 'refused');
  const s = await settle(sent, text(reply));
  assert.equal(s.outcome, 'refused');
  assert.equal(s.ok, false);
  assert.match(s.checks[3].detail, /does not match its own hash/);
});

test('settle: a claim swapped and re-sealed in transit is another record', async () => {
  const record = made(), sent = envelope(record);
  const other = witness({ ...CLAIM, claim: { ...CLAIM.claim, o: 'Co' } }).record;
  const s = await settle(sent, text(await receive(envelope(other))));
  assert.equal(s.outcome, 'not-the-same');
  assert.equal(s.checks[4].ok, false);
  assert.equal(s.checks[5].ok, false);
  assert.equal(s.returned, other.sha256);
});

test('settle: a change the record hash does not cover is caught by the bytes', async () => {
  const sent = envelope(made());
  const bent = sent.replace('"o":"Fe"', '"o":"fe"');   // the record hash ignores the capital; the bytes do not
  const reply = await receive(bent);
  assert.equal(reply.match, true, 'the far end alone cannot tell');
  const s = await settle(sent, text(reply));
  assert.equal(s.outcome, 'not-the-same');
  assert.deepEqual([s.checks[4].ok, s.checks[5].ok], [true, false]);
});

test('settle: a reply changed after sealing, or signed wrongly, is altered', async () => {
  const sent = envelope(made()), reply = await receive(sent, { check: keep });
  const edited = { ...reply, held_as: 'spore' };
  assert.equal((await settle(sent, text(edited))).outcome, 'reply-altered');
  const keys = await newKey(), signed = await sign(reply, keys);
  assert.equal((await settle(sent, text(signed))).ok, true);
  assert.equal((await settle(sent, text(rehash({ ...signed, why: 'other' })))).outcome, 'reply-altered', 're-hashed, but the signature is over the old hash');
  assert.equal((await settle(sent, text({ ...signed, signature: { ...signed.signature, public_key: '!!' } }))).outcome, 'reply-altered');
});

test('settle: the key seen before is pinned; another key or none is caught', async () => {
  const sent = envelope(made()), reply = await receive(sent);
  const mine = await newKey(), theirs = await newKey();
  const first = await settle(sent, text(await sign(reply, mine)));
  assert.match(first.key, /^[0-9a-f]{16}$/);
  assert.equal(first.checks[1].detail, `the reply is signed by key ${first.key}`);
  const again = await settle(sent, text(await sign(reply, mine)), { pin: first.key });
  assert.equal(again.ok, true);
  assert.equal(again.checks[2].detail, 'the far end uses the key seen before');
  assert.equal((await settle(sent, text(await sign(reply, theirs)), { pin: first.key })).outcome, 'key-changed');
  const stripped = await settle(sent, text(reply), { pin: first.key });
  assert.equal(stripped.outcome, 'key-changed');
  assert.equal(stripped.checks[2].detail, 'not the key seen before at this address');
  assert.equal((await settle(sent, text(reply), { pin: '  ' })).ok, true, 'a blank pin is no pin');
});

test('settle: a far end that refuses, or lies about the record, is not verified', async () => {
  const sent = envelope(made()), reply = await receive(sent);
  assert.equal((await settle(sent, text(rehash({ ...reply, held_as: 'refused' })))).outcome, 'refused');
  assert.equal((await settle(sent, text(rehash({ ...reply, match: 'yes' })))).outcome, 'refused');
  const other = witness({ ...CLAIM, claim: { ...CLAIM.claim, o: 'Co' } }).record;
  assert.equal((await settle(sent, text(rehash({ ...reply, record: other })))).outcome, 'not-the-same', 'the record it hands back is another one');
  assert.equal((await settle(sent, text(rehash({ ...reply, record: null })))).outcome, 'not-the-same');
  assert.equal((await settle(sent, text(rehash({ ...reply, record: { ...reply.record, claim: { ...reply.record.claim, o: 'Co' } } })))).outcome, 'not-the-same');
  assert.equal((await settle(sent, text(rehash({ ...reply, record_sha256: other.sha256 })))).outcome, 'not-the-same');
  assert.equal((await settle(sent, text(rehash({ ...reply, wire_sha256: hex('x') })))).outcome, 'not-the-same');
  const quiet = await settle(sent, text(rehash({ ...reply, held_as: 'refused', why: 7 })));
  assert.equal(quiet.checks[3].detail, 'the far end did not accept it');
});

test('settle: nothing back, garbage back, or nothing sealed', async () => {
  const sent = envelope(made());
  for (const got of ['', 'x', '[]', '{}', 'null', undefined, text({ v: 'seam-receipt/2' })]) assert.equal((await settle(sent, got)).outcome, 'no-reply');
  assert.equal((await settle(sent, '{}')).sealed, made().sha256);
  for (const bad of ['', '{}', 'x', null, text({ v: 'seam/1', record: { ...made(), sha256: 'x' } })]) assert.equal((await settle(bad, '{}')).outcome, 'not-sent');
  assert.equal((await settle(sent, text({ v: REPLY }), null)).ok, false);
});

test('a crossing exports as one file that re-runs to the same outcome', async () => {
  const sent = envelope(made()), reply = await sign(await receive(sent, { check: keep }), await newKey());
  const x = exportCrossing({ at: '2026-12-23T12:00:00Z', to: 'seam/evidence-receipts', sent, reply, outcome: 'crossed-and-verified' });
  assert.equal(x.v, 'seam-crossing/1');
  assert.equal(x.sha256, hex(canon({ v: x.v, at: x.at, to: x.to, sent, reply, outcome: x.outcome })));
  const v = await verifyCrossing(JSON.parse(JSON.stringify(x)));
  assert.equal(v.ok, true);
  assert.equal(v.outcome, 'crossed-and-verified');
  assert.equal(v.why, 'the receipt checks out');
  assert.equal(v.sealed, v.returned);
  assert.equal(v.checks[0].ok && v.checks[1].ok, true);
  assert.equal(v.checks[1].detail, 're-run here: crossed-and-verified');
  const refused = await receive(sent.replace('"Fe"', '"Co"'));
  const kept = exportCrossing({ sent, reply: refused, outcome: (await settle(sent, text(refused))).outcome });
  assert.deepEqual([(await verifyCrossing(kept)).ok, (await verifyCrossing(kept)).outcome], [true, 'refused'], 'a refusal is a receipt too');
});

test('a changed crossing file does not check out', async () => {
  const sent = envelope(made()), reply = await receive(sent);
  const x = exportCrossing({ sent, reply, outcome: 'crossed-and-verified' });
  assert.equal((await verifyCrossing({ ...x, at: 'later' })).ok, false);
  assert.equal((await verifyCrossing({ ...x, at: 'later' })).why, 'this file does not check out');
  assert.equal((await verifyCrossing(exportCrossing({ sent, reply, outcome: 'refused' }))).ok, false, 'an outcome the parts do not give');
  assert.equal((await verifyCrossing(x, { pin: 'abcdabcdabcdabcd' })).ok, false, 'another key than the one pinned');
  for (const bad of [null, 1, 'x', [], {}, { v: 'seam-crossing/1' }]) assert.equal((await verifyCrossing(bad)).ok, false);
  assert.equal((await verifyCrossing({ v: 'x' })).why, 'not a crossing receipt');
  let deep = []; for (let i = 0; i < 100000; i += 1) deep = [deep];
  assert.equal((await verifyCrossing({ v: 'seam-crossing/1', sent, reply: deep })).ok, false, 'too deep to read is refused, not thrown');
  assert.equal(exportCrossing(null).reply, null);
  assert.equal(exportCrossing({ reply: 'x' }).reply, null);
});

test('askCrossed: only a record that crossed and was retained can ground', async () => {
  const sent = envelope(made()), kept = await sign(await receive(sent, { check: keep }), await newKey());
  const crossing = exportCrossing({ sent, reply: kept, outcome: 'crossed-and-verified' });
  const pin = (await verifyReply(kept)).fingerprint;
  assert.deepEqual(await askCrossed(CLAIM.claim, [crossing], { pin }), { verdict: 'supported', held: 1 });
  assert.equal((await askCrossed({ ...CLAIM.claim, o: 'Co' }, [crossing])).verdict, 'contradicted');
  assert.deepEqual(await askCrossed({ s: 'element 27', p: 'symbol', o: 'Co' }, [crossing]), { verdict: 'unknown', held: 1 }, 'never crossed');
  const held = exportCrossing({ sent, reply: await receive(sent), outcome: 'crossed-and-verified' });
  assert.deepEqual(await askCrossed(CLAIM.claim, [held]), { verdict: 'unknown', held: 0 }, 'held, not retained');
  assert.deepEqual(await askCrossed(CLAIM.claim, [{ ...crossing, at: 'edited' }]), { verdict: 'unknown', held: 0 });
  assert.deepEqual(await askCrossed(CLAIM.claim, [exportCrossing({ sent, reply: kept, outcome: 'refused' })]), { verdict: 'unknown', held: 0 });
  const forger = await sign(await receive(sent, { check: keep }), await newKey());
  assert.deepEqual(await askCrossed(CLAIM.claim, [exportCrossing({ sent, reply: forger, outcome: 'crossed-and-verified' })], { pin }), { verdict: 'unknown', held: 0 });
  for (const bad of [null, 'x', [null], [{}], [1]]) assert.deepEqual(await askCrossed(CLAIM.claim, bad), { verdict: 'unknown', held: 0 });
});

test('reverifySource: a changed source demotes the record to outstanding', () => {
  const source = 'Supplier records are retained for 7 years.';
  const r = witness({ claim: { s: 'supplier records', p: 'retention', o: '7 years' }, provenance: 'p', source, quote: 'retained for 7 years' }).record;
  assert.deepEqual(reverifySource(r, source), { ok: true, unchanged: true, status: 'provisional' });
  assert.deepEqual(reverifySource(r, `${source}\r\n`), reverifySource(r, `${source}\n`));
  assert.deepEqual(reverifySource(r, source.replace('7', '6')), { ok: true, unchanged: false, status: 'outstanding' });
  assert.match(reverifySource(made(), source).why, /not sealed against a source/);
  assert.match(reverifySource(r, ' ').why, /paste the source/);
  assert.equal(reverifySource(null, source).ok, false);
});

test('tally: every crossing must come back with a verified record', async () => {
  const sent = envelope(made()), ok = await settle(sent, text(await receive(sent))), no = await settle(sent, '{}');
  assert.deepEqual(tally([ok, ok]), { sent: 2, verified: 2, dropped: 0, ratio: 1, ok: true });
  assert.deepEqual(tally([ok, no]), { sent: 2, verified: 1, dropped: 1, ratio: 0.5, ok: false });
  assert.equal(tally([]).ok, false);
  assert.equal(tally(null).sent, 0);
  assert.equal(tally([{ ok: true, reply: null }, null]).verified, 0);
});

test('the two ends agree on the record hash for any text a claim can hold', async () => {
  const bits = ['a', 'B', ' ', '  ', '\t', '\n', ' ', '﻿', ' ', 'Σ', 'σ', 'İ', 'é', '中', '😀', '"', '\\', 'ß', '\u{1D4B3}', '.'];
  let seed = 7;
  const draw = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed; };
  const word = () => Array.from({ length: 1 + (draw() % 9) }, () => bits[draw() % bits.length]).join('');
  let checked = 0;
  for (let i = 0; i < 600; i += 1) {
    const a = seal({ claim: { s: word(), p: word(), o: word() }, provenance: word(), check_method: word() });
    if (!a.ok) continue;
    checked += 1;
    assert.equal(a.record.sha256, hex(identityText(a.record)), JSON.stringify(a.record.claim));
    assert.equal(sorted(a.record), canon(a.record));
  }
  assert.ok(checked > 300, `${checked} records compared`);
});

test('nothing on this side throws on garbage', async () => {
  const junk = [undefined, null, 0, -1, NaN, true, '', 'x', '{', [], [[]], {}, { claim: 1 }, { witness: 'x' }, 10n, Symbol('s'), () => 1, new Date(0)];
  for (const a of junk) {
    assert.doesNotThrow(() => { witness(a); cite(a, a, a); readWitness(a); envelope(a); receiptHash(a); exportCrossing(a); tally(a); reverifySource(a, a); whole(a); });
    await assert.doesNotReject(async () => { await settle(a, a, a); await verifyReply(a); await verifyCrossing(a, a); await askCrossed(a, a, a); });
  }
});
