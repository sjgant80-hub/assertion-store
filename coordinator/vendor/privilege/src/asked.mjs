// privilege/src/ask.mjs, lines 19 to 54, as they stand there (see SOURCE.json)
import { terms } from '../vendor/weave/src/recall.mjs';
export const MIN_COVERAGE = 0.85;   // fixed on the development matter (data/dev), before the seal: a clause answers when it holds this share of the question's words
export const PREFIX = 5;            // a question word is mapped to a word of the matter only when they share at least this many letters from the start
export const META = new Set(('clause clauses provision provisions agreement agreements contract contracts document documents file files section sections paragraph paragraphs ' +
  'stipulate stipulates stipulated specify specifies specified provide provides provided regarding concerning relating relation respect according mention mentioned ' +
  'applicable relevant exactly precisely please confirm explain describe describes state states ' +
  'must shall should required obliged may need needs needed give either neither each both last under doe thi goe').split(/\s+/));   // doe, thi, goe: "does", "this", "goes" after the weave's recall has dropped their plural s (it checks its stop list after that, so they would count as words)

export const IRREGULAR = { held: 'hold', paid: 'pay', made: 'make', gave: 'give', given: 'give', sent: 'send', kept: 'keep', took: 'take', taken: 'take', began: 'begin', begun: 'begin', wrote: 'write', written: 'write' };
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const norm = (s) => str(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** vocabOf(items) → the set of words the matter uses (the words recall searches by) */
export function vocabOf(items) {
  const v = new Set();
  for (const it of arr(items)) for (const w of terms(prop(it, 'text'))) v.add(w);
  return v;
}

const lcp = (a, b) => { for (let i = 0; ; i++) if (a[i] === undefined || a[i] !== b[i]) return i; };

/** normalise(question, vocab) → the question as the search reads it. A filler word goes; a word the matter has stays; an irregular form ("held") goes to its base when the matter has it; any other word is mapped to the matter's
 *  word it shares the longest start with (at least PREFIX letters, and all but at most three of its own); a word that maps to nothing stays, and is then missing. */
export function normalise(question, vocab) {
  const v = vocab instanceof Set ? vocab : new Set(), kept = [], dropped = [], mapped = [];
  for (const w of terms(question)) {
    if (META.has(w)) { dropped.push(w); continue; }
    if (v.has(w)) { kept.push(w); continue; }
    if (Object.hasOwn(IRREGULAR, w) && v.has(IRREGULAR[w])) { mapped.push([w, IRREGULAR[w]]); kept.push(IRREGULAR[w]); continue; }
    const [bl, best] = [...v].map((x) => [lcp(w, x), x]).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]))[0] || [0, null];
    if (bl >= PREFIX && bl >= w.length - 3) { mapped.push([w, best]); kept.push(best); } else kept.push(w);
  }
  return { text: kept.length ? kept.join(' ') : str(question), kept, dropped, mapped };
}
