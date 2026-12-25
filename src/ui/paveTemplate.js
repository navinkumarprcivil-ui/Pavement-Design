import { columns, targets, parseOutput } from './paveReadings.js';
import { h, button } from './dom.js';
import { copyButton } from './iitpaveTables.js';

const table = (headers, rows) =>
  h(
    'div',
    { class: 'table-scroll' },
    h(
      'table',
      { class: 'pave-grid' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          headers.map((v) => h('th', {}, v)),
        ),
      ),
      h(
        'tbody',
        {},
        rows.map((row) =>
          h(
            'tr',
            {},
            row.map((v) => h('td', {}, v)),
          ),
        ),
      ),
    ),
  );

export function outputMap(c) {
  const points = targets(c);
  const cols = columns.filter((name) => points.some((p) => p.names.includes(name)));
  const rows = points.map((p) => [
    p.z + (p.lower ? 'L' : ''),
    p.r,
    ...cols.map((name) => (p.names.includes(name) ? h('mark', {}, name) : '—')),
  ]);
  return h(
    'section',
    { class: 'pave-output' },
    h('h4', {}, 'Output locations', h('span', {}, 'Annex I')),
    table(['Z (mm)', 'R (mm)', ...cols], rows),
  );
}

export function paveTemplate(c, onUse) {
  const variable = c.wheelLoadN == null;
  const datum = (name, value) => h('div', {}, h('span', {}, name), h('strong', {}, value));
  return h(
    'section',
    { class: 'pave-template' },
    h('div', { class: 'pave-head' }, h('strong', {}, 'IITPAVE inputs'), copyButton(c)),
    h(
      'div',
      { class: 'pave-data' },
      datum('Layers', c.layers.length),
      datum('Wheel load', variable ? 'By axle' : c.wheelLoadN.toLocaleString('en-IN') + ' N'),
      datum('Pressure', c.tyrePressureMPa + ' MPa'),
      datum('Wheel set', c.dualSpacingMm ? '2 · Dual' : '1 · Single'),
    ),
    table(
      ['Layer', 'E (MPa)', 'Poisson’s ratio', 'Thickness (mm)'],
      c.layers.map((l, i) => [i + 1, l.E.toFixed(2), l.nu.toFixed(2), l.h ?? 'Blank']),
    ),
    h(
      'div',
      { class: 'pave-coordinates' },
      h(
        'section',
        {},
        h('h4', {}, 'Analysis points', h('span', {}, c.points.length)),
        table(
          ['#', 'Z (mm)', 'R (mm)'],
          c.points.map((p, i) => [i + 1, p.z, p.r]),
        ),
      ),
      outputMap(c),
    ),
    pasteGuide(c, onUse),
  );
}
function pasteGuide(c, onUse) {
  const result = h('div', { class: 'pave-matches', 'aria-live': 'polite' });
  const input = h('textarea', {
    'aria-label': 'Paste IITPAVE output',
    rows: 4,
    placeholder: 'Z    R    SigmaZ    SigmaT    SigmaR    TaoRZ    DispZ    epZ    epT    epR',
    oninput: () => {
      result.replaceChildren();
      if (!input.value.trim()) return;
      try {
        const { matches, best } = parseOutput(c, input.value);
        const winners = Object.values(best);
        const cols = columns.filter((name) => matches.some((m) => m.names.includes(name)));
        result.append(
          table(
            ['Z', 'R', ...cols],
            matches.map((m) => [
              m.z + (m.lower ? 'L' : ''),
              m.r,
              ...cols.map((name) => {
                const value = m.values[columns.indexOf(name)];
                return winners.some((w) => w.row === m && w.name === name) ? h('mark', {}, value) : value;
              }),
            ]),
          ),
        );
        result.append(h('small', {}, 'Coordinates matched · verify loads and layers'));
        if (onUse) result.append(button('Use highlighted values', () => onUse(best), { kind: 'secondary' }));
      } catch (e) {
        result.textContent = e.message;
      }
    },
  });
  return h('details', { class: 'paste-run' }, h('summary', {}, 'Paste IITPAVE output'), input, result);
}
