import { ROAD_CATEGORIES, TRAFFIC } from '../data/ircConstants.js';
import { bindersAllowed } from '../data/layerCatalog.js';
import { defaultLayeredSubgrade, longLifeApplies } from './flexibleProject.js';
import { designTraffic } from './project.js';
import { effectiveSubgrade, subgradeModulus } from '../engine/materials.js';

export const roads = ROAD_CATEGORIES.options;
export const lanes = TRAFFIC.laneDistributionFactors.options;
export const layout = (d) => lanes.find((l) => l.id === d.lane);
export const loads = (d) => ({ frontKN: d.front, rearTandemKN: d.rear, subBaseTrips: d.trips });
export const foundation = (d) => ({
  ...defaultLayeredSubgrade(),
  enabled: d.same === 'no',
  borrowCBR: d.top,
  borrowMm: d.depth,
  iitpaveDeflectionMm: d.same === 'no' ? d.disp : null,
  embankmentCBR: d.same === 'no' ? d.bottom : null,
});
export const strength = (d) =>
  d.same === 'no' ? effectiveSubgrade(foundation(d)) : { cbr: d.top, value: subgradeModulus(d.top) };

// Preview against a copy. No partial wizard answers replace the working design.
export function trafficState(s, d) {
  const direct = d.known === 'yes';
  return {
    ...s,
    project: { ...s.project, name: (d.name || '').trim(), roadCategory: d.road },
    reliabilityChoice: null,
    traffic: {
      ...s.traffic,
      mode: direct ? 'direct' : 'calculate',
      designMsa: direct ? d.msa : null,
      completionCVPD: null,
      presentCVPD: direct ? null : d.cvpd,
      yearsToCompletion: 0,
      designLifeYears: direct ? null : d.life,
      growthRatePercent: direct ? null : d.growth,
      laneDistributionId: direct ? null : d.lane,
      directionalSplitPercent: !direct && layout(d)?.directional ? d.split : null,
      vdfMode: direct ? 'indicative' : 'survey',
      vehicleDamageFactor: direct ? null : d.vdf,
      stage: { enabled: false, stage1Years: null, stage1Msa: null },
    },
  };
}
export const trafficFor = (s, d) => designTraffic(trafficState(s, d));
export const grades = (s, d) => bindersAllowed('DBM', trafficFor(s, d).result.msa, d.road, d.snow === 'yes');

export function trialState(s, d) {
  return {
    ...trafficState(s, d),
    pavementType: 'flexible',
    result: null,
    combination: { ...s.combination, bituminousId: 'BC_DBM', baseId: 'WMM', subBaseId: 'GSB' },
    construction: {
      ...s.construction,
      ...loads(d),
      drainageMode: d.drain,
      stretchM: d.length,
      constructionWmm: d.wmm,
      drainageMm: d.drain === 'separate' ? d.drainage : null,
      filterMm: d.drain === 'separate' ? d.filter : null,
    },
    materials: {
      ...s.materials,
      layeredSubgrade: foundation(d),
      subgradeCBR: strength(d).cbr,
      longLife: d.kind === 'long',
      snowBound: d.snow === 'yes',
      binderGrade: d.binder,
      pavementTemperatureC: d.temp,
      bituminousModulusMPa: null,
    },
    mix: { airVoidsPercent: d.va, effectiveBinderPercent: d.vbe },
    thicknesses: { BC: d.bc, DBM: d.dbm, BASE: d.trialWmm ?? d.wmm, SUB_BASE: gsbThickness(d) },
    iitpave: { key: '', values: {}, stresses: {} },
  };
}

export function trafficIssue(s, d) {
  const state = trafficState(s, d);
  const n = designTraffic(state).result.msa;
  if (!Number.isFinite(n) || n <= 0) return 'Check the traffic inputs.';
  if (d.kind === 'long' && !longLifeApplies(state, n))
    return 'Long-life model · expressway or ≥ 300 msa · Cl. 4.3.1 & 10';
  if (d.known === 'no' && d.kind === 'regular' && (n > 300 || d.road === 'expressway') && d.life < 30)
    return 'Regular design · ≥ 30 years for expressways or traffic above 300 msa · Cl. 4.3.1';
  if (n < TRAFFIC.lowVolumeThresholdMsa.value) return 'Below 2 msa · review IRC:SP:72 · Cl. 2.1';
  return '';
}

// One source for the live section, the IITPAVE cases and the saved design.
export function gsbThickness(d) {
  if (d.drain === 'single') return d.single ?? null;
  if (d.drain === 'separate') return d.filter > 0 && d.drainage > 0 ? d.filter + d.drainage : null;
  return d.gsb ?? null;
}

export function updateDraft(d, key, value) {
  if (d[key] === value) return;
  const soil = ['top', 'bottom', 'depth', 'same'].includes(key);
  if (soil) d.disp = null;
  const base = soil || ['disp', 'drain', 'single', 'filter', 'drainage'].includes(key);
  if (base) d.build = null;
  if (
    base ||
    ['bc', 'dbm', 'trialWmm', 'temp', 'binder', 'snow'].includes(key) ||
    (key === 'wmm' && d.trialWmm == null)
  )
    d.vertical = d.horizontal = null;
  d[key] = value;
  if (['drain', 'single', 'filter', 'drainage'].includes(key)) d.gsb = gsbThickness(d);
}

export function hasTraffic(d) {
  if (d.known === 'yes') return d.msa > 0;
  return (
    d.known === 'no' &&
    !!layout(d) &&
    d.cvpd > 0 &&
    d.life > 0 &&
    Number.isFinite(d.growth) &&
    d.growth >= 0 &&
    d.vdf > 0 &&
    (!layout(d).directional || (d.split >= 50 && d.split <= 100))
  );
}

export function foundationReady(d) {
  return (
    d.top > 0 && d.depth === 500 && (d.same === 'yes' || (d.same === 'no' && d.bottom > 0 && d.disp > 0))
  );
}
