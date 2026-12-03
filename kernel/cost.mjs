// cost.mjs — what a person would spend doing the store's checks by hand: the look-ups counted from the sealed run,
// a published wage, and one assumption, said as one (how many seconds a person takes to look one claim up in one
// source and compare it). Added after the run; not one of the sealed claims. No price of ours is anywhere here.
//   wageOf(text)                 → the median hourly wage in a BLS API reply: { cents, year, series }, or null
//   lookups({ claims, sources, controls, rejudged }) → { fill, update }: look-ups for one fill of the table, and for
//                                  one source changing (every record re-checked against it, then the controls again)
//   cost(counts, wage, seconds)  → { seconds, fill: { lookups, minutes, cents }, update: { ... } }, or null
// Whole numbers throughout (cents, seconds), so no rounding drifts. Pure and total: garbage gives null, never a throw.
export const ASSUMED_SECONDS = 30;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const whole = (x) => Number.isInteger(x) && x >= 0;

export function wageOf(text) {
  try {
    const s = JSON.parse(text).Results.series[0], d = s.data.find((x) => x.latest === 'true') || s.data[0];
    const m = String(d.value).match(/^(\d+)\.(\d\d)$/);
    return m ? { cents: Number(m[1]) * 100 + Number(m[2]), year: String(d.year), series: String(s.seriesID) } : null;
  } catch { return null; }
}

export function lookups(c) {
  if (!isObj(c) || ![c.claims, c.sources, c.controls, c.rejudged].every(whole)) return null;
  const controls = c.controls * c.sources;
  return { fill: c.claims * c.sources + controls, update: c.rejudged + controls };
}

// one(n, wage, seconds) → n look-ups at so many seconds each: minutes (rounded to the nearest), and cents at the wage
const one = (n, wage, seconds) => ({ lookups: n, minutes: Math.round((n * seconds) / 60), cents: Math.round((n * seconds * wage.cents) / 3600) });
export function cost(counts, wage, seconds) {
  const L = lookups(counts);
  if (L === null || !isObj(wage) || !whole(wage.cents) || !Number.isInteger(seconds) || seconds < 1) return null;
  return { seconds, fill: one(L.fill, wage, seconds), update: one(L.update, wage, seconds) };
}

export default { ASSUMED_SECONDS, wageOf, lookups, cost };
