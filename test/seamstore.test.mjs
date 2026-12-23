// seamstore.test.mjs — run: node --test test/seamstore.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import D, { worldOf, claimFrom, judgeRecord } from '../kernel/seamstore.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').split('\r\n').join('\n');
const MANIFEST = JSON.parse(read('sources/manifest.json'));
const TEXTS = Object.fromEntries(MANIFEST.sources.map((m) => [m.file, read(m.file)]));
const CONTROLS = JSON.parse(read('controls.json')).controls;
const world = () => worldOf(MANIFEST, TEXTS, CONTROLS);
const rec = (s, p, o) => ({ claim: { s, p, o }, provenance: 'x', check_method: 'y', status: 'provisional', confidence: 0, sha256: 'z' });

test('worldOf: both sources by their hashes, the controls, and both tables', () => {
  const w = world();
  assert.deepEqual(w.sources.map((x) => [x.id, x.sha256]), MANIFEST.sources.map((m) => [m.id, m.sha256]));
  assert.equal(w.controls.length, 20);
  assert.deepEqual(w.tables.map((t) => Object.keys(t.rows).length), [118, 118]);
  for (const bad of [[null, TEXTS, CONTROLS], [{}, TEXTS, CONTROLS], [{ sources: [null] }, TEXTS, CONTROLS], [MANIFEST, null, CONTROLS], [MANIFEST, {}, CONTROLS], [MANIFEST, TEXTS, []], [MANIFEST, TEXTS, null],
    [{ sources: MANIFEST.sources.slice(0, 1) }, TEXTS, CONTROLS], [{ sources: MANIFEST.sources.slice(1) }, TEXTS, CONTROLS], [MANIFEST, { ...TEXTS, [MANIFEST.sources[0].file]: 5 }, CONTROLS]]) assert.equal(worldOf(...bad), null);
});

test('claimFrom: an element claim in the words a record uses, or nothing', () => {
  const t = world().tables, is26 = (s, p, o, value, relation) => assert.deepEqual(claimFrom(rec(s, p, o), t), { subject: 26, relation, value }, `${s}|${p}|${o}`);
  is26('element 26', 'symbol', 'Fe', 'Fe', 'symbol');
  is26('26', 'symbol', 'Fe', 'Fe', 'symbol');
  is26('Iron', 'Symbol', 'Fe', 'Fe', 'symbol');
  is26('Fe', 'name', 'iron', 'iron', 'name');
  is26('element 26', 'atomic  weight', '55.845', '55.845', 'weight');
  is26('element 26', 'standard atomic weight', '55.84', '55.84', 'weight');
  is26('element 26', 'weight', '55.845', '55.845', 'weight');
  for (const r of [rec('element 26', 'colour', 'grey'), rec('element 26', 'constructor', 'x'), rec('element 26', 'toString', 'x'), rec('element 119', 'symbol', 'Uue'), rec('unobtainium', 'symbol', 'Fe'),
    rec('element 26', 'symbol', ''), rec('', 'symbol', 'Fe'), rec('element 26', 'symbol', 'F e'), { claim: null }, null, 1]) assert.equal(claimFrom(r, t), null, JSON.stringify(r));
  assert.equal(claimFrom(rec('element 26', 'symbol', 'Fe'), null)?.value, 'Fe', 'an atomic number needs no table');
});

test('a true claim is retained by the store\'s own rules, through prepare then execute', () => {
  const r = judgeRecord(rec('element 26', 'symbol', 'Fe'), world());
  assert.equal(r.held_as, 'retained');
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.why, 'element 26, symbol "Fe": the canonical source and an independent one say this, and nothing contradicts it');
  assert.equal(r.manifest.stage, 'LEARNING_EXECUTED');
  assert.equal(r.manifest.database_writes, 1);
  assert.equal(r.manifest.original_assertions, 1);
  assert.equal(r.manifest.retained_provisional_assertions, 1);
  assert.equal(r.manifest.outstanding_assertions, 0);
  assert.equal(r.manifest.requests, 1);
  assert.equal(r.manifest.regression_controls, 20);
  assert.equal(r.manifest.canonical_source_sha256, MANIFEST.sources[0].sha256);
  for (const k of ['index_sha256', 'store_sha256', 'tasks_sha256']) assert.match(r.manifest[k], /^[0-9a-f]{64}$/);
});

test('a false claim is blocked, a split one waits, and both are written as outstanding', () => {
  const no = judgeRecord(rec('element 26', 'symbol', 'Fx'), world());
  assert.deepEqual([no.held_as, no.verdict], ['outstanding', 'BLOCK']);
  assert.match(no.why, /contradicted, and nothing supports it/);
  assert.equal(no.manifest.outstanding_assertions, 1);
  const split = judgeRecord(rec('element 13', 'name', 'aluminium'), world());
  assert.deepEqual([split.held_as, split.verdict], ['outstanding', 'PENDING']);
  assert.match(split.why, /sources disagree/);
});

test('a source whose bytes changed keeps nothing', () => {
  const w = world();
  w.sources[0] = { ...w.sources[0], text: w.sources[0].text.replace('"Fe"', '"Fx"') };
  const r = judgeRecord(rec('element 26', 'symbol', 'Fe'), w);
  assert.equal(r.held_as, 'outstanding');
  assert.match(r.why, /bytes do not match/);
});

test('a checker that fails a control keeps nothing, and the far end says so', () => {
  const w = { ...world(), controls: [...CONTROLS, { claim: { subject: 26, relation: 'symbol', value: 'Fx' }, known: true }] };
  const r = judgeRecord(rec('element 26', 'symbol', 'Fe'), w);
  assert.equal(r.held_as, 'outstanding');
  assert.equal(r.verdict, 'PENDING');
  assert.equal(r.why, 'element 26, symbol "Fe": no checker passed every control against a source with its recorded hash, so nothing is kept');
  assert.equal(r.manifest.retained_provisional_assertions, 0);
});

test('no checker for it, or nothing to check against: null, never a throw', () => {
  assert.equal(judgeRecord(rec('ms', 'mutation gate', '15 of 17'), world()), null);
  for (const w of [null, undefined, 1, 'x', [], {}]) assert.equal(judgeRecord(rec('element 26', 'symbol', 'Fe'), w), null, JSON.stringify(w));
  // a world that lacks only one of its two parts is not a world either
  assert.equal(judgeRecord(rec('element 26', 'symbol', 'Fe'), { ...world(), sources: undefined }), null);
  assert.equal(judgeRecord(rec('element 26', 'symbol', 'Fe'), { ...world(), tables: undefined }), null);
  for (const r of [null, undefined, 1, 'x', [], {}, { claim: 1 }]) assert.equal(judgeRecord(r, world()), null);
  const toxic = { get tables() { throw new Error('no'); } };
  assert.equal(judgeRecord(rec('element 26', 'symbol', 'Fe'), toxic), null);
  assert.equal(typeof D.judgeRecord, 'function');
});
