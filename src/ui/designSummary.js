import { h } from './dom.js';
import {
  roads,
  foundationReady,
  strength,
  hasTraffic,
  trafficFor,
  gsbThickness,
  loads,
  layout,
} from './guided.js';
import { granularModulus, bituminousModulus } from '../engine/materials.js';
import { subBaseConstructionTraffic } from '../engine/construction.js';
import { mixFatigueFactor, subgradeRuttingLife, bituminousFatigueLife } from '../engine/criteria.js';
import { microstrain } from './paveReadings.js';
import { LONG_LIFE } from '../data/ircConstants.js';

const fmt = (v, n = 2) =>
  Number.isFinite(v) ? v.toLocaleString('en-IN', { maximumFractionDigits: n }) : '—';
const mm = (v) => (v > 0 ? fmt(v) + ' mm' : '—');
const label = (name, value, kind = '') =>
  h('div', { class: 'sum-line ' + kind }, h('dt', {}, name), h('dd', {}, value));
const percent = (x) => fmt(x) + '%';
const mpa = (x) => fmt(x) + ' MPa';
const band = (title, ...rows) =>
  rows.some(Boolean) ? h('section', { class: 'sum-band' }, h('h4', {}, title), h('dl', {}, rows)) : null;

export function snapshot(s, d) {
  const road = roads.find((r) => r.id === d.road);
  const soil = foundationReady(d) ? strength(d) : null;
  const traffic = hasTraffic(d) && road ? trafficFor(s, d) : null;
  const construction =
    d.trips > 0 && d.front > 0 && d.rear > 0 && d.axles === 2 ? subBaseConstructionTraffic(loads(d)) : null;
  const gsb = gsbThickness(d);
  const wmm = d.trialWmm ?? d.wmm;
  const base = wmm > 0 && gsb > 0 ? wmm + gsb : null;
  const surf = d.bc > 0 && d.dbm > 0 ? d.bc + d.dbm : null;
  const total = base && surf ? base + surf : null;
  const mix = d.va > 0 && d.vbe > 0 && d.va + d.vbe < 100 ? mixFatigueFactor(d.va, d.vbe) : null;
  const modulus =
    ['VG10', 'VG30', 'VG40'].includes(d.binder) && d.temp >= 20 && d.temp <= 40
      ? bituminousModulus(d.binder, d.temp)
      : null;
  const checks = [];
  if (traffic) {
    const reliability = traffic.reliability;
    const n = traffic.result.msa * 1e6;
    function add(id, name, ref, limit, raw) {
      const actual = microstrain(raw);
      checks.push({ id, name, ref, limit, actual, pass: actual == null ? null : actual <= limit });
    }
    const rut = (count) => subgradeRuttingLife(0, reliability, count).allowableStrain * 1e6;
    if (construction && gsb > 0)
      add('build', 'GSB construction', 'Cl. 7.2.2', rut(construction.repetitions), d.build);
    if (modulus && mix) {
      const fat = bituminousFatigueLife({
        tensileStrain: 0,
        modulusMPa: modulus,
        airVoidsPercent: d.va,
        effectiveBinderPercent: d.vbe,
        reliability,
        designAxles: n,
      });
      add(
        'horizontal',
        'Bituminous fatigue',
        reliability === 90 ? 'Eq. 3.4' : 'Eq. 3.3',
        fat.allowableStrain * 1e6,
        d.horizontal,
      );
    }
    add('vertical', 'Subgrade rutting', reliability === 90 ? 'Eq. 3.2' : 'Eq. 3.1', rut(n), d.vertical);
    if (d.kind === 'long') {
      add(
        'horizontal',
        'Endurance · tension',
        'Cl. 10',
        d.snow === 'yes' ? LONG_LIFE.bituminousMicro.other : LONG_LIFE.bituminousMicro.plains,
        d.horizontal,
      );
      add('vertical', 'Endurance · compression', 'Cl. 10', LONG_LIFE.subgradeMicro, d.vertical);
    }
  }
  return { road, soil, traffic, construction, gsb, wmm, base, surf, total, mix, modulus, checks };
}

