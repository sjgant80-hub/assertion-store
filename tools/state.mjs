// state.mjs — everything the page says, worked out from what is on file, with no model: the sealed run's verdicts and
// counts, the claims that wait and why, two claims followed through the real run, the simulation's findings, the seal.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLAIMS, verdicts } from '../kernel/claims.mjs';
import { ringsOf } from '../kernel/store.mjs';
import { wageOf, cost, ASSUMED_SECONDS } from '../kernel/cost.mjs';
import { check as sealCheck } from './seal.mjs';
import { sentence as first } from '../coordinator/proof/words.mjs';
import { sentence as second } from '../coordinator/proof-2/words.mjs';
import { sentence as third } from '../coordinator/proof-3/words.mjs';

const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

// the question box's sealed tests, the newest round first: each one's result in one sentence, and each claim under the name it was sealed with
const ROUNDS = [['proof-3', third], ['proof-2', second], ['proof', first]];
const boxOf = (root) => ROUNDS.filter(([dir]) => existsSync(join(root, 'coordinator', dir, 'run.json'))).map(([dir, sentence]) => {
  const at = (f) => join(root, 'coordinator', dir, f), r = json(at('run.json')), names = new Map([...readFileSync(at('CLAIMS.md'), 'utf8').matchAll(/^- \*\*(C\d+) · ([^*]+)\.\*\*/gm)].map((m) => [m[1], m[2]]));
  return { dir: `coordinator/${dir}`, says: sentence(r), claims: r.claims.map((c) => ({ id: c.id, name: names.get(c.id), pass: c.pass, result: `${c.got}. Bar: ${c.bar}` })) };
});

export function state(root = '.') {
  const runPath = join(root, 'data', 'run.json'), run = existsSync(runPath) ? json(runPath) : null;
  const seal = existsSync(join(root, 'SEAL.json')) ? json(join(root, 'SEAL.json')) : null, wrong = seal ? sealCheck(root) : [];
  const sim = json(join(root, 'sim', 'result.json')), T = sim.table;
  const recs = run ? run.records : [], find = (n, rel) => recs.find((r) => r.subject === n && r.relation === rel) || null;
  const label = (n) => { const s = find(n, 'symbol'), m = find(n, 'name'); return `${n} ${s ? s.value : ''}${m ? ` (${m.value})` : ''}`; };
  const trace = (n, rel) => { const r = find(n, rel); return r ? { ...r, label: label(n), rings: ringsOf(r.bloom) } : null; };
  const wage = wageOf(readFileSync(join(root, 'costs', 'bls-oews-compliance-officers.json'), 'utf8'));
  const counts = run ? { claims: run.proposals, sources: Object.keys(run.sources).length, controls: json(join(root, 'controls.json')).controls.length, rejudged: run.drills.changed.judgedAgain } : null;
  return {
    v: 'assertion-store/state/1', claims: CLAIMS, verdicts: run ? run.verdicts : verdicts(null),
    seal: seal ? { sha256: seal.sha256, files: Object.keys(seal.files).length, holds: wrong.length === 0, wrong } : null,
    run: run ? { proposals: run.proposals, admission: run.admission, summary: run.summary, sources: run.sources, drills: run.drills, seal: run.seal, sealHolds: run.sealHolds } : null,
    waiting: recs.filter((r) => r.status !== 'retained').map((r) => ({ label: label(r.subject), relation: r.relation, value: r.value, other: r.other, verdict: r.verdict, why: r.why })),
    trace: run ? [trace(26, 'symbol'), trace(13, 'name')] : [],
    manifest: existsSync(join(root, 'data', 'manifest.json')) ? json(join(root, 'data', 'manifest.json')) : null,
    box: boxOf(root),
    cost: counts && wage ? { counts, wage, seconds: ASSUMED_SECONDS, at: cost(counts, wage, ASSUMED_SECONDS) } : null,
    sim: {
      worlds: sim.seeds, healthyFalse: T.healthy.all.falseRetained, noSecond: T.healthy['no second source'].falseRetained, trueWaiting: T.healthy.all.trueOutstanding,
      sentence: [T.circular['split by sentence'].circular, T.circular['split by sentence'].groundings], noSpending: [T.circular['no spending'].reused, T.circular['no spending'].groundings],
      noHash: T['changed source']['no hash watch'].falseRetained, noControls: T.drift['no controls'].falseRetained, noMeter: [T.poison.all.processedX, T.poison['no meter'].processedX],
      seedAsWritten: sim.amendment.seed.falseRetained, amended: sim.amendment.amended.falseRetained, shared: sim.shared,
    },
  };
}
