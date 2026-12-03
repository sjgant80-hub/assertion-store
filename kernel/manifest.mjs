// manifest.mjs — learn, then prepare, then execute: the store's write in two moves, so that what will be written is
// fixed by hash and shown before anything is written. The shape lines up with the learning manifest of the assertion
// store in Gary W. Floyd's distributed-intelligence work (prepare a hashed manifest with zero writes, then a separate
// step that writes), so a future bridge can read both. The field names follow that shape; every count here is ours.
//   prepare(store, domain, input) → { manifest, store }: the step worked out on a copy; the store handed in comes back
//                                    untouched and the manifest says database_writes: 0
//   execute(store, domain, input, manifest) → { store, manifest, written, why }: prepares again and writes only when the
//                                    new manifest is the one handed in, field for field (sources, tasks, controls and the
//                                    store itself unchanged since), and its stage is LEARNING_PREPARED
//   STAGES                         → LEARNING_PREPARED · LEARNING_HALTED (a control failed: nothing may be written) ·
//                                    LEARNING_EXECUTED · LEARNING_REFUSED
// Field meanings in this store: original_assertions = the new claims the tasks would add; retained_provisional = those
// that would be kept (provisional until executed); outstanding = those that would wait; learning_pages = the subjects
// the tasks touch (each a row of the canonical table); requests = the tasks offered; regression_controls = the controls
// that count. Pure and total: garbage gives a refused manifest, never a throw, and never a write.
import S from './store.mjs';
import { sha256 } from './sha256.mjs';

export const STAGES = { prepared: 'LEARNING_PREPARED', halted: 'LEARNING_HALTED', executed: 'LEARNING_EXECUTED', refused: 'LEARNING_REFUSED' };
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);

export function prepare(store, domain, input) {
  const inp = isObj(input) ? input : {}, tasks = list(inp.proposals);
  const src = list(inp.sources).find((x) => isObj(x) && x.id === domain.canonical), text = src && typeof src.text === 'string' ? src.text : '';
  const out = S.step(store, domain, inp);
  if (out.store === null) return { store, manifest: { stage: STAGES.refused, why: 'not a store', database_writes: 0 } };
  const before = new Set(Object.keys(store.records)), added = Object.keys(out.store.records).filter((k) => !before.has(k)).sort();
  const index = Object.keys(out.store.records).sort().map((k) => [k, out.store.records[k].status, out.store.records[k].sha256]);
  const claims = tasks.map((p) => domain.claimOf(isObj(p) ? p.claim : null)).filter((c) => c !== null);
  const manifest = {
    canonical_source_sha256: sha256(text), database_writes: 0, index_sha256: sha256(S.canon(index)),
    learning_pages: new Set(claims.map((c) => c.subject)).size, original_assertions: added.length,
    outstanding_assertions: added.filter((k) => out.store.records[k].status !== 'retained').length,
    regression_controls: list(inp.controls).filter((k) => isObj(k) && typeof k.known === 'boolean' && domain.claimOf(k.claim) !== null).length,
    requests: tasks.length, retained_provisional_assertions: added.filter((k) => out.store.records[k].status === 'retained').length,
    stage: out.halted ? STAGES.halted : STAGES.prepared, store_sha256: sha256(S.canon(store)), tasks_sha256: sha256(S.canon(tasks)),
  };
  return { store, manifest };
}

export function execute(store, domain, input, manifest) {
  const again = prepare(store, domain, input).manifest, given = isObj(manifest) ? manifest : {};
  const differs = Object.keys(again).filter((k) => S.canon(again[k]) !== S.canon(given[k]));
  const refuse = (why) => ({ store, manifest: { ...again, stage: STAGES.refused, why }, written: 0, why });
  if (again.stage !== STAGES.prepared) return refuse(again.stage === STAGES.halted ? 'a control failed while preparing: nothing may be written' : 'nothing was prepared');
  if (differs.length > 0) return refuse(`changed since it was prepared: ${differs.join(', ')}`);
  const out = S.step(store, domain, input);
  return { store: out.store, manifest: { ...again, database_writes: out.written, stage: STAGES.executed }, written: out.written, why: 'the manifest still matched, so it was written' };
}

export default { STAGES, prepare, execute };