export function strainTable(checks, compact = false) {
  if (!checks.length) return null;
  const cell = (name, v) => h('td', { 'data-value': name }, v == null ? '—' : v.toFixed(1));
  return h(
    'section',
    { class: 'strain-block' + (compact ? ' compact' : '') },
    h('div', { class: 'strain-heading' }, h('strong', {}, 'Strain checks'), h('span', {}, 'µε')),
    h(
      'table',
      { 'aria-label': 'Allowable and actual strains in microstrain' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          ['Check', 'Allowable', 'Actual', compact ? '' : 'Status'].map((t) => h('th', {}, t)),
        ),
      ),
      h(
        'tbody',
        {},
        checks.map((c) => {
          const status = c.pass == null ? 'Pending' : c.pass ? 'Pass' : 'Fail';
          return h(
            'tr',
            { 'data-status': status },
            h('td', {}, c.name, compact ? null : h('small', {}, c.ref)),
            cell('allowable', c.limit),
            cell('actual', c.actual),
            h(
              'td',
              {},
              h(
                'span',
                { class: 'strain-flag', title: status, 'aria-label': status },
                compact ? (c.pass == null ? '·' : c.pass ? '✓' : '!') : status,
              ),
            ),
          );
        }),
      ),
    ),
  );
}

export function layerView(d, v) {
  const layers = [
    ['BC', 'bc', d.bc],
    ['DBM', 'dbm', d.dbm],
    ['WMM', 'wmm', v.wmm],
    ['GSB', 'gsb', v.gsb],
  ];
  const sum = layers.reduce((n, [, , t]) => n + (t > 0 ? t : 0), 0);
  return h(
    'section',
    { class: 'layer-view' },
    h(
      'div',
      { class: 'layer-title' },
      h('strong', {}, 'Trial section'),
      h('b', {}, v.total ? mm(v.total) : 'In progress'),
    ),
    h(
      'div',
      { class: 'cross-profile' },
      h(
        'div',
        { class: 'profile-block', 'aria-hidden': 'true' },
        layers.map(([, k, t]) =>
          h('div', {
            class: 'profile-course material-' + k + (t > 0 ? '' : ' blank'),
            style: { flexGrow: t > 0 ? String((t / sum) * 100) : '0' },
          }),
        ),
        h('div', { class: 'profile-soil material-soil' }),
      ),
      h(
        'dl',
        {},
        [...layers, ['Subgrade', 'soil', d.depth]].map(([name, k, t]) =>
          h('div', {}, h('dt', {}, h('i', { class: 'material-' + k }), name), h('dd', {}, mm(t))),
        ),
      ),
    ),
    v.surf || v.base
      ? h(
          'div',
          { class: 'profile-totals' },
          v.surf ? h('span', {}, 'Bituminous ' + mm(v.surf)) : null,
          v.base ? h('span', {}, 'Granular ' + mm(v.base)) : null,
        )
      : null,
  );
}

export function summaryContent(d, v) {
  const { road, soil, traffic, construction, gsb, base, mix, modulus, checks } = v;
  const computed = (n, v) => label(n, v, 'computed');
  const input = (n, v, suffix = '') => (v != null && v !== '' ? label(n, v + suffix) : null);
  const known = d.known === 'yes';
  const selected = [
    road?.label,
    d.kind === 'long' ? 'Long-life pavement' : d.kind === 'regular' ? 'Regular pavement' : null,
  ].filter(Boolean);
  return [
    h('div', { class: 'sum-top' }, h('h3', {}, 'Design summary'), h('span', {}, 'IRC:37-2018')),
    h(
      'div',
      { class: 'sum-project' },
      d.name?.trim() ? h('strong', {}, d.name.trim()) : null,
      h('div', {}, selected.join(' · ') || 'Flexible pavement'),
    ),
    layerView(d, v),
    h(
      'div',
      { class: 'sum-metrics' },
      [
        ['Effective CBR', soil ? percent(soil.cbr) : '—'],
        ['Subgrade Mᵣ', soil ? mpa(soil.value) : '—'],
        ...(traffic
          ? [
              ['Traffic', fmt(traffic.result.msa, 3) + ' msa'],
              ['Reliability', percent(traffic.reliability)],
            ]
          : []),
      ].map(([name, value]) => h('div', {}, h('span', {}, name), h('b', {}, value))),
    ),
    d.step === 7 || d.step === 6.5 || d.step === 4.5 ? null : strainTable(checks, true),
    h(
      'div',
      { class: 'sum-history', 'data-current': d.step },
      band(
        'Bituminous mix',
        input('Air voids', d.va, '%'),
        input('Effective binder', d.vbe, '%'),
        input('DBM grade', d.binder),
        input('Temperature', d.temp, ' °C'),
        modulus ? computed('Mix modulus', mpa(modulus)) : null,
        mix ? computed('Fatigue factor C', fmt(mix.C, 3)) : null,
      ),
      band(
        'Road traffic',
        known ? label('Source', 'Known traffic') : null,
        !known && layout(d) ? label('Carriageway', layout(d).label) : null,
        !known ? input('Opening count', d.cvpd, ' CVPD') : null,
        !known && layout(d)?.directional ? input('Direction', d.split, '%') : null,
        !known ? input('Period', d.life, ' yr') : null,
        !known ? input('Growth', d.growth, '%') : null,
        !known && traffic ? computed('Growth used', percent(traffic.growthRatePercent)) : null,
        !known && layout(d) ? computed('Lane factor', fmt(layout(d).value)) : null,
        !known ? input('VDF', d.vdf) : null,
      ),
      band(
        'Granular layers',
        d.drain ? label('GSB', d.drain === 'single' ? 'Combined' : 'Separate') : null,
        d.drain === 'separate' ? input('Drainage', d.drainage, ' mm') : null,
        d.drain === 'separate' ? input('Filter', d.filter, ' mm') : null,
        soil && gsb > 0 ? computed('GSB modulus', mpa(granularModulus(gsb, soil.value))) : null,
        soil && base ? computed('Granular modulus', mpa(granularModulus(base, soil.value))) : null,
      ),
      band(
        'Construction',
        input('Dumper passes', d.trips),
        input('Stretch', d.length, ' m'),
        input('WMM', d.wmm, ' mm'),
        input('Front axle', d.front, ' kN'),
        input('Rear tandem', d.rear, ' kN'),
        d.rear > 0 && d.axles === 2 ? computed('Per rear axle', fmt(d.rear / 2) + ' kN') : null,
        construction ? computed('Dumper VDF', fmt(construction.vdf, 3)) : null,
        construction ? computed('Standard axles', fmt(construction.computed, 1)) : null,
        construction ? computed('Design repetitions', fmt(construction.repetitions, 1)) : null,
      ),
      band(
        'Foundation',
        input('Prepared CBR', d.top, '%'),
        d.same === 'no' ? input('Embankment CBR', d.bottom, '%') : null,
        d.same === 'no' ? input('DispZ', d.disp, ' mm') : null,
        soil?.equivalent ? computed('Equivalent Mᵣ', mpa(soil.equivalent)) : null,
      ),
    ),
  ];
}

