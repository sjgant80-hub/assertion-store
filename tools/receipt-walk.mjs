// receipt-walk.mjs — the WIRE, proved. A gated kernel proves nothing about the page it is wired into, so this
// opens each LIVE page in a real Google Chrome (headless, its own throwaway profile), finds the receipt control,
// CLICKS IT, and reads what came back. Exit 0 only when every page named ran its own check and showed its records.
//   node tools/receipt-walk.mjs <url> [url …]
import { chrome, sleep } from './walk/chrome.mjs';

const URLS = process.argv.slice(2);
if (!URLS.length) { console.error('give me one or more live page urls'); process.exit(2); }

const c = await chrome({ width: 1300, height: 1100 });
const TALLY = { pages: 0, claims: 0, kept: 0, waits: 0, no: 0, away: 0 };
let red = 0;
const say = (ok, what, more = '') => { if (!ok) red += 1; console.log(`  ${ok ? 'OK  ' : 'RED '} ${what}${more ? '  — ' + more : ''}`); };

for (const url of URLS) {
  console.log('\n' + url);
  try {
    c.problems.length = 0;
    await c.goto(url);
    await sleep(900);
    const there = await c.run("!!document.getElementById('seam-go')");
    say(there, 'the page carries the receipt control');
    if (!there) continue;

    await c.click('seam-go');                                  // the real click, on the real page
    // wait for the RESULT, not for the page's own intro copy, which already contains the words "read back"
    await c.until("/claims read back from the receipt they cite|could not run/.test(document.getElementById('seam-receipt').innerText)", 120);
    await sleep(400);

    const r = await c.run(`(() => {
      const b = document.getElementById('seam-receipt'), t = b.innerText;
      const h = (t.match(/seam\\/1 · [0-9a-f]{64}/g) || []);
      return { head: (b.querySelector('h2') || {}).innerText || '', rows: b.querySelectorAll('.srow').length,
        kept: b.querySelectorAll('.tag.cy').length, no: (t.match(/REFUSED/g) || []).length,
        waits: (t.match(/a person has to agree/g) || []).length,
        away: (t.match(/not read back here/g) || []).length, hashes: h.length, sample: h[0] || '', dl: !!b.querySelector('#seam-dl') };
    })()`);

    say(r.rows > 0, `it checked ${r.rows} of its own claims on a click`);
    say(r.hashes === r.rows, `every row carries its seam/1 record hash (${r.hashes} of ${r.rows})`);
    say(r.dl, 'the records can be taken away as seam/1 and checked elsewhere');
    // a missing favicon is the site's own 404, not this page's lock stopping one of its own scripts
    const stopped = c.problems.filter((x) => !/favicon\.ico/.test(String(x)));
    say(!stopped.length, 'nothing of its own was stopped by its lock', stopped.slice(0, 2).join(' | '));
    console.log('       ' + r.head.replace(/\s+/g, ' '));      // never cut the page's own tally: it IS the record, and cutting it lost a claim from the count
    console.log(`       read back ${r.kept} · outstanding ${r.waits} · REFUSED ${r.no} · at another address ${r.away}`);
    TALLY.claims += r.rows; TALLY.kept += r.kept; TALLY.waits += r.waits; TALLY.no += r.no; TALLY.away += r.away;
  } catch (e) { say(false, 'the walk stopped on this page', String(e && e.message).slice(0, 120)); }
  TALLY.pages += 1;
}
await c.close();
console.log(`\nACROSS ${TALLY.pages} LIVE PAGES, on a real click in a real Chrome:`);
console.log(`  ${TALLY.claims} claims checked · ${TALLY.kept} read back · ${TALLY.waits} at a named place in a machine-readable receipt · ${TALLY.no} REFUSED · ${TALLY.away} cited elsewhere`);
console.log(red ? `\n${red} RED` : '\nevery page ran its own check on a real click');
process.exit(red ? 1 : 0);
