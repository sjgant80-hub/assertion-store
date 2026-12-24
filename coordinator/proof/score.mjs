// score.mjs — the judge of the sealed test. It takes what the two readers gave for every question (the raw readings on file), climbs the ladder over them again, compares it with the ways it could have been done
// instead, and rules on each claim in CLAIMS.md. No model runs in here, so the whole result can be worked out again on any machine from the readings.
//   order(questions)                     the order they are asked in: by the SHA-256 of their words, so it says nothing of which ones have an answer
//   right(line, x, files)                whether a line answers question x: a line of the file its author named, overlapping the author's line and holding the words that matter
//   climbed(pack, rule)                  the ladder over a pack's readings, with the fixed rule or with the entropy rule
//   always(pack)                         the way without a ladder: the deeper reader reads the nearest DEEP lines for every question, and the best line it calls an answer is stated
//   closed(pack)                         the box before anyone opens the readers: the three nearest lines by words alone, worked out here from the pages
//   paid(pack, rows)                     every stated answer kept, then asked again; then again with one character of its line changed on the page
//   measure(packs, second, traffic)      everything counted     ruling(measured)   → [{ id, pass, got, bar }]
// A pack is { name, pages, answerable, unanswerable, readings: { rows: [{ q, look, reads }] } }.
import { createHash } from 'node:crypto';
import R from '../../record/record.mjs';
import L, { RULE } from '../ladder.mjs';
import { openFiles, look } from '../reading.mjs';

export const PACKS = ['records', 'matter', 'tender'], DEEP = 7;
export const GEP = Object.freeze({ ...RULE, use: 'stream' });
export const BARS = Object.freeze({ short: 3, right: 0.93, reads: 0.5, person: 0.9, same: 147, more: 3, fewer: 0.9, closed: 0.75 });
const sq = (s) => String(s ?? '').replace(/\s+/g, ' ').trim(), low = (s) => sq(s).toLowerCase(), sha = (s) => createHash('sha256').update(s).digest('hex');
const fileOf = (where) => where.replace(/, page \d+$/, '');

export const order = (questions) => [...questions].map((q) => `${sha(sq(q))} ${q}`).sort().map((x) => x.slice(65));
export const asked = (pack) => order([...pack.answerable, ...pack.unanswerable].map((x) => x.q));

/** filesOf(pages) → Map file → { text, at: Map page → [from, to] }: each file in one piece, whitespace squashed, and where each of its pages lies in it (a line may run over the end of a page) */
export function filesOf(pages) {
  const files = new Map();
  for (const p of pages) { const name = fileOf(p.where), f = files.get(name) || { text: '', at: new Map() }, t = sq(p.text); f.at.set(p.where, [f.text.length, f.text.length + t.length]); f.text += `${t} `; files.set(name, f); }
  return files;
}
function spots(text, part, from = 0, to = text.length) { const out = []; for (let i = text.indexOf(part, from); part !== '' && i >= 0 && i + part.length <= to; i = text.indexOf(part, i + 1)) out.push([i, i + part.length]); return out; }
export function right(line, x, files) {
  if (!line) return false;
  const name = fileOf(line.where), f = files.get(name), quote = sq(line.quote), [from, to] = (f && f.at.get(line.where)) || [0, 0], mine = f ? spots(f.text, quote, from, to) : [];
  return [x, ...(x.also || [])].some((w) => w.file === name && low(quote).includes(low(w.must)) && spots(f.text, sq(w.line)).some(([a, b]) => mine.some(([c, d]) => c < b && a < d)));
}

const readsBack = (line, pages) => R.prove({ product: 'the test', about: 'x', says: 'x', quote: line.quote, source: pages.get(line.where), where: line.where }).ok;
const open = (pack) => { const text = new Map(pack.pages.map((p) => [p.where, p.text])); return { pages: pack.pages.length, set: pack.readings.set, kept: 0, text: (w) => text.get(w) }; };
const wants = (pack) => new Map([...pack.answerable.map((x) => [x.q, x]), ...pack.unanswerable.map((x) => [x.q, null])]);
const judged = (pack, files, want, q, { by, line, near, reads, path }) => {
  const x = want.get(q), shown = [line, ...near].filter(Boolean), ok = (l) => !!x && right(l, x, files), stated = by !== 'person';
  return { q, by, stated, reads, line, near, path, answerable: !!x, right: stated && ok(line), first: !stated && ok(shown[0]), among: !stated && shown.some(ok), way: x ? x.way : (pack.unanswerable.find((u) => u.q === q) || {}).kind };
};
const given = (pack) => { const m = new Map(pack.readings.rows.map((r) => [r.q, r])); return (q) => { const r = m.get(q); if (!r) throw new Error(`no readings for: ${q}`); return r; }; };

