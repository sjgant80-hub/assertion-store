// farend.mjs — the far end of the seam: a mirror of an evidence-and-receipts endpoint that speaks the crossing
// contract. It is written apart from the sender: its own canonical form, its own hash (WebCrypto), its own shape
// checks. The one thing it shares is the one-way guard, crossIn, which is the seam itself.
//
//   receive(bytes, { check, at, gate }) → the far end's receipt for exactly those bytes. `check` is the far end's own
//                                         checker for a claim it knows how to check; only that can retain a record.
//   sign(receipt, keys)                  → the receipt signed with the far end's Ed25519 key
//   newKey()                             → a new Ed25519 key pair (the private half cannot be read back out)
// receive never throws, whatever bytes arrive; a checker that throws leaves the record held, not retained.
import { crossIn } from './assertion.mjs';

export const NAME = 'evidence-receipts mirror';
export const LIMIT = Object.freeze({ envelope: 16384, field: 2000 });
const STATUSES = ['provisional', 'retained', 'outstanding', 'spore'];
const HEX = /^[0-9a-f]{64}$/;
const FIELDS = ['claim', 'provenance', 'check_method', 'status', 'confidence', 'sha256'];

const utf8 = (t) => new TextEncoder().encode(t);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const only = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
const text = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= LIMIT.field;
// the contract's own normal form for the parts of a claim: trimmed, lower case, one space between words
const fold = (v) => v.trim().toLowerCase().split(/\s+/).join(' ');

export async function digest(bytes) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
// identityText(record) → exactly what a record's hash covers: the claim, its provenance and how it is checked
export const identityText = (r) => JSON.stringify({ s: fold(r.claim.s), p: fold(r.claim.p), o: fold(r.claim.o), provenance: r.provenance.trim(), check_method: r.check_method.trim() });
// sorted(x) → JSON with keys in order at every depth
export function sorted(x) {
  if (x === null || typeof x !== 'object') return JSON.stringify(x) ?? 'null';
  if (Array.isArray(x)) return `[${x.map((v) => sorted(v)).join(',')}]`;
  const parts = [];
  for (const k of Object.keys(x).sort()) parts.push(`${JSON.stringify(k)}:${sorted(x[k])}`);
  return `{${parts.join(',')}}`;
}

// shape(message) → why it is not one record under this contract, or null when it is
export function shape(msg) {
  if (!only(msg, ['v', 'record'])) return 'the envelope must be exactly a version and one record';
  if (msg.v !== 'seam/1') return 'not the seam/1 contract';
  const r = msg.record;
  if (!only(r, FIELDS)) return 'the record must carry exactly its six fields';
  if (!only(r.claim, ['s', 'p', 'o']) || ![r.claim.s, r.claim.p, r.claim.o].every(text)) return 'the claim must be a subject, a predicate and an object';
  if (!text(r.provenance) || !text(r.check_method)) return 'the provenance and the check method must be text';
  if (!STATUSES.includes(r.status)) return 'unknown status';
  if (!(typeof r.confidence === 'number' && r.confidence >= 0 && r.confidence <= 1)) return 'the confidence must be from 0 to 1';
  if (!(typeof r.sha256 === 'string' && HEX.test(r.sha256))) return 'the record carries no sha256';
  return null;
}

const holdOnly = 'this end has no checker for this kind of claim: it holds the record and does not retain it';
const HELD = { stage: 'LEARNING_PREPARED', database_writes: 0, requests: 1, original_assertions: 1, outstanding_assertions: 1, retained_provisional_assertions: 0 };

