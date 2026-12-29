// The way between the public pages and the full cases. The two are separate builds, so the browser loads a whole page and
// the router can't carry anything across. The blue area does: it grows until it is the window, the pages change behind it,
// and the next one goes on from the same picture. The page that comes knows it from a note in sessionStorage, which
// Base.astro reads before the first paint. Without the note it opens like any other page.
import { artIn, paintArt } from './head.js';
import { clock, EASE, loop, MS, palette } from './kit.js';
import { areaOf, between, makeLayer, part } from './layer.js';

const STD = 'cubic-bezier(0.2, 0, 0.38, 0.9)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pane = () => [0, 0, innerWidth, innerHeight];
let undo = null; // takes the blue away again

const leaveNote = (href, more) => {
  try {
    sessionStorage.setItem('pass', JSON.stringify({ to: new URL(href, location.href).pathname, at: Date.now(), ...more }));
  } catch {
    // no storage: the next page opens without the blue
  }
};
/** if the page takes its time, a line says that it is on its way */
const waitLine = (layer) => {
  const line = document.createElement('i');
  line.className = 'door__wait';
  layer.el.append(line);
  return ([x, y, w, h]) => Object.assign(line.style, { left: `${x}px`, top: `${y + h - 2}px`, width: `${w}px` });
};
// the browser brings back a page that was left with the blue over it
addEventListener('pageshow', (e) => e.persisted && undo?.());

/** the full case as a document, and its address: the server may know the case by another name than the public page. A
 * visitor without a pass is sent out of /private/ */
export const fetchFull = async (href) => {
  const answer = await fetch(href);
  const { pathname } = new URL(answer.url);
  if (!answer.ok || !pathname.startsWith('/private/')) throw new Error('closed');
  const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
  if (!page.querySelector('[data-head]')) throw new Error('closed');
  // its typeface is there before the page is
  page.querySelectorAll('link[rel=preload][as=font]').forEach((l) => fetch(l.getAttribute('href')).catch(() => {}));
  return { page, href: pathname };
};

/** the head of the full case, where it will stand. The styles of the head on this page fit it: it gets their mark too */
const ghostOf = (page) => {
  const mark = document.querySelector('[data-head]').getAttributeNames().find((n) => n.startsWith('data-astro-cid'));
  const ghost = document.importNode(page.querySelector('[data-head]'), true);
  ghost.removeAttribute('data-head');
  [ghost, ...ghost.querySelectorAll('*')].forEach((el) => mark && el.setAttribute(mark, ''));
  ghost.style.cssText = 'position:absolute;inset:0 0 auto;opacity:0';
  return ghost;
};

/** panel: the glass that turns blue and grows. full: the promise of fetchFull. onFail: the page did not come */
export const passIn = (panel, full, onFail) => {
  if (still()) return void full.then(({ href }) => (location.href = href), onFail);
  undo?.();
  const layer = makeLayer(palette());
  const wait = waitLine(layer);
  let ghost = null;
  let go = null;
  const end = () => {
    loop.cut(frame);
    layer.el.remove();
    undo = null;
  };
  const frame = () => {
    if (!go) {
      layer.show(areaOf(panel));
      wait(areaOf(panel));
      return true;
    }
    go.t0 ||= clock.now;
    const u = part(clock.now, go.t0, go.t0 + MS.door);
    layer.show(between(go.start, pane(), EASE.exp(u)));
    ghost.style.opacity = part(u, 0.55, 0.95);
    if (u < 1) return true;
    const canvas = ghost.querySelector('canvas');
    leaveNote(go.href, { way: 'in', art: canvas?.toDataURL(), css: canvas?.style.cssText });
    waitLine(layer)(pane());
    location.href = go.href;
    return false;
  };
  undo = end;
  const shown = layer.el.animate({ opacity: [0, 1] }, { duration: MS.press, easing: STD, fill: 'both' }).finished;
  loop.add(frame);
  frame();
  Promise.all([full, shown]).then(
    ([{ page, href }]) => {
      if (undo !== end) return;
      ghost = ghostOf(page);
      layer.el.replaceChildren(ghost);
      const room = ghost.querySelector('[data-drawing]');
      if (room) {
        const [x, y, s] = artIn(room);
        const [left, top] = areaOf(room);
        paintArt(room.querySelector('canvas'), room.dataset.drawing, [x - left, y - top, s], s, palette(), 2, 1);
      }
      go = { href, start: areaOf(panel), t0: 0 };
      loop.wake();
    },
    () => {
      end();
      onFail();
    },
  );
};

/** out of a full case: what the head says goes, and its lower edge comes down until it is the window */
export const passOut = (head, href) => {
  if (undo) return;
  const layer = makeLayer(palette());
  const said = [...head.children].map((el) => el.animate({ opacity: 0 }, { duration: MS.list, easing: STD, fill: 'forwards' }));
  const { bottom } = head.getBoundingClientRect();
  const from = [0, Math.max(0, bottom), innerWidth, 0];
  const to = [0, from[1], innerWidth, innerHeight - from[1]];
  let t0 = 0;
  const frame = () => {
    t0 ||= clock.now;
    const u = part(clock.now, t0, t0 + MS.door);
    layer.show(between(from, to, EASE.exp(u)));
    if (u < 1) return true;
    leaveNote(href, { way: 'out' });
    waitLine(layer)(pane());
    location.href = href;
    return false;
  };
  undo = () => {
    loop.cut(frame);
    layer.el.remove();
    said.forEach((m) => m.cancel());
    undo = null;
  };
  loop.add(frame);
};

/** a full case that opened from the panel. The first paint is there already (Head.astro, case.scss), and the rest is CSS */
export const landed = (done) => {
  const root = document.documentElement;
  if (root.dataset.pass !== 'in') return;
  document.querySelector('main').focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.case__still')?.remove())); // the canvas has it now
  setTimeout(() => {
    delete root.dataset.pass;
    done();
  }, 900);
};
