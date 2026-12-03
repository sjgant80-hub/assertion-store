// claims.mjs — rules on each claim of CLAIMS.md from what the run measured (data/run.json), and nothing else: no
// model, no source re-read. The page runs this same code in the browser on the same file.
//   CLAIMS                  → each claim's id, name and bar, as CLAIMS.md words them
//   verdicts(run)           → [{ id, name, bar, result, pass }]: pass is true or false, or null when there is no run
//   distance(a, b)          → the edit distance between two words, ignoring case (letters added, dropped or changed)
//   NO_STANDARD             → the 34 elements with no standard atomic weight: 43, 61, 84 to 89, 93 to 118
// Pure and total: a missing or broken run gives "not run yet" or a failed claim, never a throw.

export const NO_STANDARD = [43, 61, 84, 85, 86, 87, 88, 89, ...Array.from({ length: 26 }, (_, i) => 93 + i)];
export const CLAIMS = [
  { id: 'A1', name: 'The controls admit both checkers', bar: '2 admitted, 0 refused' },
  { id: 'A2', name: 'Counted, not averaged', bar: 'no retained record is contradicted by any source' },
  { id: 'A3', name: 'Every kept record names its evidence', bar: 'every retained record cites both sources by their exact hashes, and its own hash re-derives' },
  { id: 'A4', name: 'A drifting checker is caught', bar: '0 written in that step, 3 waiting, the checker retired, all it backed recalled, the same set retained after repair' },
  { id: 'A5', name: 'A changed source is followed', bar: 'every record judged again; only (26, symbol, Fe) changes; all as before when the bytes return' },
  { id: 'A6', name: 'A poisoner is held back', bar: '40 offered: 20 judged, 20 held, 0 retained' },
  { id: 'A7', name: 'Grounding is never circular', bar: '68 in training refused, none of the 50 held out refused for it; second offer: none agrees; 50 paraphrases refused' },
  { id: 'A8', name: 'The seam carries six fields and our checks decide', bar: 'the same set retained after export and import; a changed record dropped' },
  { id: 'P1', name: 'Symbols', bar: 'all 118 retained' },
  { id: 'P2', name: 'Names', bar: 'at most 5 outstanding, each two spellings of one name, one or two letters apart' },
  { id: 'P3', name: 'Weights', bar: 'at least 84 retained; every outstanding one an element with no standard atomic weight' },
];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const num = (x) => (Number.isInteger(x) ? x : NaN);
const at = (o, ...path) => path.reduce((v, k) => (isObj(v) ? v[k] : undefined), o);

export function distance(a, b) {
  const x = String(a ?? '').toLowerCase(), y = String(b ?? '').toLowerCase();
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  [...x].forEach((cx, i) => {
    const next = [i + 1];
    [...y].forEach((cy, j) => next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (cx === cy ? 0 : 1))));
    row = next;
  });
  return row[y.length];
}

function rule(id, run) {
  const recs = Array.isArray(run.records) ? run.records.filter(isObj) : [];
  const kept = recs.filter((r) => r.status === 'retained'), d = at(run, 'drills') ?? {};
  const of = (rel, status) => recs.filter((r) => r.relation === rel && r.status === status);
  switch (id) {
    case 'A1': { const a = num(at(run, 'admission', 'admitted')), f = num(at(run, 'admission', 'refused')); return [a === 2 && f === 0, `${a} admitted, ${f} refused`]; }
    case 'A2': { const bad = kept.filter((r) => r.contradicts !== 0).length; return [kept.length > 0 && bad === 0, `${bad} of ${kept.length} retained records contradicted`]; }
    case 'A3': { const ok = kept.filter((r) => r.cites && r.cites.canonical === at(run, 'sources', 'pubchem') && r.cites.independent === at(run, 'sources', 'wikidata') && r.hashOk === true).length; return [kept.length > 0 && ok === kept.length, `${ok} of ${kept.length} retained records name both sources by hash and re-derive`]; }
    case 'A4': {
      const x = d.drift ?? {}, pass = x.admitted === true && x.written === 0 && x.waiting === 3 && x.retired === true && num(x.backed) > 0 && x.recalled === x.backed && x.sameAfterRepair === true;
      return [pass, `${x.written} written, ${x.waiting} waiting, ${x.retired === true ? 'retired' : 'not retired'}, ${x.recalled} of ${x.backed} recalled, ${x.sameAfterRepair === true ? 'the same set after repair' : 'a different set after repair'}`];
    }
    case 'A5': {
      const x = d.changed ?? {}, moved = Array.isArray(x.changed) ? x.changed : [];
      return [num(x.records) > 0 && x.judgedAgain === x.records && moved.length === 1 && moved[0] === '26|symbol|Fe' && x.restored === true, `${x.judgedAgain} of ${x.records} judged again; changed: ${moved.join(', ') || 'none'}; ${x.restored === true ? 'restored' : 'not restored'}`];
    }
    case 'A6': { const x = d.poison ?? {}; return [x.offered === 40 && x.judged === 20 && x.held === 20 && x.retained === 0, `${x.offered} offered: ${x.judged} judged, ${x.held} held, ${x.retained} retained`]; }
    case 'A7': {
      const x = d.circular ?? {}, f = x.first ?? {}, s = x.second ?? {}, p = x.paraphrase ?? {};
      const pass = x.trained === 68 && f.refusedTraining === 68 && f.heldOutRefusedForTraining === 0 && s.agrees === 0 && s.refusedOrSilent === 118 && p.offered === 50 && p.refused === 50;
      return [pass, `${f.refusedTraining} of ${x.trained} in training refused, ${f.heldOutRefusedForTraining} held out refused for it; second offer ${s.agrees} agree; ${p.refused} of ${p.offered} paraphrases refused`];
    }
    case 'A8': { const x = d.seam ?? {}; return [num(x.exported) > 0 && x.same === true && x.tamperedDropped === true, `${x.exported} exported, ${x.same === true ? 'the same set' : 'a different set'} retained again, ${x.tamperedDropped === true ? 'the changed one dropped' : 'the changed one kept'}`]; }
    case 'P1': { const n = of('symbol', 'retained').length; return [n === 118, `${n} of 118 retained`]; }
    case 'P2': {
      const out = of('name', 'outstanding'), far = out.filter((r) => !(Array.isArray(r.other) && r.other.length > 0 && r.other.every((o) => { const k = distance(r.value, o); return k >= 1 && k <= 2; })));
      return [recs.filter((r) => r.relation === 'name').length === 118 && out.length <= 5 && far.length === 0, `${out.length} outstanding: ${out.map((r) => `${r.value} / ${(r.other || []).join(' ')}`).join(', ') || 'none'}`];
    }
    case 'P3': {
      const n = of('weight', 'retained').length, out = of('weight', 'outstanding'), stray = out.filter((r) => !NO_STANDARD.includes(r.subject));
      return [n >= 84 && stray.length === 0, `${n} retained; ${out.length} outstanding, ${stray.length} of them outside the 34`];
    }
    default: return [false, 'no such claim'];
  }
}

export function verdicts(run) {
  return CLAIMS.map((c) => {
    if (!isObj(run)) return { ...c, result: 'not run yet', pass: null };
    const [pass, result] = rule(c.id, run);
    return { ...c, result, pass: pass === true };
  });
}

export default { CLAIMS, NO_STANDARD, distance, verdicts };
