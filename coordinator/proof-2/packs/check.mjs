// check.mjs — checks the packs' files and questions, with the audit's corrections made. It prints what is wrong and where, never what the right answer is.
//   node check.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { corrected } from '../labels.mjs';
const here = dirname(fileURLToPath(import.meta.url)), tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim(), wrong = [], say = (m) => wrong.push(m);
const PACKS = ['records', 'matter', 'tender', 'bundle', 'security', 'estate'], WANT = { answerable: 30, unanswerable: 20 }, WAYS = ['their words', 'other words', 'short'], KINDS = ['absent', 'near miss'];
const cf = join(here, 'corrections.json'), CORRECTIONS = existsSync(cf) ? JSON.parse(readFileSync(cf, 'utf8')) : [];
for (const c of CORRECTIONS) if (!PACKS.includes(c.pack) || tidy(c.why).length < 20) say(`a correction without its pack or its reason: ${c.q}`);
let words = 0;
for (const p of PACKS) {
  const dir = join(here, p), qf = join(here, `${p}.questions.json`);
  if (!existsSync(dir)) { say(`${p}/ is missing`); continue; }
  const files = Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')])), names = Object.keys(files);
  if (names.length < 7 || names.length > 10) say(`${p}: ${names.length} files (7 to 10 wanted)`);
  if (!names.some((f) => f.endsWith('.csv'))) say(`${p}: no .csv table`);
  for (const [f, t] of Object.entries(files)) { if (!/\.(txt|csv)$/.test(f)) say(`${p}/${f}: only .txt and .csv`); if (/[*_`]{2}|^#/m.test(t)) say(`${p}/${f}: holds markdown`); words += t.split(/\s+/).length; }
  if (!existsSync(qf)) { say(`${p}.questions.json is missing`); continue; }
  let q; try { q = corrected(JSON.parse(readFileSync(qf, 'utf8')), CORRECTIONS, p); } catch (e) { say(`${p}.questions.json: ${e.message}`); continue; }
  for (const k of ['answerable', 'unanswerable']) if (!Array.isArray(q[k]) || q[k].length !== WANT[k]) say(`${p}: ${k} has ${q[k] ? q[k].length : 0}, not ${WANT[k]}`);
  const seen = new Set();
  for (const x of [...(q.answerable || []), ...(q.unanswerable || [])]) { const t = tidy(x.q).toLowerCase(); if (t.length < 6 || t.length > 200) say(`${p}: question "${x.q}" is too short or too long`); if (seen.has(t)) say(`${p}: asked twice: ${x.q}`); seen.add(t); }
  (q.answerable || []).forEach((x, i) => {
    const at = `${p} answerable ${i + 1}`;
    if (!WAYS.includes(x.way)) say(`${at}: way must be one of ${WAYS.join(', ')}`);
    const spots = [{ file: x.file, line: x.line, must: x.must }, ...(x.also || [])];
    for (const s of spots) {
      if (!files[s.file]) { say(`${at}: no file ${s.file}`); continue; }
      if (!tidy(files[s.file]).includes(tidy(s.line))) say(`${at}: the line is not in ${s.file} word for word: ${s.line}`);
      if (!tidy(s.line).toLowerCase().includes(tidy(s.must).toLowerCase()) || tidy(s.must).length < 2) say(`${at}: must is not inside the line: ${s.must}`);
    }
  });
  (q.unanswerable || []).forEach((x, i) => { if (!KINDS.includes(x.kind)) say(`${p} unanswerable ${i + 1}: kind must be one of ${KINDS.join(', ')}`); if (tidy(x.why).length < 10) say(`${p} unanswerable ${i + 1}: why is missing`); });
  for (const w of WAYS) { const n = (q.answerable || []).filter((x) => x.way === w).length; if (n < 8) say(`${p}: only ${n} questions asked "${w}" (8 or more wanted)`); }
  for (const k of KINDS) { const n = (q.unanswerable || []).filter((x) => x.kind === k).length; if (n < 8) say(`${p}: only ${n} of kind "${k}" (8 or more wanted)`); }
}
console.log(wrong.length ? `${wrong.length} to fix:\n- ${wrong.join('\n- ')}` : `ALL GOOD · ${words} words of files · 180 answerable · 120 unanswerable · ${CORRECTIONS.length} corrections`);
process.exit(wrong.length ? 1 : 0);
