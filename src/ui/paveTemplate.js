import { columns as cols, targets, parseOutput } from './paveReadings.js';
import { h } from './dom.js';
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
  const surface = c.id === 'subgrade';
  const stress = ['damage', 'ctbConstruction'].includes(c.id);
  const rows = [];
  for (const p of targets(c)) {
    for (const lower of surface ? [false] : [false, true]) {
      rows.push([
        p.z + (lower ? 'L' : ''),
        p.r,
        ...cols.map((col) => (lower === p.lower && p.names.includes(col) ? h('mark', {}, col) : '·')),
      ]);
    }
  }
  return h(
    'div',
    { class: 'pave-output' },
    h('strong', {}, 'IITPAVE output · read highlighted cells'),
    table(['Z', 'R', ...cols], rows),
    h(
      'p',
      {},
      surface
        ? 'Read DispZ in mm at the surface, Z = R = 0.'
        : 'L denotes the lower layer at an interface. Compare both radial positions. ' +
            (stress
              ? 'Use the largest tensile horizontal stress in MPa.'
              : (c.id === 'construction' ? '' : 'Use the largest tensile epT or epR in the upper layer. ') +
                (['standard', 'construction'].includes(c.id)
                  ? 'Use the most compressive epZ on the subgrade side (L).'
                  : '')),
    ),
  );
}

export function paveTemplate(c) {
  return h(
    'section',
    { class: 'pave-template' },
    h('strong', {}, 'IITPAVE input · ' + c.title),
    h('p', {}, 'No. of layers: ' + c.layers.length),
    table(
      ['Layer', 'Elastic modulus (MPa)', 'Poisson’s ratio', 'Thickness (mm)'],
      c.layers.map((l, i) => [i + 1, l.E.toFixed(2), l.nu.toFixed(2), l.h ?? 'Leave blank']),
    ),
    h(
      'p',
      {},
      'Wheel load: ' +
        (c.wheelLoadN ?? 'see axle classes') +
        ' N · Tyre pressure: ' +
        c.tyrePressureMPa +
        ' MPa',
    ),
    h('p', {}, 'Analysis points: ' + c.points.length),
    table(
      ['Point', 'Depth (mm)', 'Radial distance (mm)'],
      c.points.map((p, i) => [i + 1, p.z, p.r]),
    ),
    h('p', {}, 'Wheel set: ' + (c.dualSpacingMm ? '2 · Dual wheel' : '1 · Single wheel')),
    copyButton(c),
    outputMap(c),
    pasteGuide(c),
  );
}

function pasteGuide(c) {
  const result = h('div', { class: 'pave-output', 'aria-live': 'polite' });
  const input = h('textarea', {
    'aria-label': 'Paste IITPAVE output',
    rows: 4,
    placeholder: 'Paste one IITPAVE run, including Z and R columns…',
    oninput: () => {
      result.replaceChildren();
      if (!input.value.trim()) return;
      try {
        const { matches, best } = parseOutput(c, input.value);
        const winners = Object.values(best);
        result.append(
          table(
            ['Z', 'R', ...cols],
            matches.map((m) => [
              m.z + (m.lower ? 'L' : ''),
              m.r,
              ...m.values.map((v, i) =>
                winners.some((w) => w.row === m && w.name === cols[i]) ? h('mark', {}, v) : v,
              ),
            ]),
          ),
          h(
            'strong',
            {},
            winners.map((w) => w.name + ' = ' + w.row.values[cols.indexOf(w.name)]).join(' · '),
          ),
          h(
            'p',
            {},
            'Check the layer properties and loading against this run. Only coordinates are matched. Enter the highlighted readings below after verification.',
          ),
        );
      } catch (e) {
        result.textContent = e.message;
      }
    },
  });
  return h('details', {}, h('summary', {}, 'Paste output to highlight governing values'), input, result);
}
