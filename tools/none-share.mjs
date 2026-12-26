// none-share.mjs — does giving "none of them" a share of its own fix C9's named cause?
// This re-climbs round three's SEALED readings with three rules and prints what each is worth. It is a FROZEN
// comparable test and a SECONDARY check, never the headline: the readings were taken under the old rules, so this
// says whether the named fix helps on the evidence already on file. Shipping it needs a fresh sealed round of its own.
//   node tools/none-share.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { PACKS, climbed, tally, worth } from '../coordinator/proof-3/score.mjs';
import { corrected } from '../coordinator/proof-3/labels.mjs';
import { RULE } from '../coordinator/ladder.mjs';

const ROOT = normalize(join(import.meta.dirname, '..')), at = (...f) => join(ROOT, 'coordinator', 'proof-3', ...f);
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const names = PACKS.filter((n) => existsSync(at('packs', `${n}.questions.json`)) && existsSync(at('readings', `${n}.json`)));
const audit = existsSync(at('packs', 'corrections.json')) ? json(at('packs', 'corrections.json')) : [];
const packs = names.map((name) => ({ name, pages: json(at('packs', `${name}.pages.json`)), ...corrected(json(at('packs', `${name}.questions.json`)), audit, name), readings: json(at('readings', `${name}.json`)) }));

const out = {};
for (const use of ['fixed', 'entropy', 'entropy-none']) {
  const rows = [];
  for (const p of packs) rows.push(...(await climbed(p, use)).map((r) => ({ ...r, pack: p.name })));
  out[use] = { ...tally(rows), worth: worth(tally(rows)), rows };
}

const line = (k) => { const t = out[k]; return `${k.padEnd(14)} stated ${String(t.stated).padStart(3)}  right ${String(t.right).padStart(3)}  wrong ${String(t.wrong).padStart(2)}  to a person ${String(t.person).padStart(3)}  held of the ${t.unanswerable} with no answer ${String(t.held).padStart(3)}  reads ${String(t.reads).padStart(4)}  WORTH ${String(t.worth).padStart(4)}`; };
console.log(`round three's sealed readings, ${out.fixed.asked} questions, re-climbed with each rule\n`);
for (const k of ['fixed', 'entropy', 'entropy-none']) console.log(line(k));

const lead = 5;      // BARS.lead: the entropy rule has to beat the fixed one by this much to take charge
const d = out['entropy-none'].worth - out.fixed.worth;
console.log(`\nthe named fix against the rule in charge: ${d >= 0 ? '+' : ''}${d} (it must be +${lead} or better to ship)`);
console.log(d >= lead ? 'GEP WITH THE FIX WOULD TAKE CHARGE — on a FRESH sealed round, not this frozen one' : 'THE FIXED RULE STAYS IN CHARGE');

// where the entropy rules go wrong: the questions the files do not answer
const bad = (k) => out[k].rows.filter((r) => r.stated && !r.right);
for (const k of ['fixed', 'entropy', 'entropy-none']) {
  const b = bad(k);
  console.log(`\n${k}: ${b.length} wrong — ${b.filter((r) => !r.answerable).length} of them questions the files do not answer`);
}
