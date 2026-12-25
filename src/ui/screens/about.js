import { h, card } from '../dom.js';

export default function renderAbout() {
  return h(
    'div',
    { class: 'card-stack' },
    h(
      'section',
      { class: 'card about-hero' },
      h(
        'span',
        { class: 'about-logo' },
        h('img', { src: 'assets/iitm-logo.png', alt: 'IIT Madras logo', width: 150, height: 148 })
      ),
      h('span', { class: 'about-role' }, 'Created by'),
      h('h2', { class: 'about-name' }, 'Navin Kumar P R'),
      h('p', {}, 'Transportation Engineering'),
      h('p', {}, 'M.Tech. in Civil Engineering, IIT Madras'),
      h('p', {}, 'Roll number: CE23M080')
    ),
    card(
      'Educational use disclaimer',
      h('p', {}, 'Navin Kumar P R created this independent learning tool for educational purposes only. References to IIT Madras and the Indian Roads Congress (IRC) do not imply endorsement or approval.'),
      h('p', {}, 'Examples, calculations and reports may contain errors or reflect outdated standards. They do not constitute professional engineering advice or a certified design. Do not rely on them for tendering, construction, approvals or safety decisions.'),
      h('p', {}, 'For any real project, engage a qualified pavement engineer to independently verify site conditions, input data, assumptions and results against current standards and applicable requirements. Obtain all required approvals.'),
      h('p', {}, 'To the extent permitted by applicable law, the author provides this tool as is, without warranties of accuracy, completeness or fitness for a particular purpose, and disclaims liability for loss or damage arising from its use. Nothing here limits rights or liabilities that the law does not allow to be excluded.')
    )
  );
}