export async function receive(input, options) {
  const { check = null, at = null, gate = crossIn } = isObj(options) ? options : {};
  const bytes = typeof input === 'string' ? utf8(input) : input instanceof Uint8Array ? input : new Uint8Array(0);
  const wire = await digest(bytes);
  const reply = async (body) => {
    const full = { v: 'seam-receipt/1', endpoint: NAME, wire_sha256: wire, ...body, ...(at === null ? {} : { at: String(at) }) };
    return { ...full, receipt_sha256: await digest(utf8(sorted(full))) };
  };
  const refuse = (why, known) => reply({
    received_sha256: null, record_sha256: null, match: false, sender_status: null, held_as: 'refused', verdict: 'REFUSED', why, stage: 'LEARNING_REFUSED',
    checks: [{ id: 'refused', ok: false, detail: why }], record: null, manifest: { stage: 'LEARNING_REFUSED', database_writes: 0 }, ...known,
  });
  if (bytes.length > LIMIT.envelope) return refuse('the envelope is larger than the contract allows');
  let msg;
  try { msg = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { return refuse('the bytes are not UTF-8 JSON'); }
  const bad = shape(msg);
  if (bad !== null) return refuse(bad);
  const record = msg.record, recomputed = await digest(utf8(identityText(record)));
  const known = { received_sha256: record.sha256, record_sha256: recomputed, sender_status: record.status };
  if (recomputed !== record.sha256) return refuse('the record does not match its own hash', known);

  // THE ONE-WAY GUARD: whoever sends it is a proposer. It arrives provisional, whatever it says about itself.
  let held = record;
  const passed = gate(record, 'cousins');
  if (!passed.ok) return refuse(passed.why, known);
  held = passed.record;

  // only the far end's own check can retain: it is asked after the guard, on a copy
  let own = null, failed = false;
  try { own = check === null ? null : await check({ ...held, claim: { ...held.claim } }); } catch { failed = true; }
  // A CHECKER MAY ALSO REFUSE (2026-12-26). The contract has always had a refusal — "a normal 200 reply with
  // match: false, held_as: refused, a why, and record: null" — but only a malformed envelope could earn one, so a
  // claim this end could not support came back HELD, as an unverified proposal. With a general checker (one that
  // reads a claim's words back out of a real source) that is the wrong answer: a claim whose words are not in the
  // source is not waiting for anything, it is unsupported, and the honest reply is no. So a checker's own refusal
  // is carried through.
  if (isObj(own) && own.held_as === 'refused') return refuse(String(own.why || 'the far end\'s own checker refused this claim'), known);
  const answered = isObj(own) && ['retained', 'outstanding'].includes(own.held_as);
  const heldAs = answered ? own.held_as : held.status;
  const why = answered ? String(own.why) : failed ? 'the far end\'s own check did not run: it holds the record and does not retain it' : holdOnly;
  const manifest = answered && isObj(own.manifest) ? own.manifest : HELD;
  const promoted = record.status === 'provisional' ? 'it arrived as a proposal' : `it arrived claiming to be ${record.status}; a sender cannot promote itself`;
  return reply({
    ...known, match: true, held_as: heldAs, verdict: answered ? String(own.verdict) : 'PENDING', why, stage: String(manifest.stage),
    checks: [
      { id: 'one-record', ok: true, detail: 'exactly one record arrived: six fields and nothing else' },
      { id: 'hash', ok: true, detail: 'the record hash was recomputed here and matches the one sealed' },
      { id: 'one-way', ok: true, detail: `${promoted}, so it was held as provisional before anything else` },
      { id: 'own-check', ok: heldAs === 'retained', detail: why },
    ],
    record: { ...held, status: heldAs }, manifest,
  });
}

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
export async function newKey() { return globalThis.crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']); }
export async function sign(receipt, keys) {
  const subtle = globalThis.crypto.subtle;
  const public_key = b64(new Uint8Array(await subtle.exportKey('raw', keys.publicKey)));
  const sig = b64(new Uint8Array(await subtle.sign({ name: 'Ed25519' }, keys.privateKey, utf8(receipt.receipt_sha256))));
  return { ...receipt, signature: { alg: 'Ed25519', public_key, sig } };
}

export default { NAME, LIMIT, digest, identityText, sorted, shape, receive, newKey, sign };
