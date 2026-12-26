// seam-ripple.mjs — put the one record format on every house page that makes a claim.
// Modelled on the estate's own light-ripple: vendor the kernels, wire the page, VERIFY, and report per repo.
// It never guesses. A repo is reported WIRED only when the page's own claims seal into records the far end accepts.
//
//   node tools/seam-ripple.mjs --list                 what it would touch, and what each page claims now
//   node tools/seam-ripple.mjs --do [--only a,b,c]    vendor, wire and verify
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { verify } from './page-claims.mjs';

const HOME = 'C:/Users/sjgan';
const SRC = join(HOME, 'assertion-store');
const KERNELS = [
  ['seam/emit.mjs', 'kit/seam-emit.mjs'],
  ['kernel/cite.mjs', 'kit/seam-cite.mjs'],
  ['kernel/weave-recall.mjs', 'kit/weave-recall.mjs'],
  ['page/receipt.js', 'kit/receipt.js'],
];
const TAG = '<script type="module" src="kit/receipt.js"></script>';

const args = process.argv.slice(2);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const DO = args.includes('--do');

// the targets: every local clone that ships a live page, carries the house kit, and does not speak seam/1 yet
function targets() {
  const j = JSON.parse(readFileSync(join(HOME, '.claude/wiring-2026-12-26/before-strict.json'), 'utf8'));
  return j.rows.filter((r) => r.bucket === 'island').map((r) => r.repo).filter((repo) => {
    const d = join(HOME, repo);
    return ['kit/house.css', 'vendor/house/house.css', 'house.css'].some((c) => existsSync(join(d, c)));
  }).filter((r) => only.length === 0 || only.includes(r));
}

const rows = [];
for (const repo of targets()) {
  const d = join(HOME, repo), page = join(d, 'index.html');
  if (!existsSync(page)) { rows.push({ repo, done: false, why: 'no index.html' }); continue; }
  let before;
  try { before = await verify(page); } catch (e) { rows.push({ repo, done: false, why: 'unreadable: ' + e.message }); continue; }
  if (before.claims === 0) { rows.push({ repo, done: false, claims: 0, why: 'the page makes no cited claim to put on the record' }); continue; }

  if (!DO) { rows.push({ repo, done: null, claims: before.claims, accepted: before.accepted }); continue; }

  // 1 vendor the kernels
  try {
    mkdirSync(join(d, 'kit'), { recursive: true });
    for (const [from, to] of KERNELS) copyFileSync(join(SRC, from), join(d, to));
  } catch (e) { rows.push({ repo, done: false, claims: before.claims, why: 'could not vendor: ' + e.message }); continue; }

  // 2 wire the page, once, just before </body>
  let html = readFileSync(page, 'utf8');
  if (!html.includes('kit/receipt.js')) {
    const at = html.lastIndexOf('</body>');
    html = at < 0 ? html + '\n' + TAG + '\n' : html.slice(0, at) + '  ' + TAG + '\n' + html.slice(at);
    writeFileSync(page, html);
  }

  // 3 verify: the page's own claims must seal into records this contract's far end accepts
  const after = await verify(page);
  rows.push({ repo, done: after.accepted && html.includes('kit/receipt.js'), claims: after.claims, shaped: after.shaped, rehashed: after.rehashed, why: after.accepted ? 'every claim seals into a record the far end accepts' : 'the page claims ' + after.claims + ' but only ' + after.shaped + ' seal cleanly' });
}

const wired = rows.filter((r) => r.done === true).length;
const no = rows.filter((r) => r.done === false).length;
console.log(JSON.stringify({ mode: DO ? 'do' : 'list', targets: rows.length, wired, not_wired: no, claims_total: rows.reduce((a, r) => a + (r.claims || 0), 0) }, null, 1));
for (const r of rows) console.log(`  ${r.done === true ? 'WIRED  ' : r.done === false ? 'no     ' : '       '} ${r.repo.padEnd(34)} claims ${String(r.claims ?? 0).padStart(3)}  ${r.why || ''}`);
writeFileSync(join(HOME, '.claude/wiring-2026-12-26/ripple.json'), JSON.stringify({ at: new Date().toISOString(), mode: DO ? 'do' : 'list', rows }, null, 1));
