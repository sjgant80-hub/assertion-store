// vendor-coordinator.mjs — bring in what the coordinator stands on, unchanged, and pin it. Nothing here is written again: the readers' arithmetic and rules are privilege's (gated and sealed there), the
// search is the weave's, the number system the deeper reader is read in is fifth-number's, and the routing law is femto-cube's.
//   node tools/vendor-coordinator.mjs <folder that holds those repositories>     copies the files, writes coordinator/vendor/SOURCE.json
//   node tools/vendor-coordinator.mjs --check                                    CI: every file is still the one that was pinned
// Two files are a run of whole lines out of a longer file, because the rest of that file needs a mind this page does not carry: the lines are copied as they stand, under one import line.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const LF = (s) => s.split('\r\n').join('\n'), sha = (s) => createHash('sha256').update(LF(s)).digest('hex'), OUT = 'coordinator/vendor';
const WHOLE = [
  ...['matter', 'wordpiece', 'meaning', 'ground', 'party', 'verify', 'answer'].map((f) => ['privilege', `src/${f}.mjs`, `privilege/src/${f}.mjs`]),
  ['privilege', 'vendor/weave/src/recall.mjs', 'privilege/vendor/weave/src/recall.mjs'],
  ...['cd', 'rat', 'rng', 'seam', 'value', 'zerodiv'].map((f) => ['privilege', `vendor/fifth-number/src/${f}.mjs`, `privilege/vendor/fifth-number/src/${f}.mjs`]),
];
// [repository, file, where it goes, the line it starts at, the line it stops before, what goes on top]
const PART = [
  ['privilege', 'src/ask.mjs', 'privilege/src/asked.mjs', 'export const MIN_COVERAGE', '/** openMatter(', "import { terms } from '../vendor/weave/src/recall.mjs';"],
  ['femto-cube', 'src/coordinator.mjs', 'femto-cube/law.mjs', '/** entropy(p)', '/** settle(accepted', ''],
];
const cutOut = (text, from, to) => { const l = LF(text).split('\n'), a = l.findIndex((x) => x.startsWith(from)), z = l.findIndex((x, i) => i > a && x.startsWith(to)); if (a < 0 || z < 0) throw new Error(`cannot find ${from} … ${to}`); return { lines: [a + 1, z], text: l.slice(a, z).join('\n').trimEnd() + '\n' }; };
// the law's one function that asks a femto a question is left out: this coordinator measures its own readers
const NOT = /\n\/\*\* surprise\(model, text\)[\s\S]*?\n}\n/;
const walk = (d, at = '') => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f), `${at}${f}/`) : [`${at}${f}`]));

export function check(root = '.') {
  const pins = JSON.parse(readFileSync(`${root}/${OUT}/SOURCE.json`, 'utf8')), wrong = [];
  const have = walk(`${root}/${OUT}`).filter((f) => f !== 'SOURCE.json').sort();
  for (const f of have) if (!pins.files[f]) wrong.push(`${f} is not pinned`); else if (sha(readFileSync(`${root}/${OUT}/${f}`, 'utf8')) !== pins.files[f].sha256) wrong.push(`${f} is not the file that was pinned`);
  for (const f of Object.keys(pins.files)) if (!have.includes(f)) wrong.push(`${f} is missing`);
  return wrong;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/vendor-coordinator.mjs')) {
  if (process.argv[2] === '--check') {
    const w = check(); if (w.length) { console.error(w.join('\n')); process.exit(1); }
    console.log('the coordinator stands on the files that were pinned');
  } else {
    const home = process.argv[2]; if (!home) { console.error('name the folder that holds the repositories'); process.exit(2); }
    const at = (r) => execFileSync('git', ['-C', join(home, r), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), files = {}, commits = {};
    // what git holds at that commit, not what is lying in the folder
    const read = (r, f) => LF(execFileSync('git', ['-C', join(home, r), 'show', `HEAD:${f}`], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    const put = (to, text, from) => { mkdirSync(dirname(`${OUT}/${to}`), { recursive: true }); writeFileSync(`${OUT}/${to}`, text); files[to] = { ...from, sha256: sha(text) }; };
    for (const [r, f, to] of WHOLE) { commits[r] ??= at(r); put(to, read(r, f), { from: `${r}/${f}` }); }
    for (const [r, f, to, a, z, top] of PART) { commits[r] ??= at(r); const c = cutOut(read(r, f), a, z); put(to, `// ${r}/${f}, lines ${c.lines[0]} to ${c.lines[1]}, as they stand there (see SOURCE.json)\n${top ? `${top}\n` : ''}${c.text.replace(NOT, '\n')}`, { from: `${r}/${f}`, lines: c.lines }); }
    writeFileSync(`${OUT}/SOURCE.json`, JSON.stringify({ v: 'coordinator-vendor/1', commits, files }, null, 1) + '\n');
    console.log(Object.keys(files).length, 'files pinned', JSON.stringify(commits));
  }
}
