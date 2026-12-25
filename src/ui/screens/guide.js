import { h, button, textField, numberField, selectField, segmented } from '../dom.js';
import { microstrain, readStrain } from '../paveReadings.js';
import { paveTemplate } from '../paveTemplate.js';
import { effectiveSubgradeCase, iitpaveCases, sectionKey } from '../iitpave.js';
import { subBaseCheck, gsbReview } from '../../engine/flexibleDesign.js';
import { subgradeWarning } from '../project.js';
import {
  foundation,
  roads,
  lanes,
  layout,
  loads,
  trafficFor,
  trafficIssue,
  grades,
  trialState,
  trafficState,
  updateDraft,
  gsbThickness,
} from '../guided.js';
import { flexibleResult } from '../flexibleProject.js';
import { snapshot, summaryContent, strainTable } from '../designSummary.js';

const steps = [
  [0, 'Project', 'Project details'],
  [1, 'Soil', 'Subgrade'],
  [1.5, 'DispZ', 'Foundation deflection'],
  [2, 'Loads', 'Construction traffic'],
  [3, 'GSB', 'Granular sub-base'],
  [4, 'Traffic', 'Design traffic'],
  [4.5, 'GSB check', 'Construction strain'],
  [5, 'Mix', 'Bituminous mix'],
  [6, 'Layers', 'Trial thicknesses'],
  [6.5, 'Strains', 'Pavement strains'],
  [7, 'Review', 'Design review'],
];
const options = (list) => list.map((x) => [x.id, x.label]);
const yesNo = [
  ['yes', 'Yes'],
  ['no', 'No'],
];
const smallButton = (label, onclick) =>
  h('button', { type: 'button', class: 'quiet-button', onclick }, label);
const annotation = (text, ref) =>
  h(
    'div',
    { class: 'field-rule' },
    text ? h('span', {}, text) : null,
    ref ? h('span', { class: 'rule-ref' }, ref) : null,
  );
const row = (title, value) =>
  h('div', { class: 'review-pair' }, h('span', {}, title), h('strong', {}, value));

