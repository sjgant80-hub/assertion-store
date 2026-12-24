// matter.mjs — a lawyer's matter, read: files in, clauses out. Each file is cut into the units a lawyer cites (clause 4.2, paragraph 7, the email of
// 14 March 2026, paragraph 2), each unit keeps its file name and its label, and the whole becomes the items and topics the weave's mind reads
// (one topic per file). Nothing is generated here: a unit's text is the file's own words with white space collapsed, so a quote of it is verbatim.
//   buildMatter(files)  → { files, topics, items, facts }     files: [{ name, text }]
//   describe(item)      → "file, clause 4.2 (Payment)"        how an answer names its source
//   factsOf(items)      → [{ key, value, file, label, id }]   "Client: …" lines and defined terms ("Quillon Joinery Ltd (the “Supplier”)")
// Pure and total: hostile input (non-strings, getters, non-arrays) never throws.

export const CHUNK = 1000;     // a longer paragraph is cut at a sentence before this (the weave reads an item to 1,200 characters)
export const MIN_UNIT = 6;     // a unit shorter than this is a stray mark, not a unit

const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

/** kindOf(name) → { precedent, kind, noun }: what a file is, from its name. precedent: the firm's own template or clause bank; noun: what a numbered unit of it is called. */
export function kindOf(name) {
  const n = str(name).toLowerCase();
  const precedent = /precedent|template|clause bank/.test(n);
  const kind = /detail|key facts|matter info/.test(n) ? 'details' : /e-?mail|correspondence|chain/.test(n) ? 'email'
    : /statement|affidavit|witness/.test(n) ? 'statement' : /attendance|note|memo/.test(n) ? 'note' : /order|particulars|defence/.test(n) ? 'order' : 'document';
  const noun = /agreement|contract|lease|deed|terms|conditions|clause|articles/.test(n) ? 'clause' : 'paragraph';
  return { precedent, kind, noun };
}

