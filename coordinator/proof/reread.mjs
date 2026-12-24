// reread.mjs — takes the sealed test's readings in a browser, through desk.mjs and readers.js, the same two files the products ship. For each question: the small reader's look, and the deeper reader on the DEEP
// nearest lines, so that every way of using the two can be worked out afterwards from one set of readings (score.mjs).
//   readPack({ pages, questions }, { start, base, onStep })   → { set, cores, rows: [{ q, look, reads, ms }] }     onStep(done, of, doing)
import { desk } from '../desk.mjs';
import { DEEP } from './score.mjs';
const slim = (l) => l && { quote: l.quote, where: l.where, label: l.label, heading: l.heading };     // the line, without the whole passage around it
export async function readPack({ pages, questions }, { start, base, onStep = () => {} }) {
  const D = desk({ start, base }); onStep(0, questions.length, 'opening the readers'); await D.open(({ got, of }) => onStep(0, questions.length, `opening the readers: ${Math.round(got / 1e6)} of ${Math.round(of / 1e6)} MB`));
  const files = await D.files(pages), rows = [];
  for (const q of questions) {
    onStep(rows.length, questions.length, q);
    const t = performance.now(), look = await files.look(q), looked = performance.now(), reads = {};
    for (const id of look.order.slice(0, DEEP)) { const r = await files.read(q, id); reads[id] = { verdict: r.verdict, score: r.score, line: slim(r.line) }; }
    rows.push({ q, look: { open: look.open, agree: look.agree, h: look.h, pick: slim(look.pick), order: look.order, near: look.near.map(slim) }, reads, ms: [Math.round(looked - t), Math.round((performance.now() - looked) / Math.max(1, Object.keys(reads).length))] });
  }
  onStep(rows.length, questions.length, 'done'); return { set: files.set, rows };
}
export default readPack;
