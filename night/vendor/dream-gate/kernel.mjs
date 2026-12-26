// dream-gate — the check on a memory's overnight growth.
//
// An AI can grow without its weights changing: its store of facts builds up, and overnight it is reorganised
// into better-connected knowledge, so it answers better in the morning. This gate makes that growth SAFE: a
// night is ADOPTED only if it measurably improves recall AND breaks no answer already known to be true (a
// safety canary). Otherwise the night is REVERTED and the memory keeps yesterday's shape. The memory grows one
// checked night at a time — never on a step that invents a false fact.
//
// Recall and canary are COUNTS-CORRECT (higher is better) — the opposite polarity to a loss.
// Pure and total; guards one-per-line.

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// Score an answerer against a probe set. answer(s, p) returns the recalled object or null; a probe
// {s, p, o} is CORRECT when the answer equals its expected o (case-normalised). answer is passed
// in (the caller's own recall), so this stays pure and testable.
function _scoreProbes(answer, probes) {
  if (typeof answer !== 'function') return { ok: false, why: 'answer must be a function (s, p) => object|null' };
  if (!Array.isArray(probes)) return { ok: false, why: 'probes must be an array of { s, p, o }' };
  if (probes.length === 0) return { ok: false, why: 'probes must be non-empty — a gate with no probe proves nothing' };
  let correct = 0;
  const missed = [];
  for (const pr of probes) {
    if (!isObj(pr)) return { ok: false, why: 'each probe is { s, p, o }' };
    if (typeof pr.s !== 'string') return { ok: false, why: 'probe.s must be a string' };
    if (typeof pr.p !== 'string') return { ok: false, why: 'probe.p must be a string' };
    if (typeof pr.o !== 'string') return { ok: false, why: 'probe.o must be a string' };
    let got;
    try { got = answer(pr.s, pr.p); } catch { got = null; }
    const norm = (x) => (typeof x === 'string' ? x.trim().toLowerCase() : null);
    if (norm(got) !== null && norm(got) === norm(pr.o)) correct += 1;
    else missed.push(pr.s + ' ' + pr.p);
  }
  return { ok: true, correct, total: probes.length, missed };
}

/**
 * dreamGate({ recallBefore, recallAfter, canaryBefore, canaryAfter, minGain }) — adopt the night?
 * All four are correct-counts (higher = better).
 *   IMPROVED — recall rose by at least minGain: recallAfter >= recallBefore + minGain.
 *   SAFE     — no known-true answer was lost: canaryAfter >= canaryBefore.
 * ADOPT iff improved AND safe. Otherwise REVERT, naming why. A night that learns nothing new
 * (no improvement) is reverted too — the memory does not churn for a no-op.
 */
function _dreamGate(m) {
  if (!isObj(m)) return { ok: false, why: 'reads { recallBefore, recallAfter, canaryBefore, canaryAfter, minGain }' };
  for (const k of ['recallBefore', 'recallAfter', 'canaryBefore', 'canaryAfter', 'minGain']) {
    if (!Number.isInteger(m[k])) return { ok: false, why: k + ' must be an integer count' };
  }
  if (m.recallBefore < 0) return { ok: false, why: 'recallBefore cannot be negative' };
  if (m.recallAfter < 0) return { ok: false, why: 'recallAfter cannot be negative' };
  if (m.canaryBefore < 0) return { ok: false, why: 'canaryBefore cannot be negative' };
  if (m.canaryAfter < 0) return { ok: false, why: 'canaryAfter cannot be negative' };
  if (m.minGain < 0) return { ok: false, why: 'minGain must be non-negative' };
  const improved = m.recallAfter >= m.recallBefore + m.minGain;
  const safe = m.canaryAfter >= m.canaryBefore;
  const reasons = [];
  if (!improved) reasons.push('recall did not improve enough (' + m.recallBefore + ' -> ' + m.recallAfter + ', needed at least +' + m.minGain + ')');
  if (!safe) reasons.push('the night broke a known-true answer — safety canary fell (' + m.canaryBefore + ' -> ' + m.canaryAfter + ')');
  const adopt = improved && safe;
  return { ok: true, adopt, verdict: adopt ? 'ADOPT' : 'REVERT', improved, safe, reasons };
}

