// From one case to the next. The blue head stays where it is, like the window of a date, and what it says moves on by one
// step: up to the next case, down to the one before. What both of them say does not move at all.
import { MS } from './kit.js';
import { areaOf, keepPage, textOf, underHead } from './layer.js';

const EXP = 'cubic-bezier(0.4, 0.14, 0.3, 1)';
const LAG = 30; // ms from one line to the next one
const EDGE = 8; // px around a drawing, for the lines that stand on the edge of its box
const [HEAD, FOOT] = [0.24, 0.04]; // em. What a line of Plex leaves free above its letters and under them
// the texts of the head, from top to bottom. The two in Plex Mono change letter by letter, like a counter
const TEXTS = [['.cn--compact .t-label', /\S/g], ['.case__label', /\S/g], ['.case__name'], ['.case__line']];

const make = (parent, name, style = '') => {
  const el = document.createElement(name);
  el.style.cssText = style;
  parent.append(el);
  return el;
};

/** what a head says, and where, from its upper left corner */
const read = (head) => {
  const [x, y] = areaOf(head);
  const texts = TEXTS.map(([q, piece]) => {
    const el = head.querySelector(q);
    if (!el) return null;
    const { pieces, size, css } = textOf(el, [x, y, 0, 0], piece);
    const lines = [];
    pieces.forEach(({ t, at, line, height }) => (lines[line] ??= { y: at[1], height, items: [] }).items.push([t, at[0]]));
    return { lines, size, css };
  });
  const room = head.querySelector('[data-drawing]');
  const [left, top, w, h] = room ? areaOf(room) : [];
  return { texts, room, at: [left - x, top - y, w, h], height: head.offsetHeight };
};

/** the line that goes and the one that takes its place: the closest. A line that is alone has a window of its own */
const pairsOf = (old, next) => {
  const free = [...next];
  const pairs = old.map((line) => {
    free.sort((a, b) => Math.abs(a.y - line.y) - Math.abs(b.y - line.y));
    return [line, free.shift()];
  });
  return [...pairs, ...free.map((line) => [null, line])];
};

let turning = null; // one at a time
document.addEventListener('astro:before-preparation', () => turning?.end()); // yet another page was asked for

/** old: the head of this page. way: 1 to the next case, -1 to the one before */
export const turn = (old, way) => {
  const off = new AbortController();
  const on = (event, f) => document.addEventListener(event, f, { signal: off.signal });
  const width = innerWidth;
  let was; // what the head said
  let scroll = 0;
  let key = -1; // the button that has the focus of the keyboard: it keeps it
  let sheet = null; // the texts of both on their way
  let art = null; // and the last drawing
  const moves = [];
  let last = null;
  let head = null;
  old.classList.add('is-asked');

  const end = () => {
    if (off.signal.aborted) return;
    off.abort();
    turning = null;
    old.classList.remove('is-asked');
    moves.forEach((m) => m.cancel());
    sheet?.remove();
    last?.drop();
    head?.classList.remove('is-turning');
    document.dispatchEvent(new Event('door:land'));
  };
  turning = { end };
  addEventListener('resize', () => innerWidth !== width && end(), { signal: off.signal });

  on('astro:before-swap', (e) => {
    const next = e.newDocument.querySelector('[data-head]');
    if (!next) return;
    was = read(old);
    scroll = scrollY;
    key = [...old.querySelectorAll('.cn__step')].findIndex((el) => el.matches(':focus-visible'));
    sheet = document.createElement('div');
    sheet.className = 'case__turn';
    sheet.setAttribute('aria-hidden', 'true');
    if (was.room) {
      const [x, y, w, h] = was.at;
      art = make(sheet, 'div', `left:${x}px;top:${y}px;width:${w}px;height:${h}px`);
      art.append(was.room.firstElementChild);
    }
    old.style.visibility = 'hidden';
    last = keepPage(e);
    next.classList.add('is-turning');
    next.querySelectorAll('[data-reveal]').forEach((el) => (el.dataset.revealed = ''));
  });

  on('astro:after-swap', () => {
    head = document.querySelector('[data-head]');
    if (!head || !last) return end();
    scrollTo({ top: scroll, behavior: 'instant' });
    last.el.style.top = `${scrollY}px`;
    const is = read(head);
    head.append(sheet);

    const pass = (el, frames, delay = 0) => moves.push(el.animate(frames, { duration: MS.pass, easing: EXP, delay, fill: 'both' }));
    const roll = (el, a, b, delay) => pass(el, { translate: [`0 ${a}px`, `0 ${b}px`] }, delay);

    // the texts, line by line. Each line has a window of its own, and in it the old one and the new one are on the same strip.
    // The counter answers first, and the others follow in the direction of the step
    const pairs = TEXTS.flatMap(([, piece], i) => {
      const [a, b] = [was.texts[i], is.texts[i]];
      return pairsOf(a?.lines ?? [], b?.lines ?? []).map((p) => [...p, b ?? a, !!piece]);
    });
    pairs.forEach(([a, b, { size, css }, letters], i) => {
      const delay = LAG * (i && way < 0 ? pairs.length - i : i);
      const { y, height } = a ?? b;
      const top = HEAD * size;
      const pane = make(sheet, 'p', `${css};top:${y + top}px;height:${height - top - FOOT * size}px`);
      const strip = make(pane, 'span');
      const has = (line, t, x) => line?.items.some((q) => q[0] === t && Math.abs(q[1] - x) < 0.5);
      const write = (line, from) => {
        for (const [t, x] of line?.items ?? []) {
          const stays = letters && has(a, t, x) && has(b, t, x);
          if (stays && line === b) continue;
          make(stays ? pane : strip, 'span', `left:${x}px;top:${from - top}px`).textContent = t;
        }
      };
      write(a, 0);
      write(b, way * height);
      roll(strip, 0, -way * height, delay);
      if (a && b && a.y !== b.y) roll(pane, 0, b.y - a.y, delay); // the name needs more lines, or less
    });
    // the drawings, in the same way: the last one leaves the room, and the next one comes in as the problem and is solved
    const step = way * ((is.room ? is : was).at[3] + EDGE * 2);
    if (art) roll(art.firstElementChild, 0, -step, LAG);
    if (is.room) roll(is.room.firstElementChild, step, 0, LAG);
    if (was.height !== is.height) pass(head, { height: [`${was.height}px`, `${is.height}px`], minHeight: ['0px', '0px'] });
    // and the page under the head
    moves.push(last.el.animate({ opacity: [1, 0] }, { duration: MS.answer, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)', fill: 'both' }));
    for (const el of underHead(head)) {
      moves.push(
        el.animate({ opacity: [0, 1] }, { duration: MS.list, delay: MS.press, easing: 'cubic-bezier(0, 0, 0.38, 0.9)', fill: 'backwards' }),
        el.animate({ transform: [`translateY(${way * 16}px)`, 'none'] }, { duration: MS.pass, delay: MS.press, easing: EXP, fill: 'backwards' }),
      );
    }
    if (key >= 0) head.querySelectorAll('.cn__step')[key]?.focus({ preventScroll: true });

    // everything waits until the scripts of the page have done their work
    moves.forEach((m) => m.pause());
    on('astro:page-load', () => {
      moves.forEach((m) => m.play());
      Promise.allSettled(moves.map((m) => m.finished)).then(end);
    });
  });
};
