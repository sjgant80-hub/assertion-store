// gary-sample.mjs — ONE seam/1 sample receipt, so the format can be matched at the other end.
// Step five of the estate's own join order. It WRITES A FILE and SENDS NOTHING: nothing crosses until Simon says so.
// What it writes is a complete round trip against this end's own mirror, so whoever reads it can see exactly what a
// request looks like, what a receipt looks like, what a REFUSAL looks like, and can recompute every hash themselves.
//   node tools/gary-sample.mjs            writes seam/SAMPLE-RECEIPT.json
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { receive, identityText, digest } from '../vendor/seam/farend.mjs';
import { citeChecker } from '../kernel/cite.mjs';

const utf8 = (t) => new TextEncoder().encode(t);
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

// one owner's source, and nothing else: the checker a far end runs holds exactly one corpus
const SOURCES = { 'Lumiea note, GEP and the entropic combiner': 'The combiner weighs each candidate by the entropy of the whole field, and abstains when no candidate stands clear of the rest.' };
const check = citeChecker({ sources: SOURCES, owner: 'the sample store' });

async function trip(claim, provenance, check_method) {
  const rec = { claim, provenance, check_method, status: 'provisional', confidence: 0, sha256: '' };
  rec.sha256 = await digest(utf8(identityText(rec)));
  const body = JSON.stringify({ record: rec, v: 'seam/1' }, ['record', 'check_method', 'claim', 's', 'p', 'o', 'confidence', 'provenance', 'sha256', 'status', 'v']);
  const receipt = await receive(body, { check, at: null });
  return { request: { body, bytes: utf8(body).length, wire_sha256: sha(body) }, receipt };
}

const kept = await trip(
  { s: 'the combiner', p: 'does', o: 'abstains when no candidate stands clear of the rest' },
  'Lumiea note, GEP and the entropic combiner', 'read it back from the note');
const refused = await trip(
  { s: 'the combiner', p: 'does', o: 'always picks the highest scoring candidate' },
  'Lumiea note, GEP and the entropic combiner', 'read it back from the note');
const nosource = await trip(
  { s: 'the combiner', p: 'does', o: 'abstains when no candidate stands clear of the rest' },
  'A paper this store does not hold', 'read it back from the paper');

const out = {
  v: 'seam-sample/1',
  what: 'One record each way across seam/1, with the receipt this end gave for exactly those bytes. Nothing has been sent anywhere: this is a file, written so the format can be matched.',
  contract: 'https://sjgant80-hub.github.io/assertion-store/seam/CONTRACT.md',
  for: 'Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC',
  how_to_check: [
    'The record hash covers the claim and where it came from, never its status: SHA-256 of {"s","p","o","provenance","check_method"} with s, p and o trimmed, lower-cased and single-spaced, in that key order, no spaces in the JSON.',
    'The receipt hash covers every other field of the receipt: canonical JSON, keys sorted at every depth.',
    'wire_sha256 is the SHA-256 of the request bytes exactly as they arrived.',
    'Recompute all three yourself. If any differs, refuse the record — that is the contract.',
  ],
  one_way: 'Whatever status a record arrives with, it is held as a proposal. Only the receiving end\'s own checker can retain it. A sender cannot promote itself.',
  the_checker: 'A general cite-or-refuse checker: a claim is retained only when its words read back out of a source this end holds, at the place the check method gives. Anything unsupported is REFUSED, not held.',
  examples: {
    'retained — the words read back': kept,
    'refused — the source says the opposite': refused,
    'refused — this end does not hold the source named': nosource,
  },
  credits: [
    'Powered by the Konomi architecture, created by Thomas Frumkin.',
    'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.',
  ],
};
writeFileSync('seam/SAMPLE-RECEIPT.json', JSON.stringify(out, null, 1) + '\n');
console.log('seam/SAMPLE-RECEIPT.json written — nothing was sent.\n');
for (const [name, t] of Object.entries(out.examples)) {
  console.log(`${name}\n  held_as ${t.receipt.held_as}  ·  record ${t.receipt.record === null ? 'null' : 'kept'}  ·  ${String(t.receipt.why).slice(0, 110)}`);
}