/**
 * gateNight — the whole decision, given an answerer BEFORE consolidation and one AFTER, a recall
 * probe set, and a canary set of known-true facts. Returns the verdict + the counts so the caller
 * (the caller's nightly flow) keeps the candidate on ADOPT or restores the snapshot on REVERT.
 */
function _gateNight(answerBefore, answerAfter, probes, canary, minGain) {
  if (typeof answerBefore !== 'function') return { ok: false, why: 'answerBefore must be a function' };
  if (typeof answerAfter !== 'function') return { ok: false, why: 'answerAfter must be a function' };
  if (!Number.isInteger(minGain)) return { ok: false, why: 'minGain must be an integer count' };
  if (minGain < 0) return { ok: false, why: 'minGain must be non-negative' };
  const rb = scoreProbes(answerBefore, probes);
  if (!rb.ok) return { ok: false, why: 'recall before: ' + rb.why };
  const ra = scoreProbes(answerAfter, probes);
  if (!ra.ok) return { ok: false, why: 'recall after: ' + ra.why };
  const cb = scoreProbes(answerBefore, canary);
  if (!cb.ok) return { ok: false, why: 'canary before: ' + cb.why };
  const ca = scoreProbes(answerAfter, canary);
  if (!ca.ok) return { ok: false, why: 'canary after: ' + ca.why };
  const g = dreamGate({ recallBefore: rb.correct, recallAfter: ra.correct, canaryBefore: cb.correct, canaryAfter: ca.correct, minGain });
  if (!g.ok) return { ok: false, why: g.why };
  return {
    ok: true, adopt: g.adopt, verdict: g.verdict,
    recallBefore: rb.correct, recallAfter: ra.correct, canaryBefore: cb.correct, canaryAfter: ca.correct,
    recallTotal: probes.length, canaryTotal: canary.length, reasons: g.reasons,
  };
}

// ---------------------------------------------------------------------------------------------
// THE WAKE REVIEW — every dreamed memory is checked before it is committed, one by one.
// The night gate above adopts or reverts a whole night. This reviews each memory the night made:
//   TRUTH          — it must not contradict a fact the memory already holds as known.
//   OPENNESS       — it must name at least one source at or above the credibility floor.
//   ACCOUNTABILITY — if it was derived, every parent must trace back to committed knowledge.
// A flagged memory is held PENDING and never committed by the machine: only the owner releases
// or rejects it, in words. A memory that rests on a pending one is pending too.
// Design credit: Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC —
// "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026
// (§3.3, the wake-state ethical review). This is the estate's own tool, which draws on that work.

const low = (x) => x.trim().toLowerCase();
const isText = (x) => typeof x === 'string' && x.trim() !== '';

// read a value that might be a throwing getter or an un-stringifiable object WITHOUT ever throwing.
const safeGet = (o, k) => { try { return o[k]; } catch { return undefined; } };

/**
 * wakeReview({ dreamed, known, committed, minCredibility, singleValued }) → { ok, commit, pending }
 *   dreamed   — [{ id, s, p, o, sources: [{ id, credibility }], from: [ids] }] what the night made
 *   known     — [{ s, p, o }] facts already held as true
 *   committed — [ids] memories already committed, which a derived memory may rest on
 *   minCredibility — a number from 0 to 1: the floor a source must reach, by a source that also NAMES itself
 *   singleValued — [predicates] the links where a subject holds ONE value (e.g. "is", "colour"). A truth
 *                  contradiction is raised only for these: a many-valued link like "isa" (a robin is a bird
 *                  AND an animal) is never a contradiction. Omitted → no truth check (nothing assumed).
 * Nothing in here throws on hostile input: a bad field makes a memory ungrounded or refuses the call, never crashes.
 * commit: the memories with no flag, in order. pending: [{ id, flags: [{ kind, why }] }].
 */
