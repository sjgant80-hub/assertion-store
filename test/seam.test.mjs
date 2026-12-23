// seam.test.mjs — the vendored seam kernels are unchanged; the browser's hash is Node's hash; the contract's test vectors
// are what the kernels compute; the far end over HTTP keeps its doors; the receipt on file checks out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash as nodeHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash as pageHash } from '../page/nodecrypto.mjs';
import SEAM from '../vendor/seam/crossing.mjs';
import FAREND from '../vendor/seam/farend.mjs';
import { INPUT, cross } from '../tools/seam-roundtrip.mjs';
import { start, ROUTE } from '../tools/seam-server.mjs';
import { drills } from '../tools/seam-drill.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').split('\r\n').join('\n');
const sha = (s) => nodeHash('sha256').update(s).digest('hex');

test('every vendored seam file is the bytes its pin says', () => {
  const src = JSON.parse(read('vendor/seam/SOURCE.json'));
  assert.equal(src.v, 'seam-vendor/1');
  assert.match(src.commit, /^[0-9a-f]{40}$/);
  assert.equal(Object.keys(src.pins).length, 10);
  for (const [file, pin] of Object.entries(src.pins)) assert.equal(sha(read(`vendor/seam/${file}`)), pin, `vendor/seam/${file} was changed`);
});

test('the hash the page runs is the hash Node runs, for any text the seam can carry', () => {
  const bits = ['', 'a', 'Fe', ' ', '\t\n', 'é中😀', '\u{1D4B3}', '\ud800', '"\\', 'x'.repeat(200000), '\u0000\u001a'];
  for (const a of bits) for (const b of ['', 'z', '\udfff', 'ß']) {
    const s = a + b;
    assert.equal(pageHash('sha256').update(s).digest('hex'), nodeHash('sha256').update(s).digest('hex'), JSON.stringify(s.slice(0, 20)));
  }
});

const block = (name) => { const m = new RegExp('```json ' + name + '\\n([\\s\\S]*?)\\n```').exec(read('seam/CONTRACT.md')); assert.ok(m, `the contract has a ${name} block`); return m[1]; };

test('the contract’s test vectors are what the two ends compute', async () => {
  const made = SEAM.witness(INPUT), sent = SEAM.envelope(made.record);
  assert.equal(block('envelope'), sent);
  assert.equal(block('identity'), FAREND.identityText(made.record));
  assert.equal(sha(block('identity')), made.record.sha256);
  const contract = read('seam/CONTRACT.md');
  assert.ok(contract.includes(`| the record | \`${made.record.sha256}\` |`));
  assert.ok(contract.includes(`| the ${Buffer.byteLength(sent)} bytes sent | \`${sha(sent)}\` |`));
  const smallest = await SEAM.settle(sent, block('reply'));
  assert.equal(smallest.outcome, 'crossed-and-verified');
  assert.equal(JSON.parse(block('reply')).signature, undefined, 'the smallest reply is unsigned');
  const far = await FAREND.receive(sent);
  assert.equal(far.match, true); assert.equal(far.record_sha256, made.record.sha256); assert.equal(far.wire_sha256, sha(sent));
});

test('the far end over HTTP: one envelope in, a signed receipt out, the ledger, and nothing else opens', async () => {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const out = await cross(INPUT, `${base}${ROUTE}`);
    assert.equal(out.outcome, 'crossed-and-verified');
    assert.equal(out.reply.held_as, 'retained');
    assert.equal(out.reply.record_sha256, JSON.parse(out.sent).record.sha256);
    assert.ok(out.reply.signature, 'the server signs');
    const ledger = await (await fetch(`${base}${ROUTE}`)).json();
    assert.equal(ledger.v, 'seam-ledger/1');
    assert.equal(ledger.receipts[0].receipt_sha256, out.reply.receipt_sha256);
    const opt = await fetch(`${base}${ROUTE}`, { method: 'OPTIONS' });
    assert.equal(opt.status, 204); assert.equal(opt.headers.get('access-control-allow-origin'), '*');
    assert.equal((await fetch(`${base}${ROUTE}`, { method: 'PUT', body: 'x' })).status, 405);
    assert.equal((await fetch(`${base}${ROUTE}`, { method: 'POST', body: 'x'.repeat(70000) })).status, 413);
    assert.equal((await (await fetch(`${base}${ROUTE}`, { method: 'POST', body: 'not json' })).json()).held_as, 'refused');
    for (const p of ['/', '/seam/CONTRACT.md', '/vendor/seam/SOURCE.json', '/seam-sw.js']) assert.equal((await fetch(`${base}${p}`)).status, 200, p);
    for (const p of ['/.git/config', '/.github/workflows/gate.yml', '/..%2f..%2f.gitconfig', '/%2e%2e%2fsecrets.json', '/nothing.json', '/kernel', '/%E0%A4%A']) assert.equal((await fetch(`${base}${p}`)).status, 404, p);
    assert.equal((await fetch(`${base}/index.html`, { method: 'POST' })).status, 405);
  } finally {
    server.closeAllConnections(); server.close();
  }
});

test('a plain address that does not answer is an error, never a crossing', async () => {
  await assert.rejects(cross(INPUT, 'http://127.0.0.1:1/evidence-receipts'));
});

test('the receipt on file checks out, and the command line says so; a changed copy does not', async () => {
  const file = JSON.parse(read('data/seam/roundtrip.json'));
  const v = await SEAM.verifyCrossing(file);
  assert.equal(v.ok, true); assert.equal(v.outcome, 'crossed-and-verified'); assert.equal(v.sealed, v.returned);
  assert.match(execFileSync(process.execPath, ['tools/seam-verify.mjs', 'data/seam/roundtrip.json'], { cwd: ROOT, encoding: 'utf8' }), /the receipt checks out/);
  const dir = mkdtempSync(join(tmpdir(), 'seam-')), bent = join(dir, 'bent.json');
  try {
    writeFileSync(bent, JSON.stringify({ ...file, outcome: 'crossed-and-verified', at: '2000-01-01T00:00:00.000Z' }));
    const r = spawnSync(process.execPath, ['tools/seam-verify.mjs', bent], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 1); assert.match(r.stdout, /does not check out/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the attack counts on file are what the attacks give now', async () => {
  const now = await drills(ROOT);
  assert.equal(read('data/seam/drills.json'), now, 'run node tools/seam-drill.mjs');
  const d = JSON.parse(now);
  assert.equal(d.claim.result.transit.accepted, 0);
  assert.equal(d.claim.result.reply.accepted, 0);
  assert.equal(d.witness.result.accepted, 0);
  assert.equal(d.claim.result.roundtrip.sealed, d.claim.result.roundtrip.returned);
});