export async function climbed(pack, rule = RULE) {
  const files = filesOf(pack.pages), want = wants(pack), seen = given(pack), at = open(pack), rows = []; let base = null;
  for (const q of asked(pack)) {
    const r = await L.climb({ question: q, files: at, rule, base, hands: { look: async () => seen(q).look, read: async (_, id) => { const x = seen(q).reads[id]; if (!x) throw new Error(`line ${id} was not read`); return x; } } });
    if (/^the readers stopped/.test(r.why)) throw new Error(`${pack.name}: ${q}: ${r.why}`);
    base = r.base; rows.push(judged(pack, files, want, q, r));
  }
  return rows;
}
export function always(pack) {
  const files = filesOf(pack.pages), want = wants(pack), seen = given(pack);
  return asked(pack).map((q) => {
    const s = seen(q), ids = s.look.order.slice(0, DEEP), best = ids.map((id) => s.reads[id]).filter((x) => x.verdict === 'ANSWER' && x.line).sort((a, b) => b.score - a.score)[0];
    return judged(pack, files, want, q, { by: best ? 'deep' : 'person', line: best ? best.line : null, near: s.look.near, reads: ids.length, path: [] });
  });
}

export function closed(pack) {
  const files = filesOf(pack.pages), F = openFiles(pack.pages), out = { asked: 0, first: 0, among: 0 };
  for (const x of pack.answerable) { const ok = look(F, x.q).near.map((l) => right(l, x, files)); out.asked++; if (ok[0]) out.first++; if (ok.includes(true)) out.among++; }
  return out;
}

