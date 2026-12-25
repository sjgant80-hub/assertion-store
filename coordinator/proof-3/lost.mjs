// lost.mjs — for every question with an answer, the step that lost the right line, worked out from the readings on file. What round three has to mend.
//   node coordinator/proof-3/lost.mjs [entropy|fixed] [--each]      the table, by the way a question was put; --each names every question that was not answered right
import { readFileSync } from 'node:fs';
import { climbed, right, filesOf, PACKS } from './score.mjs';
import { corrected } from './labels.mjs';
import { RULE } from '../ladder.mjs';

const j = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), use = ['entropy', 'fixed'].find((u) => process.argv.includes(u)) || j('./run.json').inCharge, audit = j('./packs/corrections.json'), WAYS = ['their words', 'other words', 'short'], table = new Map(['answered right', 'answered wrong', 'left out before it was read', 'never among the lines found', 'found, but past the fourth', 'read, and the deeper reader said no', 'the deeper reader said yes, but not clearly enough'].map((k) => [k, {}]));
for (const name of PACKS) {
  const pages = j(`./packs/${name}.pages.json`), p = { name, pages, ...corrected(j(`./packs/${name}.questions.json`), audit, name), readings: j(`./readings/${name}.json`) }, files = filesOf(pages), rows = new Map((await climbed(p, use)).map((r) => [r.q, r])), seen = new Map(p.readings.rows.map((r) => [r.q, r]));
  for (const x of p.answerable) {
    const r = rows.get(x.q), s = seen.get(x.q), ok = (l) => right(l, x, files), place = s.look.read.findIndex((y) => ok(y.line)), y = place < 0 ? null : s.reads[s.look.read[place].id];
    const why = r.right ? 'answered right' : r.stated ? 'answered wrong' : place < 0 ? (Object.values(s.reads).some((z) => ok(z.line)) ? 'left out before it was read' : 'never among the lines found') : place >= RULE.depth ? 'found, but past the fourth' : y.verdict !== 'ANSWER' || !ok(y.line) ? 'read, and the deeper reader said no' : 'the deeper reader said yes, but not clearly enough';
    const c = table.get(why); c[x.way] = (c[x.way] || 0) + 1; if (process.argv.includes('--each') && !r.right) console.log(`${why} · ${r.first ? 'shown first' : r.among ? 'shown' : 'not shown'} · ${name} · ${x.way} · ${x.q}`);
  }
}
console.log(`the ${use} rule`.padEnd(54), ...WAYS.map((w) => w.padStart(12)), 'all'.padStart(6)); for (const [k, c] of table) console.log(k.padEnd(54), ...WAYS.map((w) => String(c[w] || 0).padStart(12)), String(WAYS.reduce((a, w) => a + (c[w] || 0), 0)).padStart(6));
