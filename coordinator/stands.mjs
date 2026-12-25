// stands.mjs — which words of a line stand for which words of a question, learnt and not listed. A file says "terminate" and people ask how it can end; a file says "remuneration" and they ask what it pays. other.mjs
// holds the words somebody thought to write down; these came from questions known to be answered by a line, each question read as a loose translation of the line that answers it (IBM's first translation model: Brown,
// Della Pietra, Della Pietra and Mercer, 1993). The links are data (links.mjs), made from invented files and public reading tests, never from anybody's own.
//   linksOf(text)            → Map question word → Map line word → how well the one stands for the other, 0 to 1     text: one line word to a line, then the question words it brings out, each with its share in hundredths
//   familiesOf(texts)        → what learnt() needs of the lines: the word families of each, and how rare each family is among them
//   learnt(F, words, links)  → for each line, how much of what the words ask for it holds, in the same words or in ones that stand for them: the best line 1, a line with none of it 0
// Pure and total: input it cannot read meets nothing.
import { rootOf } from './other.mjs';
import { terms } from './vendor/privilege/vendor/weave/src/recall.mjs';
import { LINKS } from './links.mjs';

export const PULL = 0.25;      // a word that brings out the one asked in six questions of a hundred is worth half of it, not six hundredths: the share is raised to this power
export function linksOf(text) {
  const by = new Map();
  for (const line of String(text ?? '').split('\n')) {
    const [word, ...asked] = line.trim().split(' ');
    for (const a of asked) { const m = /^(\D+)(\d+)$/.exec(a); if (m) { if (!by.has(m[1])) by.set(m[1], new Map()); by.get(m[1]).set(word, Math.min(1, (+m[2] / 100) ** PULL)); } }
  }
  return by;
}
const LEARNT = linksOf(LINKS), family = (text) => new Set(terms(text).map(rootOf));

export function familiesOf(texts) {
  const lines = (Array.isArray(texts) ? texts : []).map(family), held = new Map();
  for (const l of lines) for (const r of l) held.set(r, (held.get(r) || 0) + 1);
  return { lines, rare: (r) => { const n = held.get(r) || 0; return Math.log(1 + (lines.length - n + 0.5) / (n + 0.5)); } };
}

export function learnt({ lines, rare }, words, links = LEARNT) {
  const asked = [...family(words)].map((r) => ({ r, by: links.get(r) || new Map(), w: rare(r) }));
  const all = lines.map((l) => asked.reduce((s, { r, by, w }) => { if (l.has(r)) return s + w; let best = 0; for (const x of l) best = Math.max(best, by.get(x) || 0); return s + w * best; }, 0)), top = Math.max(0, ...all);
  return all.map((s) => (top > 0 ? s / top : 0));
}
export default { PULL, linksOf, familiesOf, learnt };
