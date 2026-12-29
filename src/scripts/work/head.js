// The head of a case page: a blue area with the name of the case and its line drawing. The drawing shows the problem, and
// then what the work changed. A visitor who comes from the Work page brings the area along, already solved (door.js).
import { BOX, draw, FOOT } from './drawings.js';
import { clock, loop, MS, palette, sheet, tweens } from './kit.js';

const AIR = 8; // px around a drawing, for the lines that stand on the edge of its box
const linear = (t) => t;

/**
 * The drawing in the room it has: the largest that fits. Beside the text it stands on the last line of it, 8 px above the
 * edge of the room; above the text it fills the room. [x, y, scale] in the window
 */
export const artIn = (room) => {
  const r = room.getBoundingClientRect();
  const s = Math.min(r.width / BOX.w, r.height / BOX.h);
  const beside = getComputedStyle(room).position === 'absolute';
  return [r.right - BOX.w * s, r.bottom - (beside ? 8 + FOOT[room.dataset.drawing] * s : BOX.h * s), s];
};

/** paints a drawing at x, y of the parent of the canvas. max: the largest scale it will have, so the canvas keeps its size */
export const paintArt = (canvas, name, [x, y, s], max, colours, width, p) => {
  const pen = sheet(canvas, BOX.w * max + AIR * 2, BOX.h * max + AIR * 2);
  canvas.style.transform = `translate(${x - AIR}px,${y - AIR}px)`;
  draw(name, pen, AIR, AIR, s, { a: colours.onBrand, b: colours.onBrandQuiet, g: colours.brand }, width, p);
};

/** back: the visitor returns to the page, so the drawing is already solved */
export const mountHead = (head, { back } = {}) => {
  const room = head.querySelector('[data-drawing]');
  if (!room) return () => {};
  const canvas = room.firstElementChild;
  const colours = palette();
  const T = tweens();
  let dirty = true;
  const solve = (from, wait) => {
    T.set('solve', from);
    T.to('solve', 1, (1 - from) * MS.arrive, linear, wait);
    dirty = true;
    loop.wake();
  };
  const frame = () => {
    if (T.busy()) dirty = true;
    if (!dirty) return false;
    const [x, y, s] = artIn(room);
    const r = room.getBoundingClientRect();
    paintArt(canvas, room.dataset.drawing, [x - r.left, y - r.top, s], s, colours, 2, T.value('solve'));
    dirty = T.busy();
    return dirty;
  };
  const seen = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      solve(0, MS.list);
    },
    { threshold: 0.5 },
  );
  // the door says when it is here, and how far the drawing is
  const land = () => 'landed' in head.dataset && solve(Number(head.dataset.landed), 0);
  const sized = new ResizeObserver(() => {
    dirty = true;
    loop.wake();
  });
  loop.add(frame);
  sized.observe(room);
  head.addEventListener('door:land', land);
  if ('landed' in head.dataset) land();
  else if (back || clock.still) T.set('solve', 1);
  else if (head.classList.contains('is-turning')) solve(0, MS.list);
  else if (!head.classList.contains('is-away')) seen.observe(room);
  return () => {
    seen.disconnect();
    sized.disconnect();
    loop.cut(frame);
  };
};
