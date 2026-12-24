// party.mjs — whose is it? A lawyer asks "what are Mr Okafor's savings" and a clause about Mrs Okafor's savings holds every word. This file finds who a question is asking about (a title and a surname, or
// a role: the Customer, the Supplier, the Claimant, the husband) and who a sentence of the matter is about, so a sentence about someone else is not quoted as the answer.
//   partiesIn(text, { lower })   → [{ key, at }]   the parties a text names, in order: "mr okafor", "customer"
//   askedParty(question)         → key | null      the party the question asks about: a possessive ("the Customer's liability"), or a party that is not the object of a preposition
//   subjectParties(sentence)     → [key]           the parties a sentence is about: those it names other than as the object of a preposition
//   aliasesOf(facts)             → { client, opponent }   what "the client" and "the opponent" are called in this matter's own details
//   sameParty(asked, subject, aliases) → whether a sentence about subject answers a question about asked (true when either is unknown)
// Pure and total: hostile input never throws.
const str = (x) => (typeof x === 'string' ? x : '');
const arr = (x) => (Array.isArray(x) ? x : []);
const NAME = "[A-Z][\\p{L}'’-]+";
export const ROLES = ['customer', 'supplier', 'landlord', 'tenant', 'claimant', 'defendant', 'client', 'opponent', 'husband', 'wife'];
export const PREPOSITIONS = new Set('to for from by with against under of on at in about between into over through towards'.split(' '));
const titled = () => new RegExp(`\\b(Mr|Mrs|Ms|Miss|Dr)\\.?\\s+((?:${NAME}\\s+)*${NAME})`, 'gu');
const roled = (lower) => new RegExp(`\\b(${ROLES.map((r) => (lower ? r : r[0].toUpperCase() + r.slice(1))).join('|')})\\b${lower ? '' : ''}`, lower ? 'giu' : 'gu');
const husbandWife = /\b(husband|wife)\b/gu;
const surname = (s) => { const w = str(s).trim().split(/\s+/); return str(w[w.length - 1]).replace(/['’]s$/u, '').toLowerCase(); };

/** partiesIn(text, { lower }) → the parties named, in order of appearance. lower: roles are matched in any case (a question); otherwise only as defined terms (The Customer) or husband / wife */
export function partiesIn(text, { lower = false } = {}) {
  const t = str(text), out = [];
  for (const m of t.matchAll(titled())) out.push({ key: `${m[1].toLowerCase()} ${surname(m[2])}`, at: m.index, end: m.index + m[0].length });
  for (const m of t.matchAll(roled(lower))) out.push({ key: m[1].toLowerCase(), at: m.index, end: m.index + m[0].length });
  if (!lower) for (const m of t.matchAll(husbandWife)) out.push({ key: m[1], at: m.index, end: m.index + m[0].length });
  return out.sort((a, b) => a.at - b.at).filter((p, i, a) => i === 0 || p.at !== a[i - 1].at);
}

// a party is the object of a preposition ("with Mr Okafor", "to the Supplier") unless it is possessive ("the Supplier’s")
const isObject = (text, p) => {
  if (/^['’]s\b/u.test(text.slice(p.end).replace(/^\s*/, ''))) return false;
  const before = text.slice(0, p.at).toLowerCase().replace(/\b(the|a|an|his|her|their)\s*$/u, '').trim().split(/\s+/).slice(-1)[0];
  return PREPOSITIONS.has(before);
};

/** askedParty(question) → the party asked about, or null: the first one that is possessive ("Mr Okafor's savings") or is not the object of a preposition ("released to the Supplier") */
export function askedParty(question) {
  const q = str(question), found = partiesIn(q, { lower: true }).find((p) => !isObject(q, p));
  return found ? found.key : null;
}

/** subjectParties(sentence) → the parties a sentence is about: those it names other than as the object of a preposition ("with Mr Okafor"), in order, each once */
export function subjectParties(sentence) {
  const t = str(sentence);
  return [...new Set(partiesIn(t, { lower: false }).filter((p) => !isObject(t, p)).map((p) => p.key))];
}

/** aliasesOf(facts) → { client, opponent }: the party keys of the matter's own "Client:" and "Opponent:" lines (a title and a surname), where there are such */
export function aliasesOf(facts) {
  const out = {};
  for (const f of arr(facts)) { const k = str(f && f.key).toLowerCase(), p = k === 'client' || k === 'opponent' ? partiesIn(str(f.value))[0] : null; if (p) out[k] = p.key; }
  return out;
}

const male = (k) => /^mr /.test(k), female = (k) => /^(mrs|ms|miss) /.test(k);
/** sameParty(asked, subject, aliases) → whether a sentence about subject answers a question about asked (one party against one) */
export function sameParty(asked, subject, aliases = {}) {
  if (!asked || !subject) return true;
  const a = (aliases && aliases[asked]) || asked, s = (aliases && aliases[subject]) || subject;
  if (a === s) return true;
  if (a === 'husband') return male(s);
  if (a === 'wife') return female(s);
  if (s === 'husband') return male(a);
  if (s === 'wife') return female(a);
  return false;
}

export default { ROLES, PREPOSITIONS, partiesIn, askedParty, subjectParties, aliasesOf, sameParty };