/** touched(text, quote) → the page with one letter of the quoted words changed */
export function touched(text, quote) {
  const m = new RegExp(sq(quote).split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')).exec(text), i = m.index + m[0].search(/\p{L}|\p{N}/u);
  return `${text.slice(0, i)}${text[i] === 'x' ? 'y' : 'x'}${text.slice(i + 1)}`;
}
export async function paid(pack, rows, setOf) {
  const at = open(pack), said = rows.filter((r) => r.stated), out = { kept: 0, back: 0, same: 0, called: 0, changed: 0, stood: 0 }; let book = R.newBook(pack.name);
  for (const r of said) { const k = L.keep(book, { question: r.q, by: r.by, files: at, line: r.line, product: 'The test' }); if (k.ok) { book = k.book; out.kept++; } }
  const never = { look: async () => { out.called++; throw new Error('a reader was called'); }, read: async () => { out.called++; throw new Error('a reader was called'); } };
  for (const r of said) {
    const again = await L.climb({ question: r.q, book, files: at, hands: never });
    if (again.by === 'record') out.back++;
    if (again.by === 'record' && again.line.quote === sq(r.line.quote) && again.line.where === r.line.where) out.same++;
    const pages = pack.pages.map((p) => (p.where === r.line.where ? { where: p.where, text: touched(p.text, r.line.quote) } : p)), text = new Map(pages.map((p) => [p.where, p.text]));
    const other = await L.climb({ question: r.q, book, files: { pages: pages.length, set: await setOf(pages), kept: 0, text: (w) => text.get(w) }, hands: { look: async () => ({ open: false, near: [] }) } });
    out.changed++; if (other.by === 'record') out.stood++;
  }
  return out;
}

const sum = (list, f) => list.reduce((t, x) => t + f(x), 0), n = (rows, f) => rows.filter(f).length;
export const tally = (rows) => ({
  asked: rows.length, stated: n(rows, (r) => r.stated), right: n(rows, (r) => r.right), wrong: n(rows, (r) => r.stated && !r.right), person: n(rows, (r) => !r.stated), first: n(rows, (r) => r.first), among: n(rows, (r) => r.among),
  reads: sum(rows, (r) => r.reads), small: n(rows, (r) => r.by === 'small'), deep: n(rows, (r) => r.by === 'deep'), unanswerable: n(rows, (r) => !r.answerable), held: n(rows, (r) => !r.answerable && !r.stated),
});
const by = (rows, key) => Object.fromEntries([...new Set(rows.map(key))].sort().map((k) => [k, tally(rows.filter((r) => key(r) === k))]));

export async function measure(packs, second, traffic, setOf) {
  const fixed = [], gep = [], deep = [], kept = { kept: 0, back: 0, same: 0, called: 0, changed: 0, stood: 0 }, shut = { asked: 0, first: 0, among: 0 }; let lost = 0, lines = 0, agree = 0; const apart = [];
  for (const p of packs) {
    const rows = await climbed(p), pages = new Map(p.pages.map((x) => [x.where, x.text])), k = await paid(p, rows, setOf), other = second[p.name] ? await climbed({ ...p, readings: second[p.name] }) : null;
    for (const r of rows) for (const l of [r.line, ...r.near].filter(Boolean)) { lines++; if (!readsBack(l, pages)) lost++; }
    for (const key of Object.keys(kept)) kept[key] += k[key];
    const c = closed(p); for (const key of Object.keys(shut)) shut[key] += c[key];
    if (other) rows.forEach((r, i) => { const o = other[i], one = (y) => JSON.stringify([y.by, y.stated ? [y.line.where, y.line.quote] : null]); if (one(r) === one(o)) agree++; else apart.push({ pack: p.name, q: r.q, here: r.by, there: o.by }); });
    const tag = (list) => list.map((r) => ({ ...r, pack: p.name })); fixed.push(...tag(rows)); gep.push(...tag(await climbed(p, GEP))); deep.push(...tag(always(p)));
  }
  return {
    v: 'coordinator-proof/1', rule: RULE, fixed: tally(fixed), gep: tally(gep), always: tally(deep), byPack: by(fixed, (r) => r.pack), byWay: by(fixed, (r) => r.way), record: kept, closed: shut, quotes: { lines, lost }, second: { asked: fixed.length, same: agree, apart }, traffic,
    wrong: fixed.filter((r) => r.stated && !r.right).map((r) => ({ pack: r.pack, q: r.q, by: r.by, where: r.line.where, quote: r.line.quote, answerable: r.answerable })), moved: fixed.flatMap((r, i) => (r.by === gep[i].by ? [] : [{ pack: r.pack, q: r.q, fixed: r.by, gep: gep[i].by, right: [r.right, gep[i].right] }])),
  };
}

const pct = (a, b) => `${(100 * a / b).toFixed(1)}%`;
export function ruling(m) {
  const f = m.fixed, g = m.gep, a = m.always, k = m.record, better = g.wrong <= f.wrong && g.right >= f.right && (g.right >= f.right + BARS.more || g.reads <= f.reads * BARS.fewer);
  return [
    { id: 'C1', pass: f.right + f.first >= a.right - BARS.short, got: `${f.right} stated and ${f.first} shown first, against ${a.right}`, bar: `no more than ${BARS.short} fewer` },
    { id: 'C2', pass: f.right >= f.stated * BARS.right && f.stated > 0 && f.wrong < a.wrong, got: `${f.right} of ${f.stated} right (${pct(f.right, f.stated)}); ${f.wrong} wrong against ${a.wrong}`, bar: `${100 * BARS.right}% right, and fewer wrong` },
    { id: 'C3', pass: f.reads <= a.reads * BARS.reads, got: `${f.reads} lines read against ${a.reads} (${pct(f.reads, a.reads)})`, bar: `${100 * BARS.reads}% or less` },
    { id: 'C4', pass: m.quotes.lines > 0 && m.quotes.lost === 0, got: `${m.quotes.lines} lines, ${m.quotes.lost} that do not read back`, bar: '0' },
    { id: 'C5', pass: f.held >= f.unanswerable * BARS.person, got: `${f.held} of ${f.unanswerable} (${pct(f.held, f.unanswerable)})`, bar: `${100 * BARS.person}%` },
    { id: 'C6', pass: k.kept === f.stated && k.same === f.stated && k.called === 0, got: `${k.same} of ${f.stated} came back with the same line, ${k.called} calls to a reader`, bar: 'all of them, 0 calls' },
    { id: 'C7', pass: k.changed === f.stated && k.stood === 0, got: `${k.stood} of ${k.changed} still given from the record`, bar: '0' },
    { id: 'C8', pass: m.second.same >= BARS.same, got: `${m.second.same} of ${m.second.asked} the same`, bar: `${BARS.same} or more` },
    { id: 'C9', pass: better, got: `${g.right} right, ${g.wrong} wrong, ${g.reads} lines read, against ${f.right}, ${f.wrong} and ${f.reads}`, bar: `no more wrong, no fewer right, and ${BARS.more} more right or a tenth fewer lines read` },
    { id: 'C10', pass: m.traffic.requests > 0 && m.traffic.elsewhere === 0 && m.traffic.bodies === 0, got: `${m.traffic.requests} requests, ${m.traffic.elsewhere} to another address, ${m.traffic.bodies} with anything in them`, bar: '0 and 0' },
    { id: 'C11', pass: m.closed.asked > 0 && m.closed.among >= m.closed.asked * BARS.closed, got: `${m.closed.among} of ${m.closed.asked} among the three shown (${pct(m.closed.among, m.closed.asked)}), ${m.closed.first} of them first`, bar: `${100 * BARS.closed}%` },
  ];
}
export default { PACKS, DEEP, GEP, BARS, order, asked, filesOf, right, climbed, always, closed, touched, paid, tally, measure, ruling };