// Read the applied values for the result panel. The input draft can differ
// after an advanced edit, a catalogue selection, or a thickness search.
export function appliedPanel(state, traffic) {
  const { result, construction: c, materials: m, project, mix, traffic: t } = state;
  const layer = (id) => result.slots.find((l) => l.slotId === id)?.thicknessMm;
  const bc = layer('BC'),
    dbm = layer('DBM'),
    wmm = layer('BASE'),
    gsb = layer('SUB_BASE');
  const soil = m.layeredSubgrade;
  const d = {
    name: project.name,
    road: project.roadCategory,
    kind: result.checks.some((x) => x.kind === 'endurance') ? 'long' : 'regular',
    bc,
    dbm,
    wmm: c.constructionWmm ?? wmm,
    trialWmm: wmm,
    gsb,
    top: soil?.enabled ? soil.borrowCBR : m.subgradeCBR,
    depth: soil?.enabled ? soil.borrowMm + (soil.lowerMm ?? 0) : 500,
    same: soil?.enabled ? 'no' : 'yes',
    bottom: soil?.embankmentCBR,
    disp: soil?.iitpaveDeflectionMm,
    drain: c.drainageMode,
    drainage: c.drainageMm,
    filter: c.filterMm,
    trips: c.subBaseTrips,
    front: c.frontKN,
    rear: c.rearTandemKN,
    axles: 2,
    length: c.stretchM,
    known: traffic.result.direct ? 'yes' : 'no',
    lane: t.laneDistributionId,
    cvpd: traffic.twoWayAtCompletion,
    life: t.designLifeYears,
    growth: t.growthRatePercent,
    vdf: traffic.vdf,
    split: t.directionalSplitPercent,
    va: mix.airVoidsPercent,
    vbe: mix.effectiveBinderPercent,
    binder: m.binderGrade,
    temp: m.pavementTemperatureC,
  };
  if (d.drainage + d.filter !== gsb) d.filter = d.drainage = null;
  const v = {
    road: traffic.category,
    traffic: { ...traffic, reliability: result.reliability },
    soil: { cbr: m.subgradeCBR, value: result.layers.at(-1).E },
    gsb,
    wmm,
    base: wmm + gsb,
    surf: bc + dbm,
    total: result.totalThicknessMm,
    modulus: result.layers[0].E,
    mix: mixFatigueFactor(d.va, d.vbe),
    construction: subBaseConstructionTraffic(c),
    checks: [],
  };
  return h('aside', { class: 'summary-panel', 'aria-label': 'Design summary' }, summaryContent(d, v));
}
