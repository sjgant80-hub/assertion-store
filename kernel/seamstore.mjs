// seamstore.mjs — the far end's own check for a claim it can check: an element claim that crossed the seam is judged by
// this store's own rules, against both sources held by their hashes, after every control passes. Nothing the sender said
// about the claim is used: only its subject, predicate and object. The write is the store's own two moves, prepare
// (zero writes, everything fixed by hash) then execute, and the manifest goes back with the receipt.
//
//   worldOf(manifest, texts, controls) → { sources, controls, tables } this far end checks against, or null
//   claimFrom(record, tables)          → the element claim the record makes, or null when this store cannot read it
//   judgeRecord(record, world)         → { held_as, verdict, why, manifest }, or null when there is no checker for it
// Pure and total: no clock, no network, no I/O; garbage gives null or a refusal, never a throw.
import E from './elements.mjs';
import S from './store.mjs';
import M from './manifest.mjs';

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x) => (typeof x === 'string' ? x.trim() : '');
// the predicates this store reads, and the relation each one names
const RELATION = { symbol: 'symbol', name: 'name', 'atomic weight': 'weight', 'standard atomic weight': 'weight', weight: 'weight' };
const SENTENCE = {
  symbol: (s, o) => `the symbol of ${s} is ${o}`,
  name: (s, o) => `the name of ${s} is ${o}`,
  weight: (s, o) => `the atomic weight of ${s} is ${o}`,
};

export function worldOf(manifest, texts, controls) {
  const list = isObj(manifest) && Array.isArray(manifest.sources) ? manifest.sources : [];
  const sources = list.map((m) => ({ id: str(isObj(m) ? m.id : ''), text: isObj(texts) && isObj(m) ? texts[m.file] : null, sha256: str(isObj(m) ? m.sha256 : '') }));
  const pub = sources.find((x) => x.id === 'pubchem'), wiki = sources.find((x) => x.id === 'wikidata');
  if (!pub || !wiki || typeof pub.text !== 'string' || typeof wiki.text !== 'string' || !Array.isArray(controls) || controls.length === 0) return null;
  return { sources, controls, tables: [E.parsePubchem(pub.text), E.parseWikidata(wiki.text)] };
}

export function claimFrom(record, tables) {
  const c = isObj(record) && isObj(record.claim) ? record.claim : {};
  const word = str(c.p).toLowerCase().replace(/\s+/g, ' ');
  if (!Object.prototype.hasOwnProperty.call(RELATION, word)) return null;
  // an empty subject or object makes no sentence the reader accepts, so it needs no guard of its own
  const relation = RELATION[word], subject = str(c.s), object = str(c.o);
  const read = E.read(SENTENCE[relation](/^\d{1,3}$/.test(subject) ? `element ${subject}` : subject, object), tables);
  return read.ok && read.claim.relation === relation ? read.claim : null;
}

export function judgeRecord(record, world) {
  try {
    if (!isObj(world) || !Array.isArray(world.sources) || !Array.isArray(world.tables)) return null;
    const claim = claimFrom(record, world.tables);
    if (claim === null) return null;
    const input = { sources: world.sources, controls: world.controls, proposals: [{ claim, proposer: 'seam' }] };
    const empty = S.create(E.DOMAIN.id);
    const prepared = M.prepare(empty, E.domain, input).manifest;
    const done = M.execute(empty, E.domain, input, prepared);
    const kept = done.store.records[`${claim.subject}|${claim.relation}|${claim.value}`];
    const checkers = Object.values(done.store.checkers).filter((c) => c.state === 'active').length;
    const why = checkers === 0 ? 'no checker passed every control against a source with its recorded hash, so nothing is kept' : kept.why;
    return { held_as: kept.status === 'retained' ? 'retained' : 'outstanding', verdict: kept.verdict, why: `element ${claim.subject}, ${claim.relation} "${claim.value}": ${why}`, manifest: done.manifest };
  } catch { return null; }
}

export default { worldOf, claimFrom, judgeRecord };
