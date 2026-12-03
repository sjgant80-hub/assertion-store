// cost.test.mjs — the wage is read from the real BLS reply exactly; the look-ups are counted from the run's own shape;
// the money and the minutes are whole-number arithmetic at the stated seconds; garbage gives null.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import C from '../kernel/cost.mjs';

const BLS = readFileSync(new URL('../costs/bls-oews-compliance-officers.json', import.meta.url), 'utf8');
const RUN = { claims: 354, sources: 2, controls: 20, rejudged: 354 };
const reply = (data) => JSON.stringify({ Results: { series: [{ seriesID: 'S1', data }] } });

test('the wage in the real BLS reply: the latest year, in cents', () => {
  assert.deepEqual(C.wageOf(BLS), { cents: 3881, year: '2025', series: 'OEUN000000000000013104108' });
  assert.deepEqual(C.wageOf(reply([{ year: '2024', value: '10.00' }, { year: '2025', value: '12.34', latest: 'true' }])), { cents: 1234, year: '2025', series: 'S1' });
  assert.deepEqual(C.wageOf(reply([{ year: '2024', value: '9.05' }])), { cents: 905, year: '2024', series: 'S1' }, 'no latest mark: the first');
  for (const bad of ['', 'x', '{}', reply([]), reply([{ year: '2025', value: '12.3' }]), reply([{ year: '2025', value: '-' }]), reply([{ year: '2025', value: '12.345' }]), null]) assert.equal(C.wageOf(bad), null, String(bad));
});

test('look-ups: each claim in each source, the controls in each source; a source update re-checks every record', () => {
  assert.deepEqual(C.lookups(RUN), { fill: 748, update: 394 });
  assert.deepEqual(C.lookups({ claims: 0, sources: 0, controls: 0, rejudged: 0 }), { fill: 0, update: 0 });
  for (const bad of [null, 7, [], {}, { ...RUN, claims: -1 }, { ...RUN, sources: 1.5 }, { ...RUN, controls: '20' }, { ...RUN, rejudged: undefined }]) assert.equal(C.lookups(bad), null, JSON.stringify(bad));
});

test('the cost at the stated seconds, in whole cents and minutes', () => {
  const w = C.wageOf(BLS);
  assert.equal(C.ASSUMED_SECONDS, 30);
  assert.deepEqual(C.cost(RUN, w, 30), { seconds: 30, fill: { lookups: 748, minutes: 374, cents: 24192 }, update: { lookups: 394, minutes: 197, cents: 12743 } });
  assert.deepEqual(C.cost(RUN, w, 1), { seconds: 1, fill: { lookups: 748, minutes: 12, cents: 806 }, update: { lookups: 394, minutes: 7, cents: 425 } });
  assert.deepEqual(C.cost({ claims: 1, sources: 1, controls: 0, rejudged: 0 }, { cents: 3600 }, 90), { seconds: 90, fill: { lookups: 1, minutes: 2, cents: 90 }, update: { lookups: 0, minutes: 0, cents: 0 } }, 'ninety seconds is a minute and a half: rounded to 2');
  assert.deepEqual(C.cost({ claims: 1, sources: 1, controls: 0, rejudged: 0 }, { cents: 3600 }, 89).fill.minutes, 1);
  for (const [c, w2, s] of [[RUN, w, 0], [RUN, w, 2.5], [RUN, w, '30'], [RUN, null, 30], [RUN, { cents: -1 }, 30], [RUN, { cents: 1.5 }, 30], [null, w, 30], [RUN, [], 30]]) assert.equal(C.cost(c, w2, s), null);
});
