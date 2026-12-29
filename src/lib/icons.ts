// Carbon icons, rendered to inline SVG at build time (no client JS).
import arrowLeft16 from '@carbon/icons/es/arrow--left/16.js';
import arrowRight16 from '@carbon/icons/es/arrow--right/16.js';
import arrowRight20 from '@carbon/icons/es/arrow--right/20.js';
import arrowRight32 from '@carbon/icons/es/arrow--right/32.js';
import chevronLeft16 from '@carbon/icons/es/chevron--left/16.js';
import chevronRight16 from '@carbon/icons/es/chevron--right/16.js';
import close20 from '@carbon/icons/es/close/20.js';
import email16 from '@carbon/icons/es/email/16.js';
import locked20 from '@carbon/icons/es/locked/20.js';
import building16 from '@carbon/icons/es/building/16.js';
import chemistry16 from '@carbon/icons/es/chemistry/16.js';
import copy16 from '@carbon/icons/es/copy/16.js';
import cube16 from '@carbon/icons/es/cube/16.js';
import dataViewAlt16 from '@carbon/icons/es/data--view--alt/16.js';
import dotMark16 from '@carbon/icons/es/dot-mark/16.js';
import fingerprint16 from '@carbon/icons/es/fingerprint-recognition/16.js';
import incidentReporter16 from '@carbon/icons/es/incident-reporter/16.js';
import locked16 from '@carbon/icons/es/locked/16.js';
import moon20 from '@carbon/icons/es/moon/20.js';
import portfolio16 from '@carbon/icons/es/portfolio/16.js';
import sun20 from '@carbon/icons/es/sun/20.js';
import sunrise16 from '@carbon/icons/es/sunrise/16.js';
import sunrise20 from '@carbon/icons/es/sunrise/20.js';
import sunset20 from '@carbon/icons/es/sunset/20.js';
import view16 from '@carbon/icons/es/view/16.js';
import viewOff16 from '@carbon/icons/es/view--off/16.js';
import warningFilled16 from '@carbon/icons/es/warning--filled/16.js';
import checkmarkFilled16 from '@carbon/icons/es/checkmark--filled/16.js';

type IconNode = { elem: string; attrs?: Record<string, string | number>; content?: IconNode[] };

const ICONS: Record<string, IconNode> = {
  'arrow--left/16': arrowLeft16,
  'arrow--right/16': arrowRight16,
  'arrow--right/20': arrowRight20,
  'arrow--right/32': arrowRight32,
  'chevron--left/16': chevronLeft16,
  'chevron--right/16': chevronRight16,
  'close/20': close20,
  'email/16': email16,
  'locked/20': locked20,
  'building/16': building16,
  'chemistry/16': chemistry16,
  'copy/16': copy16,
  'cube/16': cube16,
  'data--view--alt/16': dataViewAlt16,
  'dot-mark/16': dotMark16,
  'fingerprint-recognition/16': fingerprint16,
  'incident-reporter/16': incidentReporter16,
  'locked/16': locked16,
  'moon/20': moon20,
  'portfolio/16': portfolio16,
  'sun/20': sun20,
  'sunrise/16': sunrise16,
  'sunrise/20': sunrise20,
  'sunset/20': sunset20,
  'view/16': view16,
  'view--off/16': viewOff16,
  'warning--filled/16': warningFilled16,
  'checkmark--filled/16': checkmarkFilled16,
};

const esc = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function serialize(node: IconNode): string {
  const attrs = Object.entries(node.attrs ?? {})
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
  const inner = (node.content ?? []).map(serialize).join('');
  return `<${node.elem}${attrs}>${inner}</${node.elem}>`;
}

export function iconSvg(name: string, size = 16, className = ''): string {
  const node = ICONS[`${name}/${size}`];
  if (!node) throw new Error(`Icon not registered: ${name}/${size}`);
  const root: IconNode = {
    ...node,
    attrs: {
      ...node.attrs,
      fill: 'currentColor',
      'aria-hidden': 'true',
      focusable: 'false',
      ...(className ? { class: className } : {}),
    },
  };
  return serialize(root);
}
