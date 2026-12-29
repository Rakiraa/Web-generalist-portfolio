// The ways out of a case page: back to its place in Work, on to the next case, and through the list at the end.
import { addHome, closeDoor, openDoor } from './door.js';
import { clock, palette } from './kit.js';
import { areaOf } from './layer.js';
import { turn } from './turn.js';

/** the list at the end of a case page. A line of it grows until it is the head of the other case, as in All work */
export const mountMore = (list) => {
  const off = new AbortController();
  const rows = [...list.querySelectorAll('.cn__item:not([aria-current])')];
  const placeOf = (a) => ({ area: () => areaOf(a), name: a.querySelector('.cn__name') });
  let door = null;
  const reset = () => (door = null);
  const open = (a) => {
    door?.end?.();
    if (door) return;
    const rest = [...a.querySelectorAll('.cn__name ~ *, .cn__item > :not(.cn__title)')];
    door = openDoor({ block: 'more', href: a.href, place: placeOf(a), rest, colours: palette(), onClose: reset });
  };
  const home = (href) => {
    const a = rows.find((r) => r.href === href);
    if (!a) return null;
    const away = (on) => a.classList.toggle('is-away', on);
    return {
      ...placeOf(a),
      take: (end) => {
        door = { end };
        away(true);
      },
      land: () => {
        reset();
        away(false);
      },
    };
  };
  for (const a of rows) {
    a.addEventListener(
      'click',
      (e) => {
        // a new tab, or a visitor who asked for less motion: the plain link
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || clock.still) return;
        e.preventDefault();
        open(a);
      },
      { signal: off.signal },
    );
  }
  const offHome = addHome('more', home);
  return () => {
    off.abort();
    offHome();
  };
};

// ---------- which way it is. A link of the page has opened the door already, and everything else only fades (motion.ts)
let swiped = false; // the browser has already shown a movement of its own
addEventListener('popstate', (e) => (swiped = !!e.hasUAVisualTransition), { capture: true });
document.addEventListener('astro:before-preparation', (e) => {
  const head = document.querySelector('[data-head]');
  const back = e.navigationType === 'traverse';
  if (!head || clock.still || document.querySelector('.door') || (back && swiped)) return;
  // the visitor may have read on: then the head is above the window
  const { bottom } = head.getBoundingClientRect();
  if (bottom < 80) return;
  if (e.to.pathname === '/') return closeDoor(head, e.from.href, back);
  const cases = [...document.querySelectorAll('.cn__list a')].map((a) => a.pathname);
  const [i, j] = [e.from, e.to].map((url) => cases.indexOf(url.pathname));
  if (i < 0 || j < 0 || i === j) return;
  // the head has the same place on every case page. Where the visitor comes back to the end of a page, it is out of sight
  if (back && history.state.scrollY > bottom + scrollY - 80) closeDoor(head, e.from.href, back);
  else turn(head, ((j - i + cases.length) % cases.length) * 2 <= cases.length ? 1 : -1);
});
