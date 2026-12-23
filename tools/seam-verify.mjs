// seam-verify.mjs — check a crossing receipt someone sends you: it is settled again from its own parts.
//   node tools/seam-verify.mjs <receipt.json> [--pin <the far end's key fingerprint>]
// Exit 0 when the file is untouched and its outcome follows from its parts; 1 otherwise.
import { readFileSync } from 'node:fs';
import { verifyCrossing } from '../vendor/seam/crossing.mjs';

const args = process.argv.slice(2), at = args.indexOf('--pin'), pin = at >= 0 ? args[at + 1] : '';
const path = args.find((a, i) => !a.startsWith('--') && !(at >= 0 && i === at + 1));
if (!path) { console.error('say which receipt: node tools/seam-verify.mjs <receipt.json>'); process.exit(2); }
let file = null;
try { file = JSON.parse(readFileSync(path, 'utf8')); } catch { file = null; }
const v = await verifyCrossing(file, { pin });
console.log(`${v.why}${v.outcome ? ` · outcome: ${v.outcome}` : ''}`);
if (v.sealed) console.log(`sealed   ${v.sealed}\nreturned ${v.returned}\nkey      ${v.key ?? 'unsigned'}`);
for (const c of v.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.id}: ${c.detail}`);
process.exit(v.ok ? 0 : 1);
