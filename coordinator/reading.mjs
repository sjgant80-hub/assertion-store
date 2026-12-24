// reading.mjs — what the two readers are given, and what the small one makes of it.
// Pages come in as a product holds them ({ where, text }) and are cut into the lines a person would point at: a clause, a paragraph, a run of fields, one row of a table. Every line keeps the page's own words,
// so whatever is quoted from it reads back on that page. A heading is carried with the lines under it, so a reader knows what "within seven days" is about, and is never glued to the sentence below it.
//   cut(pages)                        → the lines: [{ id, topic, file, where, label, heading, text, row }]     row: what is always quoted whole: a table's row as the page has it (its text names the columns), a line from the record
//         a page that is not open but has proved lines on the record comes as { where, kept: [[about, words]] }: those lines, each under what it was kept about
//   openFiles(pages)                  → { units, index, vocab, aliases }
//   nearestByWords(files, question, n) → ids, the lines that share most words with the question first
//   look(files, question, seen)       → { pick, agree, h, order, near }     the small reader: seen = { q, meaning } when its model is open, else by words alone
//         pick: the line it would answer with, or null; agree: words, meaning and its own rule all point at that line; h: how undecided it is between the nearest lines (0 to 1); order: what to read next
//   pointAt(files, id, reading, question) → the words the deeper reader pointed at, or null when they are about somebody else
// The arithmetic of both readers, the search and the rule the small one answers by are privilege's and the weave's, unchanged (vendor/). Nothing here writes a word.
// Pure and total: input it cannot read gives no lines, never a throw.
import { kindOf, follows, factsOf } from './vendor/privilege/src/matter.mjs';
import { buildIndex, search } from './vendor/privilege/vendor/weave/src/recall.mjs';
import { ground, indexText, stem, analyse } from './vendor/privilege/src/ground.mjs';
import { normalise, vocabOf } from './vendor/privilege/src/asked.mjs';
import { rank } from './vendor/privilege/src/meaning.mjs';
import { answerFrom, pickSentence, quoteAt } from './vendor/privilege/src/answer.mjs';
import { aliasesOf, askedParty } from './vendor/privilege/src/party.mjs';
import { entropy } from './vendor/femto-cube/law.mjs';

export const LINE = 600;      // a longer paragraph is cut at a sentence: the deeper reader takes about a second for every 100 of these characters
export const FORM = 300;      // a run of fields ("Date: …", "Prepared by: …") is one line up to here
export const NEAR = 8;        // how many of the nearest lines the small reader weighs against each other
export const SHARP = 40;      // how sharply it weighs them
export const KEPT = 'on the record';
const LONGEST = 1900;         // a row longer than the record can quote is read as text
const isObj = (x) => x !== null && typeof x === 'object';
const arr = (x) => (Array.isArray(x) ? x : []);
const str = (x) => (typeof x === 'string' ? x : '');
const tidy = (x) => str(x).replace(/\s+/g, ' ').trim();