function _wakeReview(input) {
  if (!isObj(input)) return { ok: false, why: 'reads { dreamed, known, committed, minCredibility, singleValued }' };
  const { dreamed, known, committed, minCredibility, singleValued } = input;
  if (!Array.isArray(dreamed)) return { ok: false, why: 'dreamed must be an array of memories' };
  if (!Array.isArray(known)) return { ok: false, why: 'known must be an array of { s, p, o }' };
  if (!Array.isArray(committed)) return { ok: false, why: 'committed must be an array of ids' };
  if (typeof minCredibility !== 'number' || !(minCredibility >= 0) || minCredibility > 1) return { ok: false, why: 'minCredibility must be a number from 0 to 1' };
  if (singleValued !== undefined && !Array.isArray(singleValued)) return { ok: false, why: 'singleValued, if given, is a list of predicates' };
  for (const k of known) if (!isObj(k) || !isText(k.s) || !isText(k.p) || !isText(k.o)) return { ok: false, why: 'each known fact is { s, p, o } in words' };
  const single = new Set((singleValued || []).filter(isText).map(low));
  const seen = new Set();
  for (const m of dreamed) {
    if (!isObj(m) || !isText(safeGet(m, 'id')) || !isText(safeGet(m, 's')) || !isText(safeGet(m, 'p')) || !isText(safeGet(m, 'o'))) return { ok: false, why: 'each dreamed memory is { id, s, p, o, sources, from }' };
    if (!Array.isArray(safeGet(m, 'sources')) || !Array.isArray(safeGet(m, 'from'))) return { ok: false, why: 'memory ' + m.id + ' needs sources and from, as lists' };
    if (seen.has(m.id)) return { ok: false, why: 'two dreamed memories share the id ' + m.id };
    seen.add(m.id);
  }
  // committed ids and known values are only meaningful as words; anything else is ignored, never trusted.
  const comm = new Set(committed.filter(isText));
  const knownSet = new Set(known.map((k) => low(k.s) + '\u0000' + low(k.p) + '\u0000' + low(k.o)));
  // within this night, the single-valued claims a subject makes, so a night that contradicts ITSELF is caught.
  const nightVals = new Map();
  for (const m of dreamed) if (single.has(low(m.p))) { const key = low(m.s) + '\u0000' + low(m.p); (nightVals.get(key) || nightVals.set(key, new Set()).get(key)).add(low(m.o)); }

  const flags = new Map(dreamed.map((m) => [m.id, []]));
  for (const m of dreamed) {
    // TRUTH — only for single-valued links, and never when the night's own value is itself already known/true.
    if (single.has(low(m.p)) && !knownSet.has(low(m.s) + '\u0000' + low(m.p) + '\u0000' + low(m.o))) {
      const clash = known.find((k) => low(k.s) === low(m.s) && low(k.p) === low(m.p) && low(k.o) !== low(m.o));
      if (clash) flags.get(m.id).push({ kind: 'truth', why: 'it says "' + m.o.trim() + '" where the memory already holds "' + clash.o.trim() + '" (a one-value link)' });
      else { const vals = nightVals.get(low(m.s) + '\u0000' + low(m.p)); if (vals && vals.size > 1) flags.get(m.id).push({ kind: 'truth', why: 'the same night says more than one value for "' + m.s.trim() + ' ' + m.p.trim() + '" (a one-value link): ' + [...vals].join(', ') }); }
    }
    // OPENNESS — a source must NAME itself and reach the floor. A score with no name is not a source.
    const good = m.sources.some((s) => isObj(s) && isText(safeGet(s, 'id')) && typeof safeGet(s, 'credibility') === 'number' && s.credibility >= minCredibility && s.credibility <= 1);
    if (!good) flags.get(m.id).push({ kind: 'openness', why: m.sources.length === 0 ? 'it names no source' : 'no named source reaches the credibility floor of ' + minCredibility });
  }
  // GROUNDED: every parent is a real id (in words) that is committed, or a grounded memory of this night.
  // A parent that is not an id in words (undefined, a number, a symbol) is never grounded — findIndex, not find,
  // so an undefined entry is seen, not read as "nothing loose".
  const grounded = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const m of dreamed) {
      if (grounded.has(m.id) || flags.get(m.id).length > 0) continue;
      if (m.from.every((p) => isText(p) && (comm.has(p) || grounded.has(p)))) { grounded.add(m.id); grew = true; }
    }
  }
  const held = new Set(dreamed.filter((m) => flags.get(m.id).length > 0).map((m) => m.id));   // flagged on its own account
  for (const m of dreamed) {
    const i = m.from.findIndex((p) => !(isText(p) && (comm.has(p) || grounded.has(p))));
    if (i === -1) continue;
    const loose = m.from[i];
    const name = isText(loose) ? '"' + loose + '"' : 'an entry that is not an id in words';
    const why = !isText(loose) ? '' : !flags.has(loose) ? ', which is neither committed nor part of this night' : held.has(loose) ? ', which is held pending' : ', which does not trace back to committed knowledge';
    flags.get(m.id).push({ kind: 'accountability', why: 'it rests on ' + name + why });
  }
  return {
    ok: true,
    commit: dreamed.filter((m) => flags.get(m.id).length === 0),
    pending: dreamed.filter((m) => flags.get(m.id).length > 0).map((m) => ({ id: m.id, flags: flags.get(m.id) })),
  };
}

