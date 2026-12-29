// What the ways between the pages have in common: the blue layer that covers the window and shows only its area, the texts
// and drawings that move on it, and the last page, which stays in the window until the next one has taken its place.
// The router changes the body of the document with the page, so both of them stand beside it.
import { paintArt } from './head.js';
import { clamp, lerp } from './kit.js';

export const between = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** how far u is on its way from a to b, from 0 to 1 */
export const part = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
/** where an element is in the window: [x, y, width, height] */
export const areaOf = (el) => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return [left, top, width, height];
};

/** a text in pieces: its words, or its letters. at: the distance of a piece from the lower left corner of the area */
export const textOf = (el, [x0, y0, , h0] = [0, 0, 0, 0], piece = /\S+/g) => {
  const { fontFamily, fontSize, fontWeight, letterSpacing } = getComputedStyle(el);
  const pieces = [];
  let line = 0;
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode;
    for (const m of node.data.matchAll(piece)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const { left, top, height } = range.getBoundingClientRect();
      const at = [left - x0, top - y0 - h0];
      if (pieces.length && at[1] - pieces[pieces.length - 1].at[1] > height / 2) line++;
      pieces.push({ t: m[0], at, line, height });
    }
  }
  // the second part of a title is a sentence of its own, and the style sheet gives it its capital
  if (pieces.length && getComputedStyle(el, '::first-letter').textTransform === 'uppercase') pieces[0].t = pieces[0].t.replace(/^./, (c) => c.toUpperCase());
  return { pieces, size: parseFloat(fontSize), css: `font:${fontWeight} ${fontSize} ${fontFamily};letter-spacing:${letterSpacing}` };
};

/** the pieces of a text again, each on its own, so that they can move */
export const spell = ({ pieces, css }) => {
  const box = document.createElement('p');
  box.className = 'door__text';
  box.style.cssText = css;
  box.append(...pieces.map(({ t }) => Object.assign(document.createElement('span'), { textContent: t })));
  return box;
};

/** the blue layer */
export const makeLayer = (colours) => {
  const el = document.createElement('div');
  el.className = 'door';
  el.setAttribute('aria-hidden', 'true'); // the pages say their own titles
  document.documentElement.append(el);
  return {
    el,
    show: ([x, y, w, h]) => (el.style.clipPath = `inset(${y}px ${innerWidth - x - w}px ${innerHeight - y - h}px ${x}px)`),
    write: (text) => {
      const box = spell(text);
      el.append(box);
      return (i, [x, y], scale = 1, alpha = 1) => {
        const { style } = box.children[i];
        style.transform = `translate(${x}px,${y}px) scale(${scale})`;
        style.opacity = alpha;
      };
    },
    /** at: [x, y, scale], max: the largest scale it will have */
    sketch: (name) => {
      const canvas = document.createElement('canvas');
      el.append(canvas);
      return (at, max, width, progress, alpha = 1) => {
        canvas.style.opacity = alpha;
        paintArt(canvas, name, at, max, colours, width, progress);
      };
    },
    /** a small thing, with its icons, just where it is */
    copy: (one) => {
      const [x, y, w, h] = areaOf(one);
      const { fontSize, lineHeight, letterSpacing, display, gap, padding, opacity } = getComputedStyle(one);
      const twin = one.cloneNode(true);
      twin.removeAttribute('id');
      twin.classList.add('door__copy');
      Object.assign(twin.style, { inset: 'auto', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, fontSize, lineHeight, letterSpacing, display, gap, padding, opacity });
      el.append(twin);
      return twin;
    },
  };
};

// ---------- the two pages of a way
/** what the window shows of a case page under its head. It is there from now on, so nothing rises in again. more: px further */
export const underHead = (head, more = 0) => {
  const all = [...head.parentElement.children, document.querySelector('main').nextElementSibling];
  const seen = all.filter((el) => {
    const { top, height } = el.getBoundingClientRect();
    return el !== head && height && top < innerHeight + more;
  });
  seen.forEach((el) => (el.dataset.revealed = ''));
  return seen;
};

const sheetsOf = (head) => [...head.querySelectorAll('link[rel=stylesheet], style')];
const sameSheet = (a, b) => (a.matches('link') ? a.getAttribute('href') === b.getAttribute('href') : a.textContent === b.textContent);

/**
 * The page that goes stays in the window as the visitor left it, under the next one: the blue area covers it, and the rest of
 * it fades. So the window is never empty. For astro:before-swap, when the scripts of the page have let go of it.
 * also: things that both pages have, and that the next one has somewhere else
 */
export const keepPage = ({ newDocument }, also = []) => {
  const el = document.createElement('div');
  el.className = 'last-page';
  el.inert = true;
  el.style.height = `${innerHeight}px`;
  const put = (nodes, [x, y, w]) => {
    const box = document.createElement('div');
    box.style.cssText = `left:${x}px;top:${y}px;width:${w}px`;
    box.append(...nodes);
    el.append(box);
  };
  const main = document.querySelector('main');
  for (const one of [main.nextElementSibling, ...also]) {
    const { top, bottom } = one.getBoundingClientRect();
    if (top < innerHeight && bottom > 0) put([one.cloneNode(true)], areaOf(one));
  }
  put([...main.childNodes], areaOf(main));
  // the scripts of the next page look for their places in the whole document, and must not find the ones of this page
  for (const node of el.querySelectorAll('*')) {
    for (const name of node.getAttributeNames()) if (/^data-(?!astro|label|reveal|theme)/.test(name)) node.removeAttribute(name);
  }
  // the router takes away the styles that only this page has. They go along with the next one until this one is gone
  const next = sheetsOf(newDocument.head);
  const own = sheetsOf(document.head).filter((s) => !next.some((n) => n.localName === s.localName && sameSheet(s, n)));
  const twins = own.map((s) => s.cloneNode(true));
  newDocument.head.append(...twins); // it keeps the sheet that has a twin in the next page, and otherwise it takes the twin
  document.documentElement.append(el);
  return {
    el,
    drop: () => {
      el.remove();
      [...own, ...twins].forEach((s) => s.remove());
    },
  };
};
