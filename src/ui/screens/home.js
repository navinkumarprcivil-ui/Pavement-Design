import { h } from '../dom.js';
import { MODULE_ORDER } from '../modules.js';
import { listProjects } from '../../store/projects.js';
import { listTrials } from '../../store/trials.js';
import { ICONS } from '../drawer.js';

const designs = {
  flexible: [
    'Flexible pavement',
    'Asphalt courses',
    ['#344e61', '#5e798c', '#acc1c6', '#d9b178', '#af7e59'],
    [7, 12, 18, 19, 12],
  ],
  rigid: ['Rigid pavement', 'Concrete slabs', ['#b7c7d0', '#829ba8', '#d9b178', '#af7e59'], [28, 12, 16, 12]],
  overlay: [
    'Overlay design',
    'Pavement rehabilitation',
    ['#137e74', '#536d7c', '#9eaeb1', '#d9b178', '#af7e59'],
    [9, 17, 14, 16, 12],
  ],
};

// A schematic section of each construction type.
function section(type) {
  const [, , colors, heights] = designs[type];
  let top = 45;
  const faces = colors
    .map((color, i) => {
      const y = top;
      top += heights[i];
      return `<path fill="${color}" d="M22 ${y}h136v${heights[i]}H22Z"/>
      <path fill="${color}" d="M158 ${y}l58 -29v${heights[i]}l-58 29Z"/>
      <path fill="url(#grain-${type})" d="M22 ${y}h136v${heights[i]}H22Z"/>
      <path fill="none" stroke="#fff" stroke-opacity=".45" d="M22 ${y}h136l58 -29"/>`;
    })
    .join('');
  const concrete = type === 'rigid';
  return h('span', {
    class: 'home-illustration',
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 240 130" width="220" height="122">
    <defs><pattern id="grain-${type}" width="14" height="9" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="4" r=".9" fill="#fff" opacity=".33"/><circle cx="9" cy="8" r="1" fill="#000" opacity=".1"/>
      <circle cx="13" cy="2" r=".8" fill="#fff" opacity=".2"/></pattern></defs>
    <path fill="#112935" opacity=".10" d="M11 118h156l60 -30H71Z"/>
    ${faces}
    <path fill="#132635" opacity=".24" d="M158 45l58 -29v68l-58 29Z"/>
    <path fill="${concrete ? '#d3dfe3' : type === 'overlay' ? '#289b8a' : '#425968'}" d="M22 45h136l58 -29H80Z"/>
    <path stroke="#fff" opacity=".86" stroke-width="1.8" d="M32 45l58 -29M148 45l58 -29"/>
    <path stroke="${concrete ? '#617a8c' : '#ffe08f'}" stroke-dasharray="10 5" stroke-width="2" d="M90 45l58 -29"/>
    ${concrete ? '<path stroke="#8197a1" fill="none" d="M51 30.5h136M90 45v28"/>' : ''}
    </svg>`,
  });
}

export default function renderHome(app) {
  const draft = app.state.guide;
  const choice = (type) =>
    h(
      'button',
      { type: 'button', class: 'choice-card', onclick: () => app.startModule(type) },
      section(type),
      h(
        'span',
        { class: 'home-choice' },
        h(
          'span',
          { class: 'choice-text' },
          h('span', { class: 'choice-label' }, designs[type][0]),
          h(
            'span',
            { class: 'choice-sub' },
            type === 'flexible' && draft?.step
              ? 'Resume · ' + (draft.name || 'Current design')
              : designs[type][1],
          ),
        ),
        h('span', { 'aria-hidden': 'true' }, '→'),
      ),
    );
  const link = (screen, icon, title, count) =>
    h(
      'button',
      { type: 'button', onclick: () => app.open(screen) },
      h('span', { class: 'drawer-icon', html: icon }),
      title,
      count != null ? h('span', { class: 'drawer-count' }, count) : null,
    );
  return h(
    'div',
    { class: 'home-screen' },
    h('div', { class: 'choice-grid' }, MODULE_ORDER.map(choice)),
    h(
      'div',
      { class: 'home-links' },
      link('projects', ICONS.projects, 'Saved projects', listProjects().length),
      link('trials', ICONS.designs, 'Saved designs', listTrials().length),
      link('examples', ICONS.examples, 'Worked examples'),
    ),
  );
}