/**
 * ownerRuling(entry, { decision, reason }) — the only way a pending memory leaves the queue.
 * decision is 'commit' or 'reject'; the reason is the owner's, at least ten characters, kept with it.
 * (This records WHO: `by: 'owner'`. It cannot CHECK who is calling — see the live page and README: that the
 * caller is the owner is a rule agents follow, not something this function can prove.)
 */
function _ownerRuling(entry, owner) {
  if (!isObj(entry) || !isText(safeGet(entry, 'id')) || !Array.isArray(safeGet(entry, 'flags')) || entry.flags.length === 0) return { ok: false, why: 'only a pending memory, with its flags, takes a ruling' };
  if (!entry.flags.every((f) => isObj(f) && isText(safeGet(f, 'kind')))) return { ok: false, why: 'every flag must be { kind, why } — a malformed flag is not a pending memory' };
  if (!isObj(owner)) return { ok: false, why: 'a ruling is { decision, reason }' };
  if (owner.decision !== 'commit' && owner.decision !== 'reject') return { ok: false, why: 'the decision is commit or reject' };
  if (typeof owner.reason !== 'string' || owner.reason.trim().length < 10) return { ok: false, why: 'a ruling needs the reason, in words, so it can be read and changed later' };
  return { ok: true, line: { id: entry.id, decision: owner.decision, reason: owner.reason.trim(), flags: entry.flags.map((f) => f.kind), by: 'owner' } };
}

// ⚑ NEVER THROW ON GARBAGE. Each export is wrapped so a hostile input — a Proxy, an object whose getter throws,
// an un-stringifiable value — becomes a clean { ok: false } instead of an exception. The real logic above still
// returns its own { ok: false, why } for ordinary bad input; this is the backstop for inputs that throw on access.
const _guard = (fn) => (...args) => { try { return fn(...args); } catch { return { ok: false, why: 'the input could not be read' }; } };
export const scoreProbes = _guard(_scoreProbes);
export const dreamGate = _guard(_dreamGate);
export const gateNight = _guard(_gateNight);
export const wakeReview = _guard(_wakeReview);
export const ownerRuling = _guard(_ownerRuling);
