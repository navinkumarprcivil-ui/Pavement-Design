import { h, button } from '../dom.js';
import { moveToTrash } from '../../store/sync.js';
import { visibleExamples } from '../examples.js';

/** The home page glyph each kind of design is drawn with. */
const GLYPH = { flexible: 'flexible', rigid: 'rigid', rural: 'rural', ruralRigid: 'rigid', overlay: 'overlay' };

export default function renderExamples(app) {
  const examples = visibleExamples();
  function discard(items) {
    const label = items === examples ? 'all worked examples' : items[0].projectName;
    if (!window.confirm('Move ' + label + ' to Trash for 30 days?')) return;
    for (const item of items) moveToTrash('examples', item.id, item.projectName);
    app.render();
  }
  return h(
    'div',
    { class: 'card-stack example-list' },
    examples.length ? button('Delete all examples', () => discard(examples), {kind:'ghost danger'})
      : h('p', {}, 'No worked examples. Check Trash to restore recently deleted examples.'),
    examples.map((example) =>
      h(
        'section',
        { class: 'card example-card' },
        h(
          'div',
          { class: 'example-head' },
          h('span', { class: `choice-glyph ${GLYPH[example.type]}`, 'aria-hidden': 'true' }, h('span'), h('span'), h('span')),
          h('div', { class: 'example-titles' }, h('h2', { class: 'section-title' }, example.projectName), h('span', { class: 'example-source' }, example.title)),
          h('button', {
            type: 'button', class: 'example-remove',
            title: 'Move to Trash', 'aria-label': 'Move ' + example.projectName + ' to Trash',
            onclick: () => discard([example])
          }, '×')
        ),
        h('small', { class: 'example-source' }, example.source),
        h('ul', { class: 'example-data' }, example.data.map((line) => h('li', {}, line))),
        h('div', { class: 'example-actions' }, button('Open the design', () => app.openExample(example)))
      )
    )
  );
}
