// seal.mjs — freeze every file that could change the result, before the run that counts.
//   node tools/seal.mjs --write    writes SEAL.json (refuses to overwrite one: a run is sealed once)
//   node tools/seal.mjs --check    CI: fails if any sealed file has changed since the seal
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const SEALED = [
  'CLAIMS.md', 'seed.json', 'controls.json', 'sources/manifest.json', 'sources/pubchem-periodic-table.json', 'sources/wikidata-elements.json',
  'kernel/sha256.mjs', 'kernel/elements.mjs', 'kernel/store.mjs', 'kernel/claims.mjs', 'kernel/run.mjs', 'tools/populate.mjs', 'tools/seal.mjs',
];
const sha = (s) => createHash('sha256').update(s).digest('hex');
// what git stores: line ends made LF before hashing
export const fileHash = (t) => sha(String(t).replace(/\r\n/g, '\n'));
export function now(root = '.') {
  const files = Object.fromEntries(SEALED.map((f) => [f, fileHash(readFileSync(`${root}/${f}`, 'utf8'))]));
  return { v: 'assertion-store/seal/1', files, sha256: sha(Object.keys(files).sort().map((k) => `${k} ${files[k]}`).join('\n')) };
}
export function check(root = '.') {
  if (!existsSync(`${root}/SEAL.json`)) return [];
  const seal = JSON.parse(readFileSync(`${root}/SEAL.json`, 'utf8')), is = now(root), wrong = [];
  for (const f of SEALED) if (seal.files[f] !== is.files[f]) wrong.push(`${f} has changed since the seal`);
  if (seal.sha256 !== is.sha256) wrong.push('the seal\'s hash is not the hash of its files');
  return wrong;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/seal.mjs')) {
  if (process.argv.includes('--write')) {
    if (existsSync('SEAL.json')) { console.error('a seal is already on file: a run is sealed once'); process.exit(1); }
    for (const f of SEALED) if (readFileSync(f, 'utf8').includes('\r')) { console.error(`${f} holds a CR: git would store other bytes`); process.exit(1); }
    const s = now();
    writeFileSync('SEAL.json', JSON.stringify(s, null, 1) + '\n');
    console.log('sealed', s.sha256.slice(0, 12));
  } else {
    const w = check();
    if (w.length) { console.error('THE SEAL DOES NOT HOLD:\n  ' + w.join('\n  ')); process.exit(1); }
    console.log(existsSync('SEAL.json') ? 'the seal holds' : 'not sealed yet');
  }
}
