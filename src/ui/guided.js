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
      completionCVPD: direct ? d.cvpd : null,
      presentCVPD: direct ? null : d.cvpd,
      yearsToCompletion: 0,
      designLifeYears: d.life,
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
    construction: { ...s.construction, ...loads(d), drainageMode: d.drain, stretchM: d.length },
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
    thicknesses: { BC: d.bc, DBM: d.dbm, BASE: d.wmm, SUB_BASE: d.gsb },
    iitpave: { key: '', values: {}, stresses: {} },
  };
}

export function trafficIssue(s, d) {
  const state = trafficState(s, d);
  const n = designTraffic(state).result.msa;
  if (!Number.isFinite(n) || n <= 0) return 'Check the traffic inputs.';
  if (d.kind === 'long' && !longLifeApplies(state, n))
    return 'Long-life option requires an expressway or at least 300 msa in this workflow.';
  if (d.kind === 'long' && d.life < 30)
    return 'Use a design period of at least 30 years for long-life design.';
  if (n < TRAFFIC.lowVolumeThresholdMsa.value)
    return 'Review low-volume applicability in the traffic screen before selecting a standard.';
  return '';
}
