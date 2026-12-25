import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOutput, microstrain, readStrain } from '../src/ui/paveReadings.js';
import {
  trialState,
  trafficFor,
  strength,
  gsbThickness,
  updateDraft,
  hasTraffic,
  trafficIssue,
} from '../src/ui/guided.js';
import { flexibleResult } from '../src/ui/flexibleProject.js';
import { iitpaveCases, iitpaveMissing, sectionKey } from '../src/ui/iitpave.js';

import { snapshot } from '../src/ui/designSummary.js';
import { gsbReview } from '../src/engine/flexibleDesign.js';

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
  assert.equal(microstrain(0.00035, true), 350);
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

test('Known msa uses D62 without stale counts, period or directional inputs', () => {
  const entry = { ...d, cvpd: 9000, life: 3, split: 100, lane: 'dual-two-lane' };
  const t = trialState(s, entry);
  assert.equal(t.traffic.presentCVPD, null);
  assert.equal(t.traffic.completionCVPD, null);
  assert.equal(t.traffic.designLifeYears, null);
  assert.equal(trafficFor(s, entry).result.msa, 80);
  assert.deepEqual(trafficFor(s, entry).warnings, []);
  assert.ok(hasTraffic({ known: 'yes', msa: 80 }));
  assert.equal(trafficIssue(s, { ...entry, msa: 350, kind: 'long' }), '');
  const weak = trialState(s, { ...entry, top: 5 });
  assert.ok(flexibleResult(weak).thicknessWarnings.some((w) => w.includes('6.4.3')));
});
test('Combined GSB above 200 mm reaches analysis and carries the clause review', () => {
  const draft = { ...d, drain: 'single', single: 250, gsb: 200 };
  const t = trialState(s, draft);
  assert.equal(t.thicknesses.SUB_BASE, 250);
  const r = flexibleResult(t);
  assert.equal(r.totalThicknessMm, 600);
  assert.ok(r.thicknessWarnings.some((w) => w.includes('7.2.1')));
  assert.equal(gsbReview('single', 150), '');
  assert.equal(gsbReview('single', 200), '');
  assert.equal(gsbThickness({ drain: 'separate', filter: 100, drainage: 100 }), 200);
});
test('Either sign, either exponent convention, same magnitude', () => {
  for (const str of ['-0.3527E-03', '+0.3527E-03', '0.0003527', '−0.3527D-03']) {
    assert.equal(microstrain(readStrain(str)).toFixed(1), '352.7');
  }
  assert.equal(readStrain('0.3E-'), null);
  assert.equal(readStrain('0.03MPa'), null);
  const p = parseOutput(
    {
      id: 'construction',
      points: [
        { z: 250, r: 0 },
        { z: 250, r: 155 },
      ],
    },
    '250L 0 0 0 0 0 0 0.0002 0 0\n250L 155 0 0 0 0 0 0.0003 0 0',
  );
  assert.equal(p.best.vertical.value, 0.0003);
});
test('Side panel and applied section agree on D87, D89, D90, D93 and strain checks', () => {
  const draft = {
    ...d,
    drain: 'single',
    single: 200,
    wmm: 200,
    trialWmm: 250,
    axles: 2,
    build: 0.001945,
    horizontal: -0.0002386,
    vertical: 0.0003527,
  };
  const v = snapshot(s, draft);
  assert.deepEqual([v.surf, v.gsb, v.base, v.modulus, v.total], [100, 200, 450, 3000, 550]);
  const applied = trialState(s, draft);
  applied.iitpave = {
    key: sectionKey(flexibleResult(applied)),
    values: { construction: 1945, bituminous: 238.6, subgrade: 352.7 },
    stresses: {},
  };
  const r = flexibleResult(applied);
  const ids = {
    build: 'construction-traffic',
    horizontal: 'bituminous-fatigue',
    vertical: 'subgrade-rutting',
  };
  assert.equal(v.checks.length, 3);
  for (const item of v.checks) {
    const check = r.checks.find((x) => x.id === ids[item.id]);
    assert.ok(Math.abs(item.limit - check.allowableMicro) < 1e-7);
    assert.ok(Math.abs(item.actual - check.strainMicro) < 1e-7);
    assert.equal(item.pass, check.safe);
  }
  updateDraft(draft, 'single', 250);
  assert.equal(draft.gsb, 250);
  assert.equal(draft.build, null);
  assert.equal(draft.horizontal, null);
  assert.equal(draft.vertical, null);
});
test('A trial WMM edit retains the GSB run but invalidates full-section readings', () => {
  const draft = { ...d, build: 0.001, horizontal: 0.0002, vertical: 0.0003, axles: 2 };
  updateDraft(draft, 'trialWmm', 220);
  assert.equal(draft.build, 0.001);
  assert.equal(draft.horizontal, null);
  assert.equal(draft.vertical, null);
  assert.equal(trialState(s, draft).thicknesses.BASE, 220);
  updateDraft(draft, 'trialWmm', null);
  assert.equal(trialState(s, draft).thicknesses.BASE, d.wmm);
});
