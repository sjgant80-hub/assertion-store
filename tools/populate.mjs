// populate.mjs — feeds the run that counts (kernel/run.mjs) its files and writes what it measured. The same sources,
// controls and kernels give the same bytes, which is how CI checks that data/ is this run exactly.
//   node tools/populate.mjs           writes data/store.json and data/run.json, prints each claim's verdict
//   node tools/populate.mjs --check   CI: fails if either file is not what the run makes now
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { measure } from '../kernel/run.mjs';
import { check as sealCheck } from './seal.mjs';

export function inputs(root = '.') {
  const read = (p) => readFileSync(`${root}/${p}`, 'utf8').replace(/\r\n/g, '\n');
  const manifest = JSON.parse(read('sources/manifest.json'));
  const seal = existsSync(`${root}/SEAL.json`) ? JSON.parse(read('SEAL.json')).sha256 : null;
  return { manifest, texts: Object.fromEntries(manifest.sources.map((m) => [m.file, read(m.file)])), controls: JSON.parse(read('controls.json')).controls, seal, sealHolds: seal ? sealCheck(root).length === 0 : null };
}
export function files(root = '.') {
  const { store, run } = measure(inputs(root));
  return { 'data/store.json': JSON.stringify(store, null, 1) + '\n', 'data/run.json': JSON.stringify(run, null, 1) + '\n', run };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/populate.mjs')) {
  const { run, ...out } = files('.');
  if (process.argv.includes('--check')) {
    const wrong = Object.entries(out).filter(([f, body]) => !existsSync(f) || readFileSync(f, 'utf8').replace(/\r\n/g, '\n') !== body).map(([f]) => f);
    if (wrong.length) { console.error('not what the run makes now: ' + wrong.join(', ')); process.exit(1); }
    console.log('data/ is this run exactly');
  } else {
    mkdirSync('data', { recursive: true });
    for (const [f, body] of Object.entries(out)) writeFileSync(f, body);
    console.log(run.verdicts.map((v) => `${v.id} ${v.pass ? 'PASS' : 'FAIL'}  ${v.result}`).join('\n'));
  }
}
