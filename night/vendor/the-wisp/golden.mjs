// the-wisp/kernel/wisp.mjs, lines 16 to 16 and lines 36 to 50, as they stand there (see SOURCE.json). MIT, as that repository's package.json says (LICENSE beside this file)
const PHI = (1 + Math.sqrt(5)) / 2;

// The order the wisp visits the substrate: golden succession — maximal spread, covers everything,
// each pass lands OFFSET from the last (never orbiting the same rig).
export function goldenOrder(n) {
  if (!Number.isInteger(n) || n <= 0) return [];
  const step = Math.max(1, Math.round(n / PHI));
  const order = []; const seen = new Set(); let idx = 0;
  for (let k = 0; k < n; k++) {
    let guard = 0;
    while (seen.has(idx) && guard < n) { idx = (idx + 1) % n; guard++; }
    seen.add(idx); order.push(idx);
    idx = (idx + step) % n;
  }
  return order;
}
