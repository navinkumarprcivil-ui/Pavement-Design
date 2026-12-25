import { h, card, button, notice, textField, numberField, selectField } from '../dom.js';
import { microstrain } from '../paveReadings.js';
import { paveTemplate } from '../paveTemplate.js';
import { effectiveSubgradeCase, iitpaveCases, sectionKey } from '../iitpave.js';
import { subBaseCheck } from '../../engine/flexibleDesign.js';
import { subgradeWarning } from '../project.js';
import {
  foundation,
  roads,
  lanes,
  layout,
  loads,
  strength,
  trafficFor,
  trafficIssue,
  grades,
  trialState,
  trafficState,
} from '../guided.js';
import { subBaseConstructionTraffic } from '../../engine/construction.js';
import { bituminousModulus } from '../../engine/materials.js';
import { flexibleResult } from '../flexibleProject.js';
import { TRAFFIC } from '../../data/ircConstants.js';

const titles = [
  'Project and road',
  'Subgrade',
  'Construction traffic',
  'Granular sub-base',
  'Design traffic',
  'Bituminous mix',
  'Trial thicknesses',
  'Review section',
];
const yesNo = [
  ['yes', 'Yes'],
  ['no', 'No'],
];
const options = (list) => list.map((x) => [x.id, x.label]);