const NUMBERED = /^(\d{1,3}(?:\.\d{1,3}){0,4})[.)]?\s+(\S.*)$/;
const DATED = /^\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/;   // "12 June 2026" is a date, not clause 12
const FIELD = /^[A-Z][\w /&'’().-]{0,40}:\s+\S/;
const FRESH = /^[A-Z0-9“"'‘(•*-]/;                                                                          // how a new sentence, item or clause begins
const DONE = /[.;:!?”"’)\]]$/;

const JOINS = /\b(?:a|an|and|at|by|for|from|in|is|of|on|or|than|that|the|to|with|within)$/i;                                 // a line that ends on one of these is a sentence broken by the page's width

/** aTitle(line) → whether a line reads as a heading: a few words, a capital or a number first, no full stop, not a field, not a sum of money and not half a sentence */
const aTitle = (t) => t.length <= 70 && t.split(' ').length <= 9 && /^[A-Z0-9“"]/.test(t) && /[A-Za-z]{2}/.test(t) && !/[.,;:!?]$/.test(t) && !/\d[.,]\d\d$/.test(t) && !JOINS.test(t) && !FIELD.test(t);

/** partsOf(text, max) → the text in parts of at most max characters: whole sentences where they fit, else whole words */
export function partsOf(text, max = LINE) {
  const out = []; let cur = '';
  const put = (s) => { if (cur && cur.length + 1 + s.length > max) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s; };
  for (const s of tidy(text).split(/(?<=[.;!?])\s+/)) { if (s.length <= max) put(s); else for (const w of s.split(' ')) put(w); }
  return cur ? [...out, cur] : out;
}

/** rowsOf(text, sep) → [{ raw, cells }]: a table's rows; a line break or a separator inside quotation marks does not end one */
export function rowsOf(text, sep = ',') {
  const out = []; let raw = '', cell = '', cells = [], inside = false;
  const end = () => { cells.push(tidy(cell)); if (cells.some(Boolean)) out.push({ raw: tidy(raw), cells }); raw = ''; cell = ''; cells = []; };
  for (const c of str(text)) {
    if (c === '\n' && !inside) { end(); continue; }
    raw += c;
    if (c === '"') inside = !inside; else if (c === sep && !inside) { cells.push(tidy(cell)); cell = ''; } else cell += c;
  }
  end();
  return out;
}

const mail = (lines) => { const of = (k) => tidy((lines.find((l) => l.startsWith(k)) || '').slice(k.length)).replace(/\s*<[^>]*>/g, ''); return ['Email', of('Date:'), of('From:'), of('Subject:')].filter(Boolean).join(', '); };

export function cut(pages) {
  const units = [], topics = new Map(); let at = null;                    // at: the file in hand — its heading, section and table head carry over to its next page
  for (const p of arr(pages).filter((x) => isObj(x) && tidy(x.where))) {
    const where = tidy(p.where), name = where.replace(/, page \d+$/, ''), text = str(p.text).replace(/\r\n?/g, '\n');
    if (!at || at.name !== name) at = { name, file: tidy(name.split(/[\\/]/).pop().replace(/[-_]+/g, ' ')), noun: kindOf(name).noun, heading: null, section: null, columns: null };
    if (!topics.has(name)) topics.set(name, topics.size);
    let k = 0;
    const add = (t, more = {}) => { if (t.length < 2) return; k++; units.push({ id: units.length, topic: topics.get(name), file: at.file, where, label: `paragraph ${k}`, heading: at.heading, text: t, row: null, ...more }); };
    if (Array.isArray(p.kept)) { for (const [about, words] of p.kept) partsOf(words).forEach((t) => add(t, { label: KEPT, heading: tidy(about) || null, row: tidy(words) })); continue; }
    const table = /\.(csv|tsv)$/i.exec(name);
    if (table) {
      const rows = rowsOf(text, table[1].toLowerCase() === 'tsv' ? '\t' : ','), sizes = rows.map((r) => r.cells.length), usual = Math.max(1, ...sizes.filter((s) => sizes.filter((x) => x === s).length * 2 >= sizes.length));
      let body = 0;
      for (const r of rows) {
        if (!at.columns && usual > 1 && r.cells.length === usual) { at.columns = r.cells; add(r.raw, { label: 'column names' }); continue; }
        if (!at.columns || r.raw.length > LONGEST) { partsOf(r.raw).forEach((t) => add(t)); if (!at.columns) at.heading = r.raw.slice(0, 120); continue; }
        body++; add(r.cells.map((c, i) => (c ? (at.columns[i] ? `${at.columns[i]}: ${c}` : c) : '')).filter(Boolean).join('; '), { label: `row ${body}`, row: r.raw });
      }
      continue;
    }
    const lines = text.split('\n').map(tidy), wide = Math.min(100, Math.max(0, ...lines.map((l) => l.length))), stops = (l) => l.length < 0.6 * wide && !JOINS.test(l);     // a line that stops well short of the page's width ends its paragraph
    let buf = [], form = false, label = null, num = null, run = [];
    const flush = () => {
      if (!buf.length) return;
      const l = buf, tag = label || (at.section ? `section ${at.section}` : null); buf = []; label = null;
      for (const t of partsOf(l.join(' '))) add(t, tag ? { label: tag } : {});
      if (form && l[0].startsWith('From:')) { at.heading = mail(l); at.section = null; }
      form = false;
    };
    // a run of headings: the last one heads what follows. When there are several (a title page, a list of names) each is a line of its own too, so none of the page's words are lost
    const heads = () => { if (!run.length) return; const r = run; run = []; if (r.length > 1) r.forEach((h, i) => add(h.text, { label: 'heading', heading: i ? r[0].text : null })); at.heading = r[r.length - 1].text; at.section = r[r.length - 1].num; num = at.section; };
    lines.forEach((line, i) => {
      if (!line) { flush(); return; }
      const prev = buf.length ? buf[buf.length - 1] : null, next = lines.slice(i + 1, i + 6).find(Boolean), over = prev === null || DONE.test(prev) || stops(prev);
      const m = DATED.test(line) ? null : NUMBERED.exec(line), clause = m && (over || follows(num, m[1])) ? m : null, own = clause ? clause[2] : line;
      if (over && next && FRESH.test(next) && aTitle(own)) { flush(); run.push({ text: own, num: clause ? clause[1] : null }); return; }
      heads();
      if (clause) { flush(); num = clause[1]; label = `${at.noun} ${num}`; buf = [own]; return; }
      if (over && FIELD.test(line)) { if (!form || buf.join(' ').length + 1 + line.length > FORM) flush(); form = true; buf.push(line); return; }
      if (prev !== null && stops(prev) && FRESH.test(line)) flush();
      buf.push(line);
    });
    flush(); heads();
  }
  return units;
}

export function openFiles(pages) {
  const units = cut(pages);
  return { units, index: buildIndex(units.map((u) => ({ text: indexText(u) }))), vocab: vocabOf(units), aliases: aliasesOf(factsOf(units)) };
}

const byWords = (files, kept, n) => search(files.index, kept.map(stem).join(' '), n).map((h) => files.units[h.i].id);
export const nearestByWords = (files, question, n) => byWords(files, normalise(question, files.vocab).kept, n);

const asItIs = (u, quote) => u.row || quote;     // a row is quoted whole, as the page has it: its text here has the column names put in. So is a line from the record, as it was proved
const once = (units) => { const had = new Set(); return (id) => { const u = units[id], key = JSON.stringify([u.where, u.row]); if (!u.row || !had.has(key)) { had.add(key); return true; } return false; }; };     // a long line from the record is read in parts, and is one line
export function look(files, question, seen = null) {
  const { q, meaning } = seen || { q: null, meaning: null }, { units, index, vocab, aliases } = files, ask = str(question), n = normalise(ask, vocab), g = ground(units, index, n.kept, ask, n.mapped);
  const near = seen ? rank(q.kept, [...meaning].flatMap(([id, parts]) => [...parts].map(([k, vecs]) => ({ id, k, vecs })))).slice(0, NEAR) : [];
  const words = byWords(files, n.kept, NEAR), own = answerFrom({ items: units, g, kept: n.kept, mapped: n.mapped, question: ask, q, meaning, aliases }), pick = own.refused ? null : own.source.id;
  const top = near.length ? near[0].score : 0, weights = near.map((x) => Math.exp((x.score - top) * SHARP)), all = weights.reduce((a, b) => a + b, 0), h = entropy(weights.map((w) => w / all));
  const order = [...new Set([pick, near.length ? near[0].id : null, words.length ? words[0] : null, ...near.map((x) => x.id), ...(near.length ? [] : words)])].filter((id) => id !== null).filter(once(units));
  const tokens = analyse(n.kept, ask, n.mapped), said = (id) => { const u = units[id], s = pickSentence(u, { tokens, aliases, vecs: meaning && meaning.get(id), q }); return show(files, id, asItIs(u, s ? s.quote : partsOf(u.text, 200)[0])); };
  return { pick: pick === null ? null : show(files, pick, asItIs(units[pick], own.quote)), agree: pick !== null && near.length > 0 && near[0].id === pick && words[0] === pick, h, order, near: order.slice(0, 3).map(said) };
}

/** show(files, id, quote) → a line as an answer names it: its words, its page, and what it sits under */
export function show(files, id, quote) {
  const u = files.units[id];
  return { id, quote, where: u.where, label: u.label, heading: u.heading, text: u.text };
}

export function pointAt(files, id, reading, question) {
  const u = files.units[id];
  if (!u || !isObj(reading)) return null;
  if (u.row) return show(files, id, u.row);
  const quote = quoteAt(u, reading.from, reading.to, { asked: askedParty(str(question)), aliases: files.aliases });
  return quote === null ? null : show(files, id, quote);
}

export default { LINE, FORM, NEAR, SHARP, KEPT, cut, partsOf, rowsOf, openFiles, nearestByWords, look, show, pointAt };
