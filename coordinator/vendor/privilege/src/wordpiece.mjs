// wordpiece.mjs — the tokenizer of the meaning model (a public BERT-uncased WordPiece vocabulary of 30,522 pieces), in the page and in node alike, so a text becomes the same
// numbers on both. Lower-cases, takes accents off, splits at white space and at every punctuation mark, then cuts each word into the longest pieces the vocabulary holds.
//   makeTokenizer(pieces) → { encode(text, max) → [id], ids }       pieces: the vocabulary, one string per id (vocab.txt split into lines)
// Pure and total: hostile input never throws.
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
export const UNK = '[UNK]', MAX_WORD = 100;
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const PUNCT = /[!-/:-@[-`{-~\p{P}]/u;

/** basic(text) → the words of a text: cleaned, accents and case off, split at white space and punctuation (a Chinese character is a word of its own) */
export function basic(text) {
  const t = str(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\u0000\ufffd\p{Cc}\p{Cf}]/gu, (c) => (/[\t\n\r]/.test(c) ? ' ' : ''));
  const out = []; let cur = '';
  const flush = () => { if (cur) out.push(cur); cur = ''; };
  for (const ch of t) {
    if (/\s/u.test(ch)) flush();
    else if (CJK.test(ch) || PUNCT.test(ch)) { flush(); out.push(ch); }
    else cur += ch;
  }
  flush();
  return out;
}

/** makeTokenizer(pieces) → { ids: Map, encode(text, max) } */
export function makeTokenizer(pieces) {
  const ids = new Map(); (Array.isArray(pieces) ? pieces : []).forEach((p, i) => { if (!ids.has(p)) ids.set(p, i); });
  const unk = ids.get(UNK);
  const word = (w) => {
    if ([...w].length > MAX_WORD) return [unk];
    const out = []; const cs = [...w]; let start = 0;
    while (start < cs.length) {
      let end = cs.length, hit = null;
      while (start < end) { const piece = (start > 0 ? '##' : '') + cs.slice(start, end).join(''); if (ids.has(piece)) { hit = ids.get(piece); break; } end--; }
      if (hit === null) return [unk];
      out.push(hit); start = end;
    }
    return out;
  };
  return { ids, encode(text, max = Infinity) { const out = []; for (const w of basic(text)) { for (const i of word(w)) out.push(i); } return out.slice(0, max); } };
}

export default { UNK, MAX_WORD, basic, makeTokenizer };