export default function guide(app) {
  const s = app.state;
  if (!s.guide || !steps.some(([n]) => n === s.guide.step)) s.guide = { name: s.project.name, step: 0 };
  const d = s.guide;
  d.gsb = gsbThickness(d);
  const route = steps.filter(([n]) => n !== 1.5 || d.same === 'no');
  if (!route.some(([n]) => n === d.step)) d.step = 1;
  const i = d.step,
    index = route.findIndex(([n]) => n === i);
  const fields = [],
    rules = [];
  const live = h('div', { class: 'design-live', 'aria-live': 'polite' });

  const summary = h('aside', { class: 'summary-panel', 'aria-label': 'Design summary' });
  const go = (step) => {
    d.step = step;
    app.persist();
    app.go('guide');
  };
  const group = (title, ref) =>
    fields.push(h('div', { class: 'guide-group' }, h('h3', {}, title), ref ? h('small', {}, ref) : null));
  let attempted = false;
  function edit(k, v, rebuild = false) {
    updateDraft(d, k, v);
    if (
      ['road', 'known', 'msa', 'growth', 'life', 'split', 'cvpd', 'vdf', 'lane', 'snow'].includes(k) &&
      d.binder &&
      !grades(s, d).includes(d.binder)
    )
      updateDraft(d, 'binder', null);
    app.persist();
    if (rebuild) app.render();
    else show();
  }
  function field(k, node, test, tip, ref, wide = false) {
    node.dataset.field = k;
    if (wide) node.classList.add('wide');
    const hint = annotation(tip, ref);
    hint.id = 'guide-' + k + '-hint';
    if (tip || ref) node.append(hint);
    const target = node.querySelector('input,select,[role=radiogroup]');
    if (tip || ref) target?.setAttribute('aria-describedby', hint.id);
    const message = h('span', { class: 'inline-error' });
    node.append(message);
    rules.push(() => {
      const issue = test();
      const showError = issue && (attempted || (d[k] != null && d[k] !== ''));
      node.classList.toggle('invalid', !!showError);
      target?.setAttribute('aria-invalid', String(!!showError));
      message.textContent = showError ? issue : '';
      return issue ? node : null;
    });
    fields.push(node);
  }
  function choose(k, label, values = yesNo, tip = '', ref = '', list = false) {
    const valid = () => values.some(([v]) => v === d[k]);
    const opts = values.map(([value, label]) => ({ value, label }));
    const attrs = { label, value: valid() ? d[k] : '', options: opts, onChange: (v) => edit(k, v, true) };
    field(
      k,
      list
        ? selectField({ ...attrs, options: [{ value: '', label: 'Select…' }, ...opts] })
        : segmented(attrs),
      () => (valid() ? '' : 'Select an option'),
      tip,
      ref,
      !list,
    );
  }
  function num(k, label, unit, sample, tip = '', ref = '', limits = {}) {
    const { min = 0, max = Infinity, whole = false, optional = false } = limits;
    const test = () => {
      const n = d[k];
      if (n == null && optional) return '';
      if (n == null || !Number.isFinite(n)) return 'Enter a value';
      if (whole && !Number.isInteger(n)) return 'Use a whole number';
      if (min === max && n !== min) return 'This model uses ' + min + ' ' + unit;
      if (n < min || (n === 0 && min === 0 && !limits.zero))
        return min === 0 ? 'Use a positive value' : 'Minimum ' + min + ' ' + unit;
      if (n > max) return 'Maximum ' + max + ' ' + unit;
      return limits.check?.(n) || '';
    };
    field(
      k,
      numberField({
        label,
        value: d[k],
        suffix: unit,
        min,
        max: Number.isFinite(max) ? max : null,
        placeholder: String(sample),
        step: whole ? 1 : 'any',
        onInput: (v) => edit(k, v),
      }),
      test,
      tip,
      ref,
    );
  }
  const unitKey = i === 4.5 ? 'buildUnits' : 'serviceUnits';
  function strainUnits() {
    fields.push(
      h(
        'div',
        { class: 'guide-group' },
        h('h3', {}, 'IITPAVE readings'),
        segmented({
          options: [
            { value: 'raw', label: 'Strain' },
            { value: 'micro', label: 'µε' },
          ],
          value: d[unitKey] || 'raw',
          onChange: (v) => edit(unitKey, v, true),
        }),
      ),
    );
  }
  function strain(k, label, example, ref) {
    const micro = d[unitKey] === 'micro',
      factor = micro ? 1e6 : 1;
    const shown = d[k] == null ? '' : String(Number((d[k] * factor).toPrecision(10)));
    const node = textField({
      label,
      value: shown,
      onInput: (raw) => {
        const n = readStrain(raw);
        edit(k, Number.isFinite(n) ? n / factor : null);
      },
    });
    const input = node.querySelector('input');
    input.placeholder = micro ? (Number(example) * 1e6).toFixed(1) : example;
    input.autocomplete = 'off';
    field(
      k,
      node,
      () =>
        microstrain(d[k]) != null
          ? ''
          : micro
            ? 'Enter a non-zero value in µε'
            : 'Use strain such as ' + example + ' or switch to µε',
      micro ? 'Microstrain · ±' : 'Decimal or E notation · ±',
      ref,
    );
  }
  function template(c) {
    fields.push(
      paveTemplate(c, (best) => {
        if (i === 1.5) updateDraft(d, 'disp', Math.abs(best.disp.value));
        else if (i === 4.5) updateDraft(d, 'build', best.vertical.value);
        else {
          updateDraft(d, 'horizontal', best.horizontal.value);
          updateDraft(d, 'vertical', best.vertical.value);
        }
        app.persist();
        app.render();
      }),
    );
  }
  let issue = () => '',
    reminders = () => [],
    trial = null;
  if (i === 0) {
    const name = textField({ label: 'Project name', value: d.name, onInput: (v) => edit('name', v) });
    name.querySelector('input').placeholder = 'Project or road section';
    name.dataset.field = 'name';
    name.classList.add('wide');
    fields.push(name);
    choose('road', 'Road category', options(roads), '', '', true);
    fields.at(-1).classList.add('wide');
    choose(
      'kind',
      'Pavement type',
      [
        ['regular', 'Regular'],
        ['long', 'Long-life'],
      ],
      '',
      'Cl. 4.3.1 & 10',
    );
    if (d.road && d.kind)
      fields.push(
        row(
          d.kind === 'long' ? 'Design basis' : 'Reference period · Cl. 4.3.1',
          d.kind === 'long'
            ? 'Endurance limits'
            : roads.find((r) => r.id === d.road)?.designPeriodYears + ' years',
        ),
      );
  } else if (i === 1) {
    num('top', 'Prepared soil CBR', '%', 10, 'Mᵣ ≤ 100 MPa', 'Cl. 6.2 & 6.4.2');
    num('depth', 'Prepared thickness', 'mm', 500, 'One layer · 500 mm', 'Cl. 6.1 & 6.4.1', {
      min: 500,
      max: 500,
    });
    choose('same', 'Same CBR in the embankment?');
    if (d.same === 'no') num('bottom', 'Embankment CBR', '%', 8, 'Underlying soil', 'Cl. 6.4.1');
  } else if (i === 1.5) {
    template(effectiveSubgradeCase(foundation(d)));
    num('disp', 'Surface deflection · DispZ', 'mm', 1.41, 'Z = 0, R = 0', 'Eq. 6.3');
  } else if (i === 2) {
    group('Haul section', '≥ 10,000 design repetitions · Cl. 7.2.2(v)');
    num('trips', 'Loaded dumper passes', '', 200, 'Total over the stretch', '', { whole: true });
    num('length', 'Single-lane stretch', 'm', 2000);
    num('wmm', 'WMM over GSB', 'mm', 200, '≥ 150 mm', 'Cl. 8.1', { min: 150 });
    group('Dumper loads', 'Annex II');
    num('front', 'Front axle', 'kN', 80);
    num('rear', 'Rear tandem · total', 'kN', 240);
    num('axles', 'Rear axle count', '', 2, 'Tandem model · 2', 'Annex II', { min: 2, max: 2, whole: true });
  } else if (i === 3) {
    choose('drain', 'Drainage and filter', [
      ['single', 'Combined layer'],
      ['separate', 'Separate layers'],
    ]);
    if (d.drain === 'single') {
      num('single', 'Combined GSB', 'mm', 200, '≥ 150 mm · Grade V or VI', 'Cl. 7.2.1 & 7.2.2(ii)', {
        min: 150,
      });
      fields.at(-1).classList.add('wide');
    } else if (d.drain === 'separate') {
      num('drainage', 'Drainage layer', 'mm', 100, '≥ 100 mm', 'Cl. 7.2.2(i)', { min: 100 });
      num('filter', 'Filter layer', 'mm', 100, '≥ 100 mm', 'Cl. 7.2.2(i)', { min: 100 });
    }
    reminders = () => [gsbReview(d.drain, d.gsb)];
  } else if (i === 4) {
    choose('known', 'Design traffic', [
      ['yes', 'Known msa'],
      ['no', 'Calculate'],
    ]);
    if (d.known === 'yes') {
      num('msa', 'Cumulative design traffic', 'msa', 80, 'IRC:37 from 2 msa', 'Cl. 2.1');
      fields.at(-1).classList.add('wide');
    } else if (d.known === 'no') {
      choose('lane', 'Carriageway', options(lanes), '', 'Cl. 4.5.1', true);
      num('cvpd', 'Two-way traffic at opening', 'CVPD', 5000, 'Commercial vehicles', 'Cl. 4.6.1');
      if (layout(d)?.directional)
        num('split', 'Busier direction share', '%', 50, '50–100%', 'Cl. 4.5.1', { min: 50, max: 100 });
      num('growth', 'Annual growth', '%', 6, '5% floor applied', 'Cl. 4.2.2', { zero: true });
      const years = roads.find((r) => r.id === d.road)?.designPeriodYears;
      num('life', 'Design period', 'yr', years, 'Reference · ' + years + ' years', 'Cl. 4.3.1', {
        min: 1,
        whole: true,
      });
      num('vdf', 'Vehicle damage factor', '', 5.2, 'Survey VDF', 'Cl. 4.4');
    }
    issue = (v) =>
      v.traffic && !v.traffic.routeChoice
        ? trafficIssue(s, d) ||
          (d.known === 'no' ? subgradeWarning({ materials: { subgradeCBR: v.soil.cbr } }, d.cvpd) : '')
        : '';
    reminders = (v) => [
      ...(v.traffic?.warnings || []),
      v.traffic?.routeChoice ? 'Below 2 msa · IRC:SP:72 route available · Cl. 2.1' : '',
      d.known === 'yes' && v.traffic ? subgradeWarning({ materials: { subgradeCBR: v.soil.cbr } }, null) : '',
      d.known === 'yes' && d.kind === 'regular' && (d.msa > 300 || d.road === 'expressway')
        ? 'Cl. 4.3.1 · Verify a design period of at least 30 years.'
        : '',
    ];
  } else if (i === 4.5) {
    const v = snapshot(s, d);
    const a = subBaseCheck(d.gsb, v.soil.value, v.traffic.reliability, loads(d));
    template({ id: 'construction', title: 'GSB over subgrade', ...a.analysis });
    strainUnits();
    strain('build', 'Subgrade compression · epZ (L)', '0.1945E-02', 'Cl. 7.2.2(vi)');
    issue = (v) =>
      v.checks.find((c) => c.id === 'build')?.pass === false
        ? 'GSB strain exceeds the limit · Revise thickness · Cl. 7.2.2(vi)'
        : '';
  } else if (i === 5) {
    num('va', 'Air voids · Va', '%', 3.5, 'Target 3.5% / 3% rich bottom', 'Cl. 9.2', { max: 100 });
    num('vbe', 'Effective binder · Vbe', '%', 10.6, 'By volume', 'Cl. 3.6.2', { max: 100 });
    choose('snow', 'Climate', [
      ['no', 'Normal'],
      ['yes', 'Snow or frost'],
    ]);
    if (d.snow) {
      const permitted = grades(s, d);
      choose(
        'binder',
        'DBM binder',
        permitted.map((g) => [g, g]),
        permitted.join(' / '),
        'Cl. 9.1 · Table 9.1',
        true,
      );
    }
    num(
      'temp',
      'Pavement temperature',
      '°C',
      d.snow === 'yes' ? 20 : 35,
      '20–40 °C · table range',
      'Table 9.2',
      { min: 20, max: 40 },
    );
    issue = () => (d.va + d.vbe >= 100 ? 'Va + Vbe must leave room for aggregate (< 100% by volume).' : '');
  } else if (i === 6) {
    group('Bituminous courses', 'MoRTH · Section 500');
    num('bc', 'BC surface', 'mm', 40, '30–40 mm or 50 mm', 'Table 500-17', {
      min: 30,
      check: (n) => (n > 40 && n !== 50 ? 'Grade 2 · 30–40 mm or Grade 1 · 50 mm' : ''),
    });
    num('dbm', 'DBM total', 'mm', 60, '50–100 mm per lift', 'Table 500-10', { min: 50 });
    group('Granular courses', 'IRC:37-2018');
    num('trialWmm', 'Trial WMM', 'mm', d.wmm, '≥ 150 mm · default ' + d.wmm + ' mm', 'Cl. 8.1', {
      min: 150,
      optional: true,
    });
    fields.push(row('GSB', d.gsb + ' mm'));
    reminders = (v) => [
      v.total && d.snow === 'yes' && v.total < 450 ? 'Frost · 450 mm minimum recommended · Cl. 13.2' : '',
      d.dbm > 100 ? 'DBM · verify individual lift thicknesses · MoRTH Table 500-10' : '',
    ];
  } else if (i === 6.5) {
    const preview = trialState(s, d);
    template(iitpaveCases(flexibleResult(preview), preview).find((c) => c.id === 'standard'));
    strainUnits();
    strain('horizontal', 'BC + DBM tension · epT / epR', '0.2386E-03', 'Cl. 3.6.2');
    strain('vertical', 'Subgrade compression · epZ (L)', '0.3527E-03', 'Cl. 3.6.1');
  } else {
    trial = trialState(s, d);
    trial.iitpave = {
      key: sectionKey(flexibleResult(trial)),
      stresses: {},
      values: {
        construction: microstrain(d.build),
        bituminous: microstrain(d.horizontal),
        subgrade: microstrain(d.vertical),
      },
    };
    const result = flexibleResult(trial);
    fields.push(
      h(
        'div',
        { class: 'review-banner ' + (result.safe ? 'pass' : 'fail') },
        h('strong', {}, result.safe ? 'Strain checks passed' : 'Revision required'),
        h('span', {}, result.totalThicknessMm + ' mm · ' + result.reliability + '% reliability'),
      ),
    );
    fields.push(strainTable(snapshot(s, d).checks));
    reminders = () => [
      ...result.thicknessWarnings,
      ...trafficFor(s, d).warnings,
      subgradeWarning(trial, trial.traffic.presentCVPD),
    ];
    fields.push(
      h(
        'div',
        { class: 'review-actions' },
        smallButton('Revise layers', () => go(6)),
        smallButton('Revise GSB', () => go(3)),
      ),
    );
  }
  const missing = () => rules.map((test) => test()).find(Boolean);
  function show() {
    const v = snapshot(s, d);
    const scroll = summary.scrollTop;
    summary.replaceChildren(...summaryContent(d, v).filter(Boolean));
    summary.scrollTop = scroll;
    const focusChecks =
      i === 4.5
        ? v.checks.filter((c) => c.id === 'build')
        : i === 6.5
          ? v.checks.filter((c) => c.id !== 'build')
          : [];
    const gap = missing();
    const messages = [...reminders(v), gap ? null : issue(v)].filter(Boolean);
    const display = [];
    if (focusChecks.length) display.push(strainTable(focusChecks));
    for (const msg of new Set(messages)) display.push(h('div', { class: 'design-note' }, msg));
    if (i === 4.5) display.push(smallButton('Revise GSB', () => go(3)));
    live.replaceChildren(...display);
  }
  function advance() {
    attempted = true;
    const gap = missing();
    if (gap) {
      gap.querySelector('input,select,button')?.focus({ preventScroll: true });
      gap.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const v = snapshot(s, d);
    if (i === 4 && v.traffic?.routeChoice) {
      if (!window.confirm('Open low-volume traffic options? · Cl. 2.1')) return;
      Object.assign(s, trafficState(s, d), { result: null });
      app.persist();
      app.go('traffic');
      return;
    }
    if (issue(v)) {
      live.scrollIntoView({ block: 'center' });
      return;
    }
    if (trial) {
      if (!window.confirm('Apply this section and its IITPAVE readings to the working design?')) return;
      Object.assign(s, trial);
      s.guide.step = 0;
      s.result = flexibleResult(s);
      app.persist();
      app.go('results');
      return;
    }
    go(route[index + 1][0]);
  }
  show();
  app.setActions(
    button(i ? 'Previous' : 'Home', () => (i ? go(route[index - 1][0]) : app.go('home')), {
      kind: 'secondary',
    }),
    button(trial ? 'Apply design' : i === 6.5 ? 'Review section' : 'Continue', advance),
  );
  const nav = h(
    'nav',
    { class: 'design-path', 'aria-label': 'Design steps' },
    route.map(([n, name, title], j) =>
      h(
        'button',
        {
          type: 'button',
          title,
          'aria-label': title,
          'aria-current': i === n ? 'step' : null,
          disabled: j >= index,
          class: j < index ? 'completed' : i === n ? 'current' : '',
          onclick: () => go(n),
        },
        h('i', {}, j < index ? '✓' : String(j + 1)),
        h('span', {}, name),
      ),
    ),
  );
  requestAnimationFrame(() => {
    const b = nav.querySelector('.current');
    if (b) nav.scrollLeft = b.offsetLeft - nav.offsetLeft - (nav.clientWidth - b.clientWidth) / 2;
  });
  const reset = smallButton('Reset', () => {
    if (window.confirm('Clear all guided answers and readings?')) {
      s.guide = null;
      app.persist();
      app.go('guide');
    }
  });

  return h(
    'div',
    { class: 'guide-shell' },
    nav,
    h(
      'div',
      { class: 'guide-layout' },
      h(
        'div',
        { class: 'guide-main' },
        h(
          'div',
          { class: 'guide-title' },
          h(
            'div',
            {},
            h('span', {}, 'STEP ' + String(index + 1).padStart(2, '0') + ' / ' + route.length),
            h('h2', {}, route[index][2]),
          ),
          i === 0 ? smallButton('Advanced design', () => app.go('traffic')) : null,
        ),
        h('div', { class: 'guide-form' }, fields, live),
        h('div', { class: 'guide-tools' }, h('span', {}, 'IRC:37-2018'), reset),
      ),
      summary,
    ),
  );
}
