import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOutput, microstrain } from '../src/ui/paveReadings.js';
import { trialState, trafficFor, strength } from '../src/ui/guided.js';
import { flexibleResult } from '../src/ui/flexibleProject.js';
import { iitpaveCases, iitpaveMissing, sectionKey } from '../src/ui/iitpave.js';

const s = { project: { terrain: 'plain' }, traffic: {}, construction: {}, materials: {} };
const d = {
  name: 'Test',
  road: 'nh',
  kind: 'regular',
  same: 'yes',
  top: 10,
  depth: 500,
  trips: 200,
  front: 80,
  rear: 240,
  known: 'yes',
  msa: 80,
  cvpd: 5000,
  life: 20,
  binder: 'VG40',
  temp: 35,
  va: 3.5,
  vbe: 10.6,
  bc: 40,
  dbm: 60,
  wmm: 250,
  gsb: 200,
};
const state = trialState(s, d);
const result = flexibleResult(state);
const standard = iitpaveCases(result, state).find((c) => c.id === 'standard');

test('Worksheet section uses three elastic layers and four analysis points', () => {
  assert.deepEqual(
    standard.layers.map((l) => l.h),
    [100, 450, null],
  );
  assert.deepEqual(
    standard.points.map((p) => [p.z, p.r]),
    [
      [100, 0],
      [100, 155],
      [550, 0],
      [550, 155],
    ],
  );
  assert.equal(standard.layers[0].E, 3000);
  assert.equal(trafficFor(s, d).result.msa, 80);
});
test('Calculated traffic ignores direct input and uses opening CVPD', () => {
  const a = trafficFor(s, { ...d, known: 'no', lane: 'dual-two-lane', split: 50, growth: 6, vdf: 5.2 });
  assert.equal(a.result.msa.toFixed(1), '130.9');
});
test('Different soils use entered surface displacement', () => {
  const e = strength({ ...d, same: 'no', bottom: 8, disp: 0.55 });
  assert.equal(e.fromIitpave, true);
  assert.equal(e.deflection, 0.55);
});
test('Fixed-width results select tension from above and compression from below', () => {
  const text = `100.00 0.00-0.181E+00 0.906E+00 0.7255E+00-0.1873E-01 0.4212E+00-0.2510E-03 0.2386E-03 0.1573E-03
100.00L 0.00 0 0 0 0 0 0 0.999E-03 0
100.00 155.00 0 0 0 0 0 0 0.2262E-03 -0.2907E-04
550.00 0.00 0 0 0 0 0 -0.999E-03 0 0
550.00L 0.00 0 0 0 0 0 -0.3248E-03 0 0
550.00L 155.00 0 0 0 0 0 -0.3527E-03 0 0`;
  const { best } = parseOutput(standard, text);
  assert.equal(microstrain(best.horizontal.value, false).toFixed(1), '238.6');
  assert.equal(microstrain(best.vertical.value, true).toFixed(1), '352.7');
  assert.throws(() => parseOutput(standard, text.replace('550.00L', '560.00L')));
  assert.throws(() => parseOutput(standard, text + '\n' + text));
  assert.equal(microstrain(352.7, true), null);
  assert.equal(microstrain(0.00035, true), null);
});
test('Changed section cannot reuse readings', () => {
  const input = {
    ...state,
    iitpave: {
      key: sectionKey(result),
      values: { construction: 1000, bituminous: 238.6, subgrade: 352.7 },
      stresses: {},
    },
  };
  const verified = flexibleResult(input);
  assert.deepEqual(iitpaveMissing(verified, input), []);
  assert.ok(verified.checks.every((c) => c.source === 'IITPAVE'));
  const changed = flexibleResult(input, { thicknesses: { ...input.thicknesses, DBM: 120 } });
  assert.equal(iitpaveMissing(changed, input).length, 3);
});
