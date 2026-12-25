import { h, card } from '../dom.js';

export default function renderAbout() {
  return h(
    'div',
    { class: 'card-stack' },
    card('IRC Pavement Design',
      h('p', {}, 'Explore flexible pavements, rigid pavements and overlays. Estimate design traffic, check trial sections against IRC criteria and compare thicknesses and costs.'),
      h('p', {}, 'Start with a worked example or enter your own project data. Save alternatives and export a design report.')),
    card('Created by',
      h('strong', {}, 'Navin Kumar P R'),
      h('div', {}, 'Transportation Engineering · M.Tech. in Civil Engineering'),
      h('small', {}, 'IIT Madras · CE23M080')),
    card(
      'Educational use disclaimer',
      h('p', {}, 'This independent tool is for educational use only. References to IIT Madras and the Indian Roads Congress (IRC) do not imply endorsement or approval.'),
      h('p', {}, 'Examples, calculations and reports may contain errors or reflect outdated standards. They do not constitute professional engineering advice or a certified design. Do not rely on them for tendering, construction, approvals or safety decisions.'),
      h('p', {}, 'For any real project, engage a qualified pavement engineer to independently verify site conditions, input data, assumptions and results against current standards and applicable requirements. Obtain all required approvals.'),
      h('p', {}, 'To the extent permitted by applicable law, the author provides this tool as is, without warranties of accuracy, completeness or fitness for a particular purpose, and disclaims liability for loss or damage arising from its use. Nothing here limits rights or liabilities that the law does not allow to be excluded.')
    )
  );
}
