// seam-drill.mjs — attack the seam with the page's own kernels and write what got through to data/seam/drills.json: a
// real element claim for the crossing, and a real mutation-gate verdict (witness's own run on vercel/ms) for the
// forgeries. The counts do not depend on the clock or on which keys are drawn, so --check rebuilds them exactly.
//   node tools/seam-drill.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drill, drillWitness } from '../vendor/seam/drill.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const INPUT = { claim: { s: 'element 26', p: 'symbol', o: 'Fe' }, provenance: 'PubChem periodic table', check_method: 'read row 26 of the table' };
const VERDICT = 'vendor/seam/fixtures/ms-verdict.json';

export async function drills(root = ROOT) {
  const verdict = JSON.parse(readFileSync(`${root}/${VERDICT}`, 'utf8'));
  const claim = await drill(INPUT), witness = await drillWitness(verdict);
  return `${JSON.stringify({ v: 'seam-drills/1', claim: { input: INPUT, result: claim }, witness: { file: VERDICT, result: witness } }, null, 1)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = await drills();
  if (process.argv.includes('--check')) {
    const was = readFileSync(`${ROOT}/data/seam/drills.json`, 'utf8').split('\r\n').join('\n');
    if (was !== now) { console.error('data/seam/drills.json is NOT what the attacks give now'); process.exit(1); }
    console.log('data/seam/drills.json: rebuilt, identical');
  } else {
    mkdirSync(`${ROOT}/data/seam`, { recursive: true });
    writeFileSync(`${ROOT}/data/seam/drills.json`, now);
    console.log(now);
  }
}
