// labels.mjs — the labels the result is worked out with: the authors' own, from the locked question files, with the corrections the audit made before anything was read (packs/corrections.json, each with its reason in AUDIT.md).
// The locked files are never edited. A correction touches a question's further lines only: it strikes one that does not say what was asked, or adds one that says it as well.
//   corrected(questions, corrections, pack)   → { answerable, unanswerable } with this pack's corrections made     throws when a correction does not fit the labels it names
const is = (a, b) => a.file === b.file && a.line === b.line;
export function corrected(questions, corrections, pack) {
  let answerable = questions.answerable;
  for (const c of corrections.filter((x) => x.pack === pack)) {
    const x = answerable.find((a) => a.q === c.q), also = (x && x.also) || [], bad = (why) => { throw new Error(`a correction does not fit: ${pack}: ${c.q}: ${why}`); };
    if (!x) bad('there is no such question');
    if (!!c.strike === !!c.add) bad('it strikes one line or adds one');
    if (c.strike && !also.some((l) => is(l, c.strike))) bad('there is no such line to strike');
    if (c.add && [x, ...also].some((l) => is(l, c.add))) bad('the line is there already');
    const now = c.strike ? also.filter((l) => !is(l, c.strike)) : [...also, c.add];
    answerable = answerable.map((a) => (a === x ? { ...x, also: now } : a));
  }
  return { answerable, unanswerable: questions.unanswerable };
}
export default { corrected };
