// seam-roundtrip.mjs — a real crossing over real HTTP: seal a claim, POST it to a far end, settle the reply.
//   node tools/seam-roundtrip.mjs                the mirror far end; the crossing is kept as data/seam/roundtrip.json
//   node tools/seam-roundtrip.mjs --check        re-verify the receipt on file and cross the same claim afresh
//   node tools/seam-roundtrip.mjs --to <url> [--claim claim.json]
//                                                cross to your own endpoint: the receipt goes to stdout, the two
//                                                hashes to stderr, and it exits 0 only if crossed and verified
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { witness, envelope, settle, exportCrossing, verifyCrossing } from '../vendor/seam/crossing.mjs';
import { start, ROUTE } from './seam-server.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = `${ROOT}/data/seam/roundtrip.json`;
export const INPUT = { claim: { s: 'element 26', p: 'symbol', o: 'Fe' }, provenance: 'PubChem periodic table', check_method: 'read row 26 of the table' };

// cross(input, to) → the exported crossing. With no address it starts the mirror far end on a free port.
export async function cross(input = INPUT, to = null) {
  const server = to ? null : await start(0);
  try {
    const address = to ?? `http://127.0.0.1:${server.address().port}${ROUTE}`;
    const made = witness(input);
    if (!made.ok) throw new Error(made.why);
    const sent = envelope(made.record);
    const reply = await (await fetch(address, { method: 'POST', body: sent, headers: { 'Content-Type': 'text/plain;charset=utf-8' } })).text();
    const res = await settle(sent, reply);
    return exportCrossing({ at: new Date().toISOString(), to: address, sent, reply: res.reply, outcome: res.outcome });
  } finally {
    if (server) { server.closeAllConnections(); server.close(); }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
  const say = (x) => `sealed   ${JSON.parse(x.sent).record.sha256}\nreturned ${x.reply?.record_sha256 ?? '(nothing)'}\noutcome  ${x.outcome}${x.reply ? `, held there as ${x.reply.held_as}` : ''}`;
  const to = arg('--to');
  if (to) {
    try {
      const claim = arg('--claim') ? JSON.parse(readFileSync(arg('--claim'), 'utf8')) : INPUT;
      const out = await cross(claim, to);
      console.error(say(out));
      console.log(JSON.stringify(out, null, 1));
      process.exitCode = out.outcome === 'crossed-and-verified' ? 0 : 1;
    } catch (e) { console.error(`not crossed: ${e.cause?.code ?? e.message}`); process.exitCode = 1; }
  } else if (process.argv.includes('--check')) {
    const fresh = await cross();
    const was = JSON.parse(readFileSync(FILE, 'utf8'));
    const v = await verifyCrossing(was);
    const same = fresh.outcome === was.outcome && fresh.sent === was.sent && fresh.reply.record_sha256 === was.reply.record_sha256 && fresh.reply.held_as === was.reply.held_as;
    console.log(`on file: ${v.why} (${v.outcome})\nafresh:\n${say(fresh)}`);
    if (!v.ok || v.outcome !== 'crossed-and-verified' || !same) process.exitCode = 1;
  } else {
    const fresh = await cross();
    mkdirSync(`${ROOT}/data/seam`, { recursive: true });
    writeFileSync(FILE, `${JSON.stringify(fresh, null, 1)}\n`);
    console.log(say(fresh));
  }
}