const NUM = /^(\d+(?:\.\d+){0,4})[.)]?\s+(\S.*)$/;
const CNUM = /^([A-Z]\d{1,3})[.)]\s+(\S.*)$/;
const BLOCK = /^(attendance|telephone attendance|telephone call|meeting|file note|note)\b.{0,60}?(\d{1,2} [A-Z][a-z]{2,8} \d{4})\s*:?\s*$/i;
const HEAD = /^(?:#{1,3}\s+(.+)|([A-Z][A-Z0-9 ,:&'’()/-]{3,70}))$/;
const MAIL = /^(?:From|To|Cc|Date|Subject|Sent):\s/;
const DATELINE = /^\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/;   // "12 June 2026" is a date, not clause 12
const DATE = /\d{1,2} [A-Z][a-z]{2,8} \d{4}/;

/** follows(prev, next) → whether clause number next can come right after clause number prev: the same level one on (2.2 → 2.3), a new head one on (2.3 → 3), or one level deeper at its first (2.3 → 2.3.1; 2 → 2.1).
 *  A line of a wrapped PDF that merely begins with a number ("14 days", "2026.") is not a clause: it does not follow. */
export function follows(prev, next) {
  if (!str(prev) || !str(next)) return false;
  const a = str(prev).split('.').map(Number), b = str(next).split('.').map(Number);
  if (b.length === a.length + 1) return b.slice(0, -1).every((x, i) => x === a[i]) && b[b.length - 1] === 1;
  if (b.length > a.length) return false;
  return b.slice(0, -1).every((x, i) => x === a[i]) && b[b.length - 1] === a[b.length - 1] + 1;
}

/** rawJoin(lines) → the lines as the file broke them: a line that is short (under 50 characters) is a line of its own, a longer one runs on into the next */
export function rawJoin(lines) {
  let out = '';
  lines.forEach((l, i) => { out += i === 0 ? l : (lines[i - 1].length < 50 ? '\n' : ' ') + l; });
  return out.trim();
}

/** pieces(text, max) → the text cut at sentence ends into parts of at most max characters (one part when it is short enough) */
export function pieces(text, max = CHUNK) {
  const t = str(text).replace(/\s+/g, ' ').trim();
  const out = []; let cur = '';
  for (const s of t.split(/(?<=[.;])\s+/)) {
    if (cur && cur.length + 1 + s.length > max) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  out.push(cur);
  return out.flatMap((p) => p.match(new RegExp(`.{1,${max}}`, 'g')) || [p]);
}

/** units(text, kind, noun) → [{ label, text, heading, num, raw, page }] the cited units of one file's text, in order. A paragraph of a dated block (an email, an attendance) is headed by the block: who wrote it, when, about what. */
export function units(text, kind, noun = 'paragraph') {
  // a PDF's text carries a form feed at the head of each page: the page of a unit is the page its first line is on
  const rawLines = str(text).replace(/\r\n?/g, '\n').split('\n');
  let pg = 0; const pageAt = rawLines.map((l) => { pg += l.split('\f').length - 1; return pg || null; });
  const lines = rawLines.map((l) => l.trim());
  const out = []; let buf = [], lab = null, num = null, block = null, bhead = null, heading = null, k = 0, mails = 0, hdr = false, page = null, at = null;
  const put = (l) => { if (!buf.length) page = at; buf.push(l); };
  const flush = () => {
    const t = buf.join(' ').replace(/\s+/g, ' ').trim(), raw = rawJoin(buf), pageOf = page; buf = []; page = null;
    const label = lab, no = num; lab = null; num = null;
    if (t.length < MIN_UNIT) return;
    if (!hdr) k += 1;
    out.push({ label: label || `${block ? `${block}, ` : ''}${hdr ? 'headers' : `paragraph ${k}`}`, text: t, heading: hdr ? null : bhead || heading, num: no, raw: raw === t ? null : raw, ...(pageOf ? { page: pageOf } : {}) });
  };
  for (const i of lines.keys()) {
    const line = lines[i]; at = pageAt[i];
    if (!line) { flush(); hdr = false; continue; }
    if (kind === 'details') { flush(); lab = 'matter details'; page = at; buf = [line]; flush(); continue; }
    if (/^From:\s/.test(line) && !hdr) {
      flush(); mails += 1; k = 0; hdr = true;
      const d = lines.slice(i, i + 8).find((l) => /^Date:\s/.test(l));
      block = `email ${d && DATE.test(d) ? `of ${d.match(DATE)[0]}` : mails}`;
      const subj = lines.slice(i, i + 8).find((l) => /^Subject:\s/.test(l));
      bhead = `${block}. ${line.slice(5).trim()}${subj ? `. ${subj.slice(8).trim()}` : ''}`;
    }
    if (hdr && MAIL.test(line)) { put(line); continue; }
    if (hdr) { flush(); hdr = false; }
    const b = line.match(BLOCK);
    if (b) { flush(); block = `${b[1].toLowerCase()} of ${b[2]}`; bhead = block; k = 0; continue; }
    const n = DATELINE.test(line) ? null : line.match(NUM), c = n ? null : line.match(CNUM);
    // a line of a wrapped PDF that begins with a number ("14 days", "2026. The invoice") runs on from the line before unless it is the clause that comes next (or, in a paragraph that is not a clause, a list's first few numbers)
    if (n && buf.length && !/[.;:!?”")]$/.test(buf[buf.length - 1]) && (num !== null ? !follows(num, n[1]) : parseInt(n[1], 10) > 3)) { put(line); continue; }
    if (n || c) {
      flush();
      const next = lines.slice(i + 1).find((l) => l) || '', no = n ? n[1] : c[1], body = n ? n[2] : c[2];
      if (n && body.length <= 60 && !/[.;:,)]$/.test(body) && next.startsWith(`${no}.`)) { heading = body; continue; }
      lab = `${noun} ${no}`; num = no; buf = []; put(body); continue;
    }
    if (buf.length === 0 && !lab) {
      const h = line.match(HEAD);
      if (h) { heading = (h[1] || h[2]).trim(); continue; }
    }
    put(line);
  }
  flush();
  return out;
}

/** buildMatter(files) → { files: [{ name, kind, precedent, units, chars }], topics, items: [{ id, topic, text, file, label, heading, precedent, part }], facts }
 *  topics are the file names (a single file is split in two so the router has two things to tell apart). */
export function buildMatter(files) {
  const list = arr(files).filter((f) => typeof prop(f, 'name') === 'string' && typeof prop(f, 'text') === 'string' && prop(f, 'text').trim());
  const meta = [], items = [], topics = [];
  for (const f of list) {
    const name = f.name, { precedent, kind, noun } = kindOf(name), us = units(f.text, kind, noun), topic = topics.length;
    topics.push(name);
    let n = 0;
    for (const u of us) {
      const ps = pieces(u.text);
      ps.forEach((t, part) => { items.push({ id: items.length, topic, text: t, file: name, label: u.label, heading: u.heading || null, num: part === 0 ? u.num : null, raw: ps.length === 1 && precedent ? u.raw : null, precedent, part, ...(u.page ? { page: u.page } : {}) }); n += 1; });
    }
    meta.push({ name, kind, precedent, units: us.length, items: n, chars: f.text.length });
  }
  if (topics.length === 1 && items.length > 1) {
    const half = Math.ceil(items.length / 2);
    topics.push(`${topics[0]} (second half)`); topics[0] = `${topics[0]} (first half)`;
    items.forEach((it, i) => { if (i >= half) it.topic = 1; });
  }
  return { files: meta, topics, items, facts: factsOf(items) };
}

/** describe(item) → how an answer names its source: the file, the page when the file has pages (a PDF), the label, and the heading when there is one */
export function describe(item) {
  const file = str(prop(item, 'file')), label = str(prop(item, 'label')), heading = prop(item, 'heading'), page = prop(item, 'page');
  return `${file}${page ? `, page ${page}` : ''}, ${label}${heading ? ` (${str(heading)})` : ''}`;
}

const KV = /^([A-Z][A-Za-z0-9 /&'’()-]{1,40}?):\s+(\S.*)$/;
const DEFINED = /((?:[A-Z][\w&'’.-]*)(?:\s+(?:of|&|[A-Z][\w&'’.-]*)){0,6})\s+\((?:the|each|together the)?\s*[“"]([A-Z][A-Za-z -]{1,30})[”"]\)/g;

/** factsOf(items) → the facts the matter states about itself: "Client: Mrs Ayesha Rahman" lines of a details file, and defined terms of any other file */
export function factsOf(items) {
  const out = [];
  for (const it of arr(items)) {
    const text = str(prop(it, 'text'));
    if (prop(it, 'precedent')) continue;
    const at = { file: str(prop(it, 'file')), label: str(prop(it, 'label')), id: prop(it, 'id') };
    if (prop(it, 'label') === 'matter details') { const m = text.match(KV); if (m) out.push({ key: m[1].trim(), value: m[2].trim(), ...at, line: text }); continue; }
    for (const m of text.matchAll(DEFINED)) out.push({ key: m[2].trim(), value: m[1].trim(), ...at, line: m[0] });
  }
  return out;
}

export default { CHUNK, MIN_UNIT, kindOf, rawJoin, pieces, units, buildMatter, describe, factsOf };
