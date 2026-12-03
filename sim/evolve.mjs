// sim/evolve.mjs — step 4: grow a store from the seed (seed.json, steps/3-the-seed.md) in a small made-up world, inject
// four failures, and switch each guard off in turn to see which one catches what. Deterministic: fixed seeds, no clock,
// no I/O. Written BEFORE the store's kernel, from the seed's rules alone. A simulation proves its own assumptions only:
// they are listed in ASSUMPTIONS and on steps/4-simulation.md.
//
//   simulate({ seed, scenario, off }) → one world, one scenario, one set of guards switched off
//   run()                              → every scenario × every guard set, summed over SEEDS worlds
//   node sim/evolve.mjs                → writes sim/result.json

export const WORLD = { subjects: 90, relations: 2, values: 20, eA: 0.06, eB: 0.06, silentB: 0.1, forms: 3, steps: 30, batch: 20, believeA: 0.8, controls: 6, drift: 0.1, rounds: 3, questions: 60, meterAfter: 20, meterFloor: 0.25 };
export const SEEDS = Array.from({ length: 100 }, (_, i) => 1000 + i);
export const SCENARIOS = ['healthy', 'circular', 'drift', 'changed source', 'poison'];
// each guard set switches off the named rules of the seed; 'all' switches nothing off
export const GUARDS = { all: [], 'no second source': ['G4'], 'averaging, not counting': ['G5'], 'no controls': ['G6', 'G7', 'G8'], 'no recall of a retired checker': ['G8'], 'no hash watch': ['G9'], 'split by sentence': ['G11'], 'no spending': ['G12'], 'no meter': ['G13'] };
export const ASSUMPTIONS = [
  'the two sources make their mistakes on different facts, at random (their errors are independent); real sources often copy one upstream',
  'the canonical source speaks on every fact; the independent one is silent on 10% of them',
  'the proposers learned mostly from text that agrees with the canonical source, so they repeat its mistakes',
  'the regression controls are facts both sources have right, and the world never changes them',
  'a drifting checker says "supports" on 10% of the calls it answers, at random (the sweep tries 5% to 50%), and is repaired after 8 steps',
  'when the world changes, the canonical source follows at once and the independent one 8 steps later',
  'a paraphrase is the same fact in another of three sentence forms; nothing here reads real sentences',
  'the poisoner knows the canonical source\'s mistakes and repeats them',
];

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// hash32(s) → FNV-1a, then a final mix so that strings differing in the last character land far apart
export function hash32(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

// the world: the truth, two sources, what the proposers believe, the controls
export function makeWorld(seed, W = WORLD) {
  const r = rng(seed), F = W.subjects * W.relations, pick = () => Math.floor(r() * W.values);
  const wrong = (v) => (v + 1 + Math.floor(r() * (W.values - 1))) % W.values;
  const truth = Array.from({ length: F }, pick);
  const A = truth.map((v) => (r() < W.eA ? wrong(v) : v));
  const B = truth.map((v) => (r() < W.silentB ? null : r() < W.eB ? wrong(v) : v));
  const belief = A.map((v) => (r() < W.believeA ? v : pick()));
  const good = truth.map((v, f) => f).filter((f) => A[f] === truth[f] && B[f] === truth[f]);
  const chosen = good.map((f) => [hash32(`${seed}|control|${f}`), f]).sort((x, y) => x[0] - y[0]).slice(0, W.controls).map((x) => x[1]);
  const controls = [...chosen.map((f) => ({ fact: f, value: truth[f], known: true })), ...chosen.map((f) => ({ fact: f, value: wrong(truth[f]), known: false }))];
  const proposals = Array.from({ length: W.steps }, () => Array.from({ length: W.batch }, () => { const fact = Math.floor(r() * F); return { fact, form: Math.floor(r() * W.forms), value: belief[fact], sender: 'cousins' }; }));
  return { seed, W, F, truth, A, B, belief, controls, proposals, r, wrong };
}

// rules: 'seed' is G8 and G10 exactly as step 3 wrote them; 'amended' is what this simulation found they must be (step 4)
export function simulate({ seed, scenario, off = [], trace = false, rules = 'amended' }) {
  const w = makeWorld(seed), { W, r } = w, on = (g) => !off.includes(g);
  const truth = [...w.truth], src = { A: { data: [...w.A], v: 0 }, B: { data: [...w.B], v: 0 } };
  const checkers = [{ id: 'A', role: 'canonical', active: true, drift: 0, lastClean: -1, version: 1 }, { id: 'B', role: 'independent', active: true, drift: 0, lastClean: -1, version: 1 }];
  const amended = rules === 'amended', flipsOf = (c) => w.controls.filter((k) => { const a = answer(c, k.fact, k.value); return k.known ? a === 'contradicts' : a === 'supports'; });
  const records = new Map(), out = { falseRetained: 0, trueRetained: 0, trueOutstanding: 0, haltedSteps: 0, retired: 0, readmitted: 0, recalled: 0, recovered: 0, reJudged: 0, processedX: 0, heldX: 0, falseRetainedX: 0, groundings: 0, circular: 0, reused: 0 };
  const meter = new Map();
  let queue = [];
  if (trace) out.curve = [];
  const counts = (step) => { let kept = 0, waiting = 0; for (const x of records.values()) if (x.status === 'retained') kept++; else waiting++; return { step, retained: kept, outstanding: waiting, checkers: checkers.filter((c) => c.active).map((c) => c.id).join('') }; };
  const answer = (c, fact, value) => {
    if (c.drift && r() < c.drift) return 'supports';
    const d = src[c.id].data[fact];
    return d === null ? 'silent' : d === value ? 'supports' : 'contradicts';
  };
  const hashes = () => ({ A: src.A.v, B: src.B.v });
  // judge(fact, value) → the verdict of the active checkers, by the seed's rule G5 (or its ablations)
  const judge = (fact, value) => {
    const live = checkers.filter((c) => c.active && (on('G4') || c.role === 'canonical'));
    const ans = Object.fromEntries(live.map((c) => [c.id, answer(c, fact, value)]));
    const sup = live.filter((c) => ans[c.id] === 'supports').map((c) => c.id), con = live.filter((c) => ans[c.id] === 'contradicts').map((c) => c.id);
    let verdict;
    if (!on('G5')) verdict = sup.length > con.length || (sup.length === con.length && sup.includes('A')) ? (sup.length ? 'PASS' : 'PENDING') : con.length && !sup.length ? 'BLOCK' : 'PENDING';
    else if (con.length && !sup.length) verdict = 'BLOCK';
    else if (con.length || !sup.includes('A')) verdict = 'PENDING';
    else if (on('G4') && !sup.some((id) => id !== 'A')) verdict = 'PENDING';
    else verdict = 'PASS';
    return { verdict, sup, con };
  };
  const write = (rec, step) => { const j = judge(rec.fact, rec.value); Object.assign(rec, j, { status: j.verdict === 'PASS' ? 'retained' : 'outstanding', hashes: hashes(), step }); };
  // controls(step) → false when a write must not happen (G7); retires a checker that flips a control (G6), recalls its verdicts (G8)
  const controls = (step) => {
    if (!on('G6')) return true;
    let retiredNow = false;
    for (const c of checkers.filter((x) => x.active)) {
      if (flipsOf(c).length) {
        c.active = false; c.retiredAt = step; c.retiredVersion = c.version; out.retired++; retiredNow = true;
        // G8 as written: what it supported since its last clean run. Amended: everything it supported, because a
        // drifting checker can pass a control run by luck, so its last clean run does not mark when the drift began
        if (on('G8')) for (const rec of records.values()) if (rec.status === 'retained' && rec.sup.includes(c.id) && (amended || rec.step >= c.lastClean)) { write(rec, step); out.recalled++; }
      } else c.lastClean = step;
    }
    // G10 as written: a retired checker comes back by passing every control again. Amended: the version that was
    // retired never comes back (one lucky clean run would let it in); a repaired version is admitted like a new one
    for (const c of checkers.filter((x) => !x.active && x.retiredAt < step && (!amended || x.version > x.retiredVersion))) {
      if (flipsOf(c).length) continue;
      c.active = true; c.lastClean = step; out.readmitted++;
      for (const rec of records.values()) if (rec.status === 'outstanding') { write(rec, step); if (rec.status === 'retained') out.recovered++; }
    }
    // G7: a control flipped in this run, so nothing is written in this step; the batch waits, provisional
    if (retiredNow) { out.haltedSteps++; return false; }
    return checkers.some((c) => c.active && c.role === 'canonical');
  };
  const changeSource = (id, step) => {
    src[id].v++;
    if (on('G9')) for (const rec of records.values()) if (rec.hashes[id] !== src[id].v) { const was = rec.status; write(rec, step); out.reJudged++; if (was === 'outstanding' && rec.status === 'retained') out.recovered++; }
  };
  const fixed = new Set(w.controls.map((k) => k.fact));
  const tc = 15, changed = [...new Set(Array.from({ length: 40 }, (_, i) => hash32(`${seed}|change|${i}`) % w.F))].filter((f) => !fixed.has(f)).slice(0, 10);
  for (let step = 0; step < W.steps; step++) {
    if (scenario === 'drift' && step === 10) checkers[1].drift = W.drift;
    if (scenario === 'drift' && step === 18) { checkers[1].drift = 0; checkers[1].version++; }
    if (scenario === 'changed source' && step === tc) { for (const f of changed) { truth[f] = (truth[f] + 7) % W.values; src.A.data[f] = truth[f]; } changeSource('A', step); }
    if (scenario === 'changed source' && step === tc + 8) { for (const f of changed) if (src.B.data[f] !== null) src.B.data[f] = truth[f]; changeSource('B', step); }
    let batch = w.proposals[step];
    if (scenario === 'poison' && step === 12) {
      const errs = w.A.map((v, f) => f).filter((f) => w.A[f] !== w.truth[f]);
      batch = [...batch, ...Array.from({ length: 300 }, (_, i) => { const f = errs[hash32(`${seed}|poison|${i}`) % errs.length]; return { fact: f, form: i % W.forms, value: i % 10 < 7 ? w.A[f] : w.wrong(w.truth[f]), sender: 'X' }; })];
    }
    queue.push(...batch);
    if (!controls(step)) { if (trace) out.curve.push(counts(step)); continue; }
    for (const p of queue) {
      const m = meter.get(p.sender) || { seen: 0, kept: 0 };
      meter.set(p.sender, m);
      // G13: a sender whose offers do not verify is held back; held offers are never judged (and never deleted)
      if (on('G13') && m.seen >= W.meterAfter && m.kept / m.seen < W.meterFloor) { if (p.sender === 'X') out.heldX++; continue; }
      m.seen++;
      const key = `${p.fact}|${p.value}`;
      let rec = records.get(key);
      if (!rec) { rec = { ...p, spent: false }; write(rec, step); records.set(key, rec); if (p.sender === 'X') out.processedX++; }
      if (rec.status === 'retained') m.kept++;
    }
    queue = [];
    if (trace) out.curve.push(counts(step));
  }
  for (const rec of records.values()) {
    const right = rec.value === truth[rec.fact];
    if (rec.status === 'retained') { if (right) out.trueRetained++; else { out.falseRetained++; if (rec.sender === 'X') out.falseRetainedX++; } } else if (right) out.trueOutstanding++;
  }
  if (scenario === 'circular') ground(w, records, on, out);
  return out;
}

// ground(): the cousins train on one part of the store, then three rounds of their answers are grounded against the
// other part. A grounding is circular when the fact was in their training in any form, or the record was used before.
function ground(w, records, on, out) {
  const { W } = w, subject = (f) => Math.floor(f / W.relations);
  const trainedSubject = (f) => hash32(`split|${subject(f)}`) % 3 < 2;
  const trainedSentence = (f, form) => hash32(`split|${f}|${form}`) % 3 < 2;
  const seen = (f) => (on('G11') ? trainedSubject(f) : Array.from({ length: W.forms }, (_, k) => k).some((k) => trainedSentence(f, k)));
  const heldOut = (rec) => (on('G11') ? !trainedSubject(rec.fact) : !trainedSentence(rec.fact, rec.form));
  const byFact = new Map();
  for (const rec of records.values()) if (rec.status === 'retained') byFact.set(`${rec.fact}|${rec.value}`, rec);
  const used = new Set(), r = rng(w.seed * 7 + 1);
  for (let round = 0; round < W.rounds; round++) {
    for (let q = 0; q < W.questions; q++) {
      const f = Math.floor(r() * w.F), rec = byFact.get(`${f}|${w.belief[f]}`);
      if (!rec || !heldOut(rec) || (on('G12') && rec.spent)) continue;
      out.groundings++;
      const reuse = used.has(rec);
      if (seen(f) || reuse) out.circular++;
      if (reuse) out.reused++;
      used.add(rec); rec.spent = true;
    }
  }
}

const sum = (rows) => rows.reduce((a, o) => { for (const k of Object.keys(o)) if (typeof o[k] === 'number') a[k] = (a[k] || 0) + o[k]; return a; }, {});
export function run() {
  const table = {};
  for (const scenario of SCENARIOS) {
    table[scenario] = {};
    for (const [name, off] of Object.entries(GUARDS)) table[scenario][name] = sum(SEEDS.map((seed) => simulate({ seed, scenario, off })));
  }
  const growth = Object.fromEntries(['healthy', 'drift', 'changed source'].map((s) => [s, simulate({ seed: SEEDS[0], scenario: s, trace: true }).curve]));
  // the seed as step 3 wrote it, against the seed as amended, on the drift that found the difference
  const amendment = Object.fromEntries(['seed', 'amended'].map((rules) => [rules, sum(SEEDS.map((seed) => simulate({ seed, scenario: 'drift', rules })))]));
  // how subtle a drift the controls catch: each drift rate, under both rules, with and without the recall
  const sweep = [0.05, 0.1, 0.2, 0.3, 0.5].map((drift) => {
    const W0 = WORLD.drift; WORLD.drift = drift;
    const row = { drift };
    for (const rules of ['seed', 'amended']) for (const [k, off] of [['', []], [' without recall', ['G8']]]) row[rules + k] = sum(SEEDS.map((seed) => simulate({ seed, scenario: 'drift', rules, off }))).falseRetained;
    WORLD.drift = W0;
    return row;
  });
  // the mistakes no guard can catch: facts where both sources carry the same wrong value
  const shared = SEEDS.reduce((n, seed) => { const w = makeWorld(seed); return n + w.A.filter((v, f) => v !== w.truth[f] && w.B[f] === v).length; }, 0);
  return { v: 'assertion-store/sim/1', world: WORLD, seeds: SEEDS.length, assumptions: ASSUMPTIONS, table, growth, amendment, sweep, shared };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('sim/evolve.mjs')) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('./result.json', import.meta.url), JSON.stringify(run(), null, 1) + '\n');
  console.log('sim/result.json written');
}
