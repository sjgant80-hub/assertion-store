// manifest.test.mjs — prepare writes nothing and fixes what would be written by hash; execute writes only that, and
// refuses when anything changed in between (sources, tasks, controls, the store); a failed control halts at prepare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import M from '../kernel/manifest.mjs';
import S from '../kernel/store.mjs';
import E from '../kernel/elements.mjs';
import R from '../kernel/run.mjs';
import { sha256 } from '../kernel/sha256.mjs';

const D = E.domain;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PUB = read('sources/pubchem-periodic-table.json'), WIKI = read('sources/wikidata-elements.json'), CONTROLS = JSON.parse(read('controls.json')).controls;
const src = (pub = PUB) => [{ id: 'pubchem', text: pub, sha256: sha256(pub) }, { id: 'wikidata', text: WIKI, sha256: sha256(WIKI) }];
const p = (subject, relation, value) => ({ claim: { subject, relation, value }, proposer: 'tests' });
const TASKS = [p(26, 'symbol', 'Fe'), p(26, 'name', 'Iron'), p(13, 'name', 'Aluminum'), p(6, 'weight', '14.007'), p(0, 'symbol', 'X')];
const input = (more = {}) => ({ sources: src(), controls: CONTROLS, proposals: TASKS, ...more });

test('prepare writes nothing, and says what would be written, by hash and by count', () => {
  const s0 = S.create(D.id), before = JSON.stringify(s0), { store, manifest } = M.prepare(s0, D, input());
  assert.equal(store, s0); assert.equal(JSON.stringify(s0), before, 'the store handed in is untouched');
  const would = S.step(s0, D, input()).store, index = Object.keys(would.records).sort().map((k) => [k, would.records[k].status, would.records[k].sha256]);
  assert.deepEqual(manifest, {
    canonical_source_sha256: sha256(PUB), database_writes: 0, index_sha256: sha256(S.canon(index)), learning_pages: 3, original_assertions: 4,
    outstanding_assertions: 2, regression_controls: 20, requests: 5, retained_provisional_assertions: 2, stage: 'LEARNING_PREPARED',
    store_sha256: sha256(S.canon(s0)), tasks_sha256: sha256(S.canon(TASKS)),
  });
  const junk = M.prepare(s0, D, input({ controls: [...CONTROLS, null, { claim: { subject: 0, relation: 'symbol', value: 'X' }, known: true }, { claim: CONTROLS[0].claim, known: 'yes' }] })).manifest;
  assert.equal(junk.regression_controls, 20, 'only controls that count are counted');
  const known = S.step(s0, D, input()).store;
  const again = M.prepare(known, D, input()).manifest;
  assert.deepEqual([again.original_assertions, again.retained_provisional_assertions, again.outstanding_assertions], [0, 0, 0], 'nothing new to add');
  assert.equal(M.prepare(s0, D, input({ sources: src().slice(1) })).manifest.canonical_source_sha256, sha256(''), 'no canonical source: the hash of nothing');
});

test('execute writes exactly what was prepared, and says so', () => {
  const s0 = S.create(D.id), { manifest } = M.prepare(s0, D, input());
  const ex = M.execute(s0, D, input(), manifest);
  assert.deepEqual([ex.written, ex.manifest.database_writes, ex.manifest.stage, ex.why], [4, 4, 'LEARNING_EXECUTED', 'the manifest still matched, so it was written']);
  assert.deepEqual(ex.store, S.step(s0, D, input()).store);
  assert.equal(ex.manifest.index_sha256, manifest.index_sha256);
  assert.equal(Object.keys(s0.records).length, 0, 'the store handed in is still untouched');
});

test('execute refuses, and writes nothing, when anything changed since the manifest was made', () => {
  const s0 = S.create(D.id), { manifest } = M.prepare(s0, D, input());
  const refused = (r, fields) => { assert.deepEqual([r.written, r.manifest.stage, r.store], [0, 'LEARNING_REFUSED', s0]); for (const f of fields) assert.match(r.why, new RegExp(f)); };
  const edited = PUB.replace('"Fe"', '"Fx"');
  refused(M.execute(s0, D, input({ sources: src(edited) }), manifest), ['canonical_source_sha256', 'index_sha256']);
  refused(M.execute(s0, D, input({ proposals: TASKS.slice(1) }), manifest), ['tasks_sha256', 'requests']);
  refused(M.execute(s0, D, input({ controls: CONTROLS.slice(1) }), manifest), ['regression_controls']);
  refused(M.execute(s0, D, input(), { ...manifest, retained_provisional_assertions: 3 }), ['retained_provisional_assertions']);
  const moved = S.step(s0, D, { sources: src(), controls: CONTROLS, proposals: [] }).store;
  const r = M.execute(moved, D, input(), manifest);
  assert.deepEqual([r.written, r.manifest.stage, r.store], [0, 'LEARNING_REFUSED', moved]); assert.match(r.why, /store_sha256/);
  for (const bad of [null, {}, 'x', 7]) assert.equal(M.execute(s0, D, input(), bad).written, 0);
});

test('a control that fails while preparing halts it: nothing may be written', () => {
  const drift = { wikidata: { method: 'drifts', fn: (t, c, clock) => (clock >= 2 ? 'supports' : E.answer(t, c)) } };
  const up = S.step(S.create(D.id), D, { sources: src(), controls: CONTROLS, proposals: [], answerers: drift }).store;
  const { manifest } = M.prepare(up, D, input({ answerers: drift }));
  assert.deepEqual([manifest.stage, manifest.original_assertions, manifest.database_writes], ['LEARNING_HALTED', 0, 0]);
  const r = M.execute(up, D, input({ answerers: drift }), manifest);
  assert.deepEqual([r.written, r.manifest.stage, r.why], [0, 'LEARNING_REFUSED', 'a control failed while preparing: nothing may be written']);
});

test('the real batch: the manifest of the sealed run, before its one write', () => {
  const tasks = R.proposalsOf(PUB), { manifest } = M.prepare(S.create(D.id), D, { sources: src(), controls: CONTROLS, proposals: tasks });
  const run = JSON.parse(read('data/run.json'));
  assert.deepEqual([manifest.requests, manifest.learning_pages, manifest.original_assertions, manifest.retained_provisional_assertions, manifest.outstanding_assertions, manifest.regression_controls, manifest.database_writes],
    [354, 118, 354, run.summary.retained, run.summary.outstanding, 20, 0]);
  assert.equal(manifest.original_assertions, manifest.retained_provisional_assertions + manifest.outstanding_assertions);
});

test('garbage never throws, and never writes', () => {
  for (const g of [null, 7, 'x', [], {}]) {
    assert.deepEqual(M.prepare(g, D, input()).manifest, { stage: 'LEARNING_REFUSED', why: 'not a store', database_writes: 0 });
    const r = M.execute(g, D, input(), {});
    assert.deepEqual([r.written, r.manifest.stage, r.why], [0, 'LEARNING_REFUSED', 'nothing was prepared']);
    assert.doesNotThrow(() => M.prepare(S.create(D.id), D, g));
  }
  assert.deepEqual(M.STAGES, { prepared: 'LEARNING_PREPARED', halted: 'LEARNING_HALTED', executed: 'LEARNING_EXECUTED', refused: 'LEARNING_REFUSED' });
});
