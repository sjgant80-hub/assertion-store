// manifest.mjs — the learning manifest of the sealed run's batch: prepared (zero writes, every record fixed by hash),
// then executed. Added after the run, beside it: the sealed run itself is untouched. CI checks the file is this exactly.
//   node tools/manifest.mjs            writes data/manifest.json
//   node tools/manifest.mjs --check    CI: fails if data/manifest.json is not what this makes now
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import M from '../kernel/manifest.mjs';
import S from '../kernel/store.mjs';
import E from '../kernel/elements.mjs';
import { proposalsOf } from '../kernel/run.mjs';
import { inputs } from './populate.mjs';

export function body(root = '.') {
  const inp = inputs(root), sources = inp.manifest.sources.map((m) => ({ id: m.id, text: inp.texts[m.file], sha256: m.sha256 }));
  const input = { sources, controls: inp.controls, proposals: proposalsOf(sources.find((x) => x.id === 'pubchem').text) };
  const empty = S.create(E.domain.id), prepared = M.prepare(empty, E.domain, input).manifest, executed = M.execute(empty, E.domain, input, prepared).manifest;
  return JSON.stringify({ v: 'assertion-store/manifest/1', what: 'the sealed run\'s batch, prepared with zero writes and then executed', prepared, executed }, null, 1) + '\n';
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/manifest.mjs')) {
  const b = body('.');
  if (process.argv.includes('--check')) {
    if (!existsSync('data/manifest.json') || readFileSync('data/manifest.json', 'utf8').replace(/\r\n/g, '\n') !== b) { console.error('data/manifest.json is not what this makes now'); process.exit(1); }
    console.log('data/manifest.json is this exactly');
  } else { writeFileSync('data/manifest.json', b); console.log(b); }
}
