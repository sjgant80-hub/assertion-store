// drill.mjs — attack the seam on purpose and count what gets through. Every number is a count of real attempts made
// with the same kernels the page runs; the answers do not depend on the clock or on which keys were drawn.
//
//   drill(input, { far }) → one real claim sealed and crossed, then:
//       transit    every single-character change, deletion and insertion to the bytes on the wire, plus every letter's
//                  case turned over and every digit moved on by one (changes the record hash does not always see)
//       reply      the same attacks on the far end's reply, wherever they alter what it says
//       swap       a different claim, sealed afresh and sent in its place
//       forged     the reply signed by another key, and the reply with its signature removed
//       promotion  the record sent claiming it is already retained, outstanding or a spore
//       never      grounding on records that crossed, against claims that never did
//   drillWitness(verdict) → every count in a real witness verdict changed by one, the badge and the anchor altered
import { witness, envelope, settle, exportCrossing, askCrossed, canon, verifyReply } from './crossing.mjs';
import { receive, sign, newKey } from './farend.mjs';

const parse = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
// one character bent but still plausible: a letter's case turned over, a digit moved on by one; null for the rest
export const turned = (c) => {
  if (/^[0-9]$/.test(c)) return String((Number(c) + 1) % 10);
  const low = c.toLowerCase(), up = c.toUpperCase();
  return low === up ? null : c === low ? up : low;
};
// the one-character attacks at position i
export const variants = (text, i) => {
  const at = (c) => text.slice(0, i) + c + text.slice(i + 1), bent = turned(text[i]);
  return [at(text[i] === '#' ? '$' : '#'), at(''), `${text.slice(0, i)}#${text.slice(i)}`, ...(bent === null ? [] : [at(bent)])];
};

async function transit(sent, far) {
  const out = { tried: 0, refused_at_far_end: 0, caught_on_return: 0, accepted: 0 };
  for (let i = 0; i < sent.length; i += 1) {
    for (const bent of variants(sent, i)) {
      const reply = await far(bent), res = await settle(sent, JSON.stringify(reply));
      out.tried += 1;
      if (res.ok) out.accepted += 1;
      else if (reply.held_as === 'refused') out.refused_at_far_end += 1;
      else out.caught_on_return += 1;
    }
  }
  return out;
}

async function replies(sent, reply) {
  const text = JSON.stringify(reply), real = canon(reply), out = { tried: 0, accepted: 0 };
  for (let i = 0; i < text.length; i += 1) {
    for (const bent of variants(text, i)) {
      const got = parse(bent);
      if (got !== undefined && canon(got) === real) continue;   // the same content, spelled the same: not a change
      const res = await settle(sent, bent);
      out.tried += 1;
      if (res.ok) out.accepted += 1;
    }
  }
  return out;
}

export async function drill(input, options) {
  const far = options && typeof options.far === 'function' ? options.far : receive;
  const made = witness(input);
  if (!made.ok) return { ok: false, why: made.why };
  const record = made.record, sent = envelope(record);
  if (sent === null) return { ok: false, why: 'the record is too large to send' };
  const reply = await far(sent), back = await settle(sent, JSON.stringify(reply));

  const other = witness({ claim: { ...record.claim, o: `${record.claim.o} (changed)` }, provenance: record.provenance, check_method: record.check_method });
  const swapped = other.ok ? await settle(sent, JSON.stringify(await far(envelope(other.record)))) : { outcome: 'not-sent' };

  const [mine, theirs] = [await newKey(), await newKey()];
  const signed = await sign(reply, mine), pin = (await verifyReply(signed)).fingerprint;
  const forged = {
    another_key: (await settle(sent, JSON.stringify(await sign(reply, theirs)), { pin })).outcome,
    signature_removed: (await settle(sent, JSON.stringify(reply), { pin })).outcome,
  };

  const promotion = { tried: 0, promoted: 0 };
  for (const status of ['retained', 'outstanding', 'spore']) {
    const got = await far(envelope({ ...record, status }));
    promotion.tried += 1;
    if (got.held_as !== 'provisional') promotion.promoted += 1;
  }

  // a far end whose own check keeps the one claim that crossed, so grounding has something real to stand on
  const kept = await receive(sent, { check: () => ({ held_as: 'retained', verdict: 'PASS', why: 'kept for the grounding drill' }) });
  const crossed = [exportCrossing({ sent, reply: kept, outcome: (await settle(sent, JSON.stringify(kept))).outcome })];
  const never = { crossed: (await askCrossed(record.claim, crossed)).verdict, asked: 0, grounded: 0 };
  for (const o of [`${record.claim.s} (never sent)`, `not ${record.claim.s}`, `another ${record.claim.s}`]) {
    const { verdict } = await askCrossed({ ...record.claim, s: o }, crossed);
    never.asked += 1;
    if (verdict !== 'unknown') never.grounded += 1;
  }

  return {
    ok: true, v: 'seam-drill/1',
    roundtrip: { sealed: record.sha256, returned: reply.record_sha256, outcome: back.outcome, sent_bytes: sent.length },
    transit: await transit(sent, far), reply: await replies(sent, reply), swap: swapped.outcome, forged, promotion, never,
  };
}

// a number one higher, a flag turned over; anything else is left (null)
export const bend = (v) => (typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : null);
// forgeries(verdict) → the verdict with each thing its anchor covers changed once: every count and flag, the badge and
// the anchor itself. The survivor report is notes for a reader and is outside the anchor, so it is not attacked.
export function forgeries(verdict) {
  const s = verdict.summary, out = [];
  for (const [k, v] of Object.entries(s)) if (bend(v) !== null) out.push({ ...verdict, summary: { ...s, [k]: bend(v) } });
  s.perFile.forEach((file, i) => {
    for (const [k, v] of Object.entries(file)) if (bend(v) !== null) out.push({ ...verdict, summary: { ...s, perFile: s.perFile.map((f, j) => (j === i ? { ...f, [k]: bend(v) } : f)) } });
  });
  out.push({ ...verdict, badge: !verdict.badge });
  out.push({ ...verdict, hash: `${verdict.hash.slice(0, -1)}${verdict.hash.endsWith('0') ? '1' : '0'}` });
  return out;
}

export async function drillWitness(verdict) {
  const real = witness({ witness: verdict });
  if (!real.ok) return { ok: false, why: real.why };
  const bent = forgeries(verdict);
  return { ok: true, sealed: real.record.sha256, tried: bent.length, accepted: bent.filter((v) => witness({ witness: v }).ok).length };
}

export default { turned, variants, bend, forgeries, drill, drillWitness };
