// vendor-night.mjs — bring in what the night check stands on, unchanged, and pin it: the wisp's golden order (the walk) and the dream gate (whether a night is adopted, the wake review, a person's ruling).
//   node tools/vendor-night.mjs dream-gate=<folder> the-wisp=<folder>     copies them from what git holds at HEAD there, and writes night/vendor/SOURCE.json
//   node tools/vendor-night.mjs --check                                   CI: every file is still the one that was pinned
// The wisp's own file also draws a picture and sorts repositories, and needs a second kernel for it: only the lines of the golden order are taken, as they stand there.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const LF = (s) => s.split('\r\n').join('\n'), sha = (s) => createHash('sha256').update(LF(s)).digest('hex'), OUT = 'night/vendor';
const WHOLE = [['dream-gate', 'kernel.mjs', 'dream-gate/kernel.mjs'], ['dream-gate', 'LICENSE', 'dream-gate/LICENSE'], ['dream-gate', 'NOTICE', 'dream-gate/NOTICE']];
// runs of whole lines: from the line that starts with the first text, up to the line before the one that starts with the second
const PARTS = [['the-wisp', 'kernel/wisp.mjs', 'the-wisp/golden.mjs', [['const PHI = ', 'const GOLDEN_ANGLE'], ['// The order the wisp visits', '// The wisp walks the estate']]]];
const walk = (d, at = '') => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f), `${at}${f}/`) : [`${at}${f}`]));

function cut(text, [from, to]) {
  const l = LF(text).split('\n'), a = l.findIndex((x) => x.startsWith(from)), z = l.findIndex((x, i) => i > a && x.startsWith(to));
  if (a < 0 || z < 0) throw new Error(`cannot find ${from} … ${to}`);
  return { lines: [a + 1, z], text: l.slice(a, z).join('\n').trimEnd() };
}

export function check(root = '.') {
  const pins = JSON.parse(readFileSync(`${root}/${OUT}/SOURCE.json`, 'utf8')), wrong = [], have = walk(`${root}/${OUT}`).filter((f) => f !== 'SOURCE.json').sort();
  for (const f of have) if (!pins.files[f]) wrong.push(`${f} is not pinned`); else if (sha(readFileSync(`${root}/${OUT}/${f}`, 'utf8')) !== pins.files[f].sha256) wrong.push(`${f} is not the file that was pinned`);
  for (const f of Object.keys(pins.files)) if (!have.includes(f)) wrong.push(`${f} is missing`);
  return wrong;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/vendor-night.mjs')) {
  if (process.argv[2] === '--check') {
    const w = check(); if (w.length) { console.error(w.join('\n')); process.exit(1); }
    console.log('the night check stands on the files that were pinned');
  } else {
    const at = Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))), files = {}, commits = {};
    for (const r of ['dream-gate', 'the-wisp']) { if (!at[r]) { console.error(`say where ${r} is: ${r}=<folder>`); process.exit(2); } commits[r] = execFileSync('git', ['-C', at[r], 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
    const read = (r, f) => LF(execFileSync('git', ['-C', at[r], 'show', `HEAD:${f}`], { encoding: 'utf8' }));
    const put = (to, text, from) => { mkdirSync(dirname(`${OUT}/${to}`), { recursive: true }); writeFileSync(`${OUT}/${to}`, text); files[to] = { ...from, sha256: sha(text) }; };
    for (const [r, f, to] of WHOLE) put(to, read(r, f), { from: `${r}/${f}` });
    for (const [r, f, to, runs] of PARTS) {
      const src = read(r, f), cuts = runs.map((run) => cut(src, run));
      put(to, `// ${r}/${f}, ${cuts.map((c) => `lines ${c.lines[0]} to ${c.lines[1]}`).join(' and ')}, as they stand there (see SOURCE.json). MIT, as that repository's package.json says (LICENSE beside this file)\n${cuts.map((c) => c.text).join('\n\n')}\n`, { from: `${r}/${f}`, lines: cuts.map((c) => c.lines) });
      const licence = JSON.parse(read(r, 'package.json')).license; if (licence !== 'MIT') throw new Error(`${r} is not under MIT any more: ${licence}`);
      put(`${r}/LICENSE`, read('dream-gate', 'LICENSE'), { from: `${r}/package.json says "license": "MIT"; the text of the licence, with the same owner, is dream-gate/LICENSE` });
    }
    writeFileSync(`${OUT}/SOURCE.json`, JSON.stringify({ v: 'night-vendor/1', commits, files }, null, 1) + '\n');
    console.log(Object.keys(files).length, 'files pinned', JSON.stringify(commits));
  }
}
