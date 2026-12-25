import { h, button, card } from '../dom.js';
import { trashItems, resolveTrash, purgeExpired } from '../../store/sync.js';

const labels = { examples: 'Worked example', projects: 'Project', trials: 'Design' };

export default function renderTrash(app) {
  purgeExpired();
  const items = trashItems();
  function act(selection, restore = false) {
    if (!restore && !window.confirm('Permanently delete ' +
      (selection === items ? 'all items in Trash' : selection[0].name) + '? This cannot be undone.')) return;
    resolveTrash(selection, restore);
    app.render();
  }
  return h('div', {class: 'card-stack'},
    card('Trash', h('p', {}, 'Items expire after 30 days. Cleanup runs while the app is open or when you next open it.'),
      items.length ? button('Empty Trash', () => act(items), {kind:'ghost danger'}) : h('p', {}, 'Trash is empty.')),
    items.map(item => card(item.name,
      h('p', {class:'project-meta'}, labels[item.collection] + ' · Expires ' +
        new Date(item.expires).toLocaleString('en-IN', {dateStyle:'medium', timeStyle:'short'})),
      h('div', {class:'trial-actions two'},
        button('Restore', () => act([item], true), {kind:'secondary'}),
        button('Delete forever', () => act([item]), {kind:'ghost danger'})))));
}
