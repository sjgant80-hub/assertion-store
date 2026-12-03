// sim.test.mjs — the simulation is deterministic and its file on record is its output exactly; and the findings that
// steps/4-simulation.md states are what the output says. The simulation is not the store: kernel/ is (step 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, simulate, hash32, rng, makeWorld } from '../sim/evolve.mjs';

const onFile = JSON.parse(readFileSync(new URL('../sim/result.json', import.meta.url), 'utf8'));
const now = run();

test('sim/result.json is exactly what the simulation makes', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(now)), onFile, 'run node sim/evolve.mjs');
});

test('the findings step 4 states are in the output', () => {
  const T = now.table, all = (s) => T[s].all;
  assert.equal(all('healthy').falseRetained, 2);
  assert.equal(T.healthy['no second source'].falseRetained, 852);
  assert.equal(T.healthy['averaging, not counting'].falseRetained, 852);
  assert.equal(all('healthy').trueOutstanding, 2045);
  assert.equal(now.shared, 3);
  assert.equal(all('circular').circular, 0);
  assert.deepEqual([T.circular['split by sentence'].circular, T.circular['split by sentence'].groundings], [1960, 2164]);
  assert.deepEqual([T.circular['no spending'].reused, T.circular['no spending'].groundings], [1194, 3159]);
  assert.equal(T.drift['no controls'].falseRetained, 17);
  assert.equal(T['changed source']['no hash watch'].falseRetained, 519);
  assert.equal(T.poison['no second source'].falseRetained, 1100);
  assert.deepEqual([all('poison').processedX, T.poison['no meter'].processedX], [869, 7241]);
  assert.deepEqual([now.amendment.seed.falseRetained, now.amendment.seed.retired, now.amendment.amended.falseRetained, now.amendment.amended.retired], [81, 229, 2, 100]);
  for (const row of now.sweep) assert.equal(row.amended, 2, `drift ${row.drift}`);
  assert.deepEqual(now.growth.healthy.filter((x, i) => i % 5 === 4).map((x) => [x.retained, x.outstanding]), [[49, 28], [79, 46], [92, 53], [98, 61], [103, 64], [106, 66]]);
});

test('every guard earns its place: switching it off makes its failure worse', () => {
  const T = now.table;
  const worse = (scenario, guard, key) => assert.ok(T[scenario][guard][key] > T[scenario].all[key], `${guard} on ${scenario}`);
  worse('healthy', 'no second source', 'falseRetained'); worse('healthy', 'averaging, not counting', 'falseRetained');
  worse('drift', 'no controls', 'falseRetained'); worse('drift', 'no recall of a retired checker', 'falseRetained');
  worse('changed source', 'no hash watch', 'falseRetained'); worse('circular', 'split by sentence', 'circular');
  worse('circular', 'no spending', 'circular'); worse('poison', 'no meter', 'processedX');
});

test('the parts are deterministic', () => {
  assert.equal(hash32('a'), hash32('a')); assert.notEqual(hash32('split|1|0'), hash32('split|1|1'));
  const a = rng(7), b = rng(7); assert.equal(a(), b());
  assert.deepEqual(makeWorld(11).truth, makeWorld(11).truth);
  assert.deepEqual(simulate({ seed: 3, scenario: 'drift' }), simulate({ seed: 3, scenario: 'drift' }));
});