export default function guide(app) {
  const s = app.state;
  if (!s.guide || typeof s.guide !== 'object' || !Number.isFinite(s.guide.step))
    s.guide = { name: s.project.name, step: 0 };
  const d = s.guide;
  const i = d.step;
  const fields = [],
    rules = [];
  const sequence = [0, 1, ...(d.same === 'no' ? [1.5] : []), 2, 3, 4, 4.5, 5, 6, 6.5, 7];
  const index = sequence.indexOf(i);
  const title =
    { 1.5: 'IITPAVE · Foundation', 4.5: 'IITPAVE · GSB', 6.5: 'IITPAVE · Full section' }[i] ?? titles[i];
  const output = h('div', { class: 'card-stack', 'aria-live': 'polite' });
  const error = h('div', { role: 'alert' });
  const note = (t) => fields.push(h('p', { class: 'project-meta' }, t));
  const go = (step) => {
    d.step = step;
    app.persist();
    app.go('guide');
  };
  function edit(k, v, rebuild = false) {
    if (d[k] !== v) {
      if (['top', 'bottom', 'depth', 'same'].includes(k)) d.disp = null;
      if (['top', 'bottom', 'depth', 'same', 'disp', 'drain', 'single', 'filter', 'drainage'].includes(k))
        d.build = null;
      if (
        !['name', 'build', 'horizontal', 'vertical', 'length', 'trips', 'front', 'rear', 'axles'].includes(k)
      ) {
        d.horizontal = null;
        d.vertical = null;
      }
    }
    d[k] = v;
    app.persist();
    if (rebuild) app.render();
    else show();
  }
  function choose(k, label, values = yesNo) {
    const valid = () => values.some(([v]) => v === d[k]);
    rules.push(() => !valid() && 'Select an answer for “' + label + '”.');
    fields.push(
      selectField({
        label,
        value: valid() ? d[k] : '',
        options: [['', 'Select…'], ...values].map(([value, label]) => ({ value, label })),
        onChange: (v) => edit(k, v, true),
      }),
    );
  }
  function num(k, label, suffix, min = 0.000001, max = Infinity, whole = false) {
    rules.push(
      () =>
        !(Number.isFinite(d[k]) && d[k] >= min && d[k] <= max && (!whole || Number.isInteger(d[k]))) &&
        label +
          ' — enter ' +
          (whole ? 'a whole number' : 'a value') +
          (min === 0.000001 ? ' above zero' : ' ≥ ' + min) +
          (max === Infinity ? '' : ' and ≤ ' + max) +
          '.',
    );
    fields.push(
      numberField({
        label,
        suffix,
        value: d[k],
        min,
        max: Number.isFinite(max) ? max : null,
        step: whole ? 1 : 'any',
        onInput: (v) => edit(k, v),
      }),
    );
  }
  function strain(k, label, compression) {
    fields.push(
      numberField({
        label,
        value: d[k],
        placeholder: compression ? '-0.3527E-03' : '0.2386E-03',
        onInput: (v) => edit(k, v),
      }),
    );
    rules.push(
      () =>
        !microstrain(d[k], compression) &&
        'Enter ' +
          (compression ? 'negative compressive' : 'positive tensile') +
          ' strain as printed by IITPAVE, not microstrain.',
    );
  }
  let summary = () => '',
    issue = () => '',
    trial;
  if (i === 0) {
    note('BC / DBM / WMM / GSB / Subgrade · IRC:37-2018');
    fields.push(textField({ label: 'Project name', value: d.name, onInput: (v) => edit('name', v) }));
    choose('road', 'Road category', options(roads));
    choose('kind', 'Pavement type', [
      ['regular', 'Regular'],
      ['long', 'Long-life'],
    ]);
    note(
      'Use advanced design for other layer combinations, staged construction or low-volume roads. Temporary diversions are outside this guide.',
    );
    fields.push(button('Advanced design', () => app.go('traffic'), { kind: 'ghost' }));
    if (d.road)
      fields.push(
        button(
          'Reset guide',
          () => {
            if (
              window.confirm('Clear guided answers and readings? The applied design will stay unchanged.')
            ) {
              s.guide = null;
              app.persist();
              app.render();
            }
          },
          { kind: 'ghost danger' },
        ),
      );
    summary = () =>
      'Recommended design period · ' +
      (d.kind === 'long' ? 30 : roads.find((r) => r.id === d.road).designPeriodYears) +
      ' years · Cl. 4.3.1';
  } else if (i === 1) {
    note(
      'Cl. 6.4 · One prepared layer over the embankment. Use advanced design for two prepared sub-layers.',
    );
    num('top', 'Prepared soil CBR', '%', 0.01, 100);
    num('depth', 'Prepared layer thickness (500 mm in this model)', 'mm', 500, 500);
    choose('same', 'Does the embankment have the same CBR?');
    if (d.same === 'no') num('bottom', 'Embankment CBR', '%', 0.01, 100);
    if (d.same === 'no') summary = () => 'Run the two-layer IITPAVE case next.';
    else
      summary = () => {
        const a = strength(d);
        return 'Effective CBR ' + a.cbr.toFixed(2) + '% · Design modulus ' + a.value.toFixed(1) + ' MPa';
      };
  } else if (i === 1.5) {
    fields.push(paveTemplate(effectiveSubgradeCase(foundation(d))));
    num('disp', 'IITPAVE surface displacement · DispZ', 'mm');
    summary = () => {
      const a = strength(d);
      return 'Effective CBR ' + a.cbr.toFixed(2) + '% · Design modulus ' + a.value.toFixed(2) + ' MPa';
    };
  } else if (i === 2) {
    note(
      'Cl. 7.2.2 · Enter total loaded dumper passes over the GSB for this stretch. Length and WMM thickness describe the work, not a multiplier on passes.',
    );
    num('trips', 'Dumper passes', 'passes', 1, Infinity, true);
    num('wmm', 'WMM thickness', 'mm', 150);
    num('length', 'Single-lane stretch', 'm');
    num('front', 'Front axle load', 'kN');
    num('rear', 'Total rear tandem load', 'kN');
    num('axles', 'Rear axles (two-axle tandem model)', 'axles', 2, 2, true);
    summary = () => {
      const a = subBaseConstructionTraffic(loads(d));
      return (
        (d.rear / 2).toFixed(1) +
        ' kN per rear axle · VDF ' +
        a.vdf.toFixed(3) +
        ' · ' +
        Math.ceil(a.repetitions).toLocaleString('en-IN') +
        ' design repetitions (minimum 10,000)'
      );
    };
  } else if (i === 3) {
    choose('drain', 'Drainage and filter arrangement', [
      ['single', 'Combined layer'],
      ['separate', 'Separate layers'],
    ]);
    if (d.drain === 'single') {
      note('Cl. 7.2 · Combined GSB, grading V or VI.');
      num('single', 'Combined GSB thickness', 'mm', 150, 200);
    } else if (d.drain === 'separate') {
      note(
        'Cl. 7.2 · Enter each compacted layer separately. Use a combined layer for totals up to 200 mm in this guide.',
      );
      num('filter', 'Filter layer', 'mm', 100);
      num('drainage', 'Drainage layer', 'mm', 100);
      issue = () => (d.filter + d.drainage <= 200 ? 'Use the combined option at 200 mm or below.' : '');
    }
    summary = () =>
      'GSB ' +
      (d.drain === 'single' ? d.single : d.filter + d.drainage) +
      ' mm · Construction strain check follows traffic selection.';
  } else if (i === 4) {
    choose('known', 'Is the design traffic known?');
    if (d.known === 'yes') num('msa', 'Cumulative design traffic', 'msa');
    if (d.known === 'no') {
      choose('lane', 'Lanes and carriageway', options(lanes));
      if (layout(d)) note('Lane distribution factor · ' + layout(d).value + ' (Cl. 4.5.1)');
      num('cvpd', 'Two-way commercial traffic at opening', 'CVPD');
      if (layout(d)?.directional) num('split', 'Busier direction share', '%', 50, 100);
      num('growth', 'Annual growth', '%', 0, 100);
      note('Minimum growth applied · ' + TRAFFIC.minimumGrowthRate.percent + '% (Cl. 4.2.2)');
      num('life', 'Design period', 'years', 1, Infinity, true);
      num('vdf', 'Vehicle damage factor', 'VDF');
    }
    if (d.known === 'yes') {
      note('Opening traffic is needed for the subgrade check. The design period is recorded in the report.');
      num('cvpd', 'Two-way commercial traffic at opening', 'CVPD');
      num('life', 'Design period', 'years', 1, Infinity, true);
    }
    issue = () =>
      trafficIssue(s, d) || subgradeWarning({ materials: { subgradeCBR: strength(d).cbr } }, d.cvpd) || '';
    summary = () => {
      const a = trafficFor(s, d);
      return [a.result.msa.toFixed(3) + ' msa · ' + a.reliability + '% reliability', ...a.warnings].join(
        ' · ',
      );
    };
  } else if (i === 4.5) {
    const check = (v) => subBaseCheck(d.gsb, strength(d).value, trafficFor(s, d).reliability, loads(d), v);
    fields.push(paveTemplate({ id: 'construction', title: 'GSB over subgrade', ...check().analysis }));
    strain('build', 'GSB only · most compressive epZ (L)', true);
    summary = () => {
      const a = check(-d.build);
      return (
        'Subgrade compression ' +
        a.strainMicro.toFixed(1) +
        ' µε · limit ' +
        a.allowableMicro.toFixed(1) +
        ' µε'
      );
    };
    issue = () =>
      check(-d.build).safe ? '' : 'Construction check failed. Increase GSB thickness and rerun IITPAVE.';
    fields.push(button('Change GSB', () => go(3), { kind: 'ghost' }));
  } else if (i === 5) {
    num('va', 'Air voids by volume', '%', 0.01, 99);
    num('vbe', 'Effective binder by volume', '%', 0.01, 99);
    choose('snow', 'Snow-bound or frost-affected site?');
    if (d.snow)
      choose(
        'binder',
        'DBM binder grade',
        grades(s, d).map((g) => [g, g]),
      );
    num('temp', 'Design pavement temperature', '°C', 20, 40);
    note(
      'Table 9.2 · Intermediate temperatures use linear interpolation. Check the site temperature and mix test results before design.',
    );
    issue = () => (d.va + d.vbe >= 100 ? 'Air and binder volumes must total less than 100%.' : '');
    summary = () => 'Indicative DBM modulus · ' + bituminousModulus(d.binder, d.temp).toFixed(0) + ' MPa';
  } else if (i === 6) {
    num('bc', 'Bituminous concrete', 'mm', 40);
    num('dbm', 'Dense bituminous macadam', 'mm', 50);
    summary = () =>
      'Bituminous thickness ' + (d.bc + d.dbm) + ' mm · Total ' + (d.bc + d.dbm + d.wmm + d.gsb) + ' mm';
  } else if (i === 6.5) {
    const preview = trialState(s, d);
    const standard = iitpaveCases(flexibleResult(preview), preview).find((c) => c.id === 'standard');
    fields.push(paveTemplate(standard));
    note('Enter signed dimensionless strain in decimal or E notation. The app converts it to µε.');
    strain('horizontal', 'Bottom of bituminous layer · maximum tensile epT or epR', false);
    strain('vertical', 'Top of subgrade · most compressive epZ (L)', true);
    summary = () =>
      'Tension ' +
      microstrain(d.horizontal, false).toFixed(1) +
      ' µε · Compression ' +
      microstrain(d.vertical, true).toFixed(1) +
      ' µε';
  } else {
    trial = trialState(s, d);
    trial.iitpave = {
      key: sectionKey(flexibleResult(trial)),
      stresses: {},
      values: {
        construction: microstrain(d.build, true),
        bituminous: microstrain(d.horizontal, false),
        subgrade: microstrain(d.vertical, true),
      },
    };
    const a = flexibleResult(trial);
    note(
      (d.name || 'Trial section') +
        ' · ' +
        a.designTrafficMsa.toFixed(2) +
        ' msa · ' +
        a.reliability +
        '% reliability',
    );
    note('BC ' + d.bc + ' / DBM ' + d.dbm + ' / WMM ' + d.wmm + ' / GSB ' + d.gsb + ' mm');
    note('From your IITPAVE readings · verify units and target rows before applying.');
    for (const c of a.checks)
      fields.push(
        notice(
          c.safe ? 'info' : 'warn',
          c.title,
          (c.safe ? 'Within limit' : 'Revise section') +
            ' · ' +
            c.strainMicro.toFixed(1) +
            ' µε' +
            (c.allowableMicro == null ? '' : ' / ' + c.allowableMicro.toFixed(1) + ' µε allowable'),
        ),
      );
    for (const w of [...a.thicknessWarnings, ...trafficFor(s, d).warnings])
      fields.push(notice('warn', null, w));
    fields.push(button('Revise BC and DBM', () => go(6), { kind: 'ghost' }));
    fields.push(button('Revise GSB', () => go(3), { kind: 'ghost' }));
    note(
      'Apply replaces the working section and previous IITPAVE readings. Saved project copies are unchanged.',
    );
  }
  const gap = () => rules.map((f) => f()).find(Boolean);
  function show() {
    error.replaceChildren();
    output.replaceChildren();
    if (gap()) return;
    const message = summary();
    if (message) output.append(notice('info', null, message));
    if (issue()) output.append(notice('warn', null, issue()));
  }
  function advance() {
    const missing = gap();
    if (!missing && i === 4 && trafficFor(s, d).routeChoice) {
      if (!window.confirm('Use these traffic inputs in the low-volume route selector?')) return;
      Object.assign(s, trafficState(s, d), { result: null });
      app.persist();
      app.go('traffic');
      return;
    }
    if (missing || issue()) {
      error.replaceChildren(notice('danger', null, missing || issue()));
      error.scrollIntoView({ block: 'center' });
      return;
    }
    if (i === 3) d.gsb = d.drain === 'single' ? d.single : d.filter + d.drainage;
    if (trial) {
      if (!window.confirm('Apply this section to the working design and use these IITPAVE readings?')) return;
      Object.assign(s, trial);
      s.guide.step = 0;
      s.result = flexibleResult(s);
      app.persist();
      app.go('iitpave');
      return;
    }
    go(sequence[index + 1]);
  }
  show();
  app.setActions(
    button(i ? 'Previous' : 'Home', () => (i ? go(sequence[index - 1]) : app.go('home')), {
      kind: 'secondary',
    }),
    button(trial ? 'Apply and check' : i === 6.5 ? 'Review section' : 'Continue', advance),
  );
  return h(
    'div',
    { class: 'card-stack guide' },
    h('progress', { max: sequence.length, value: index + 1, 'aria-label': 'Design progress' }),
    card(index + 1 + ' of ' + sequence.length + ' · ' + title, ...fields),
    output,
    error,
  );
}
