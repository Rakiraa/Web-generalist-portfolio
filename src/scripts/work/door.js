// The door: the blue area of a project grows until it is the head of its page, and on the way back the head closes into that
// area again. It is one movement: the area, the name, the drawing and the page around them keep the same time. The last page
// stays in the window until it is covered, so nothing is ever empty on the way.
import { navigate } from 'astro:transitions/client';
import { artIn, paintArt } from './head.js';
import { clock, EASE, lerp, loop, MS, palette } from './kit.js';
import { areaOf, between, keepPage, makeLayer, part, textOf, underHead } from './layer.js';

const LEAVE = { duration: MS.press, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)', fill: 'forwards' };
const jump = (top) => scrollTo({ top, behavior: 'instant' });
const realBar = () => document.querySelector('.cs-bar'); // Work, Lab, Memo and About. The full cases do not have it
const barOf = () => realBar() ?? { offsetTop: 0, offsetHeight: 0 };
/** a place in the window, from its distance to the lower left corner of an area */
const from = ([x, y, , h], [a, b]) => [x + a, y + h + b];
/** a drawing that stands in one of the two places only keeps its distance to the lower right corner on the way */
const along = ([x, y, s], [x0, y0, w0, h0], [x1, y1, w1, h1]) => [x + x1 + w1 - x0 - w0, y + y1 + h1 - y0 - h0, s];

/**
 * The way of a name between its label on the page and the title of the case page: the places of its words for k, how near it
 * is to the title, and u, the same in time, for what fades. The text grows from its first word. Where the title needs one
 * line more, the words that no longer fit go down and then back to the left, as in any text that grows. Where it needs one
 * line less, they go the other way around
 */
const wayOf = (label, title) => {
  const [a, b] = [label.pieces, title.pieces];
  const size = title.size / label.size;
  const lines = (t) => t[t.length - 1].line + 1;
  const wraps = lines(a) + lines(b) === 3; // one line here and two there
  const alike = wraps || a.every((p, i) => p.line === b[i].line);
  const off = (t, i, s) => [0, 1].map((j) => (t[i].at[j] - t[0].at[j]) * s); // from the first word
  return (k, u) => {
    const s = lerp(1, size, k);
    const first = between(a[0].at, b[0].at, k);
    const at = ([x, y]) => [first[0] + x, first[1] + y];
    const small = a.map((_, i) => off(a, i, s));
    const large = b.map((_, i) => off(b, i, s / size));
    // two texts that break their lines in another way altogether: one gives way to the other
    if (!alike) return { s, small: small.map(at), large: large.map(at), alpha: [part(k, 0.5, 0.2), part(k, 0.3, 0.7)] };
    const places = a.map((_, i) => {
      if (a[i].line === b[i].line) return at(between(small[i], large[i], k));
      const down = a[i].line < b[i].line;
      const [one, two] = down ? [small[i], large[i]] : [large[i], small[i]];
      const m = down ? k : 1 - k;
      return at([lerp(one[0], two[0], EASE.std(part(m, 0.12, 1))), lerp(one[1], two[1], EASE.std(part(m, 0, 0.34)))]);
    });
    return { s, small: places, large: places, alpha: [part(u, 0.35, 0.15), part(u, 0, 0.2)] };
  };
};

// ---------- one door at a time
let moving = null; // { href, close }: the door on its way, and the page it opens
let came = ''; // the block that opened the last one
document.addEventListener('astro:before-preparation', (e) => {
  if (e.to.href !== moving?.href) moving?.close(); // another page was asked for in the meantime
});
addEventListener('pageshow', (e) => e.persisted && moving?.close()); // the browser brings back a page that was left halfway

/** frame: the next picture, as in the loop of kit.js. end: tidies up */
const begin = ({ colours, frame, end, href }) => {
  moving?.close();
  const off = new AbortController();
  const layer = makeLayer(colours);
  const width = innerWidth;
  const close = () => {
    if (off.signal.aborted) return;
    off.abort();
    moving = null;
    loop.cut(frame);
    layer.el.remove();
    end();
  };
  // a phone shows and hides the bars of its browser, and that is the same window
  addEventListener('resize', () => innerWidth !== width && close(), { signal: off.signal });
  moving = { href, close };
  return { layer, close, on: (event, f) => document.addEventListener(event, f, { signal: off.signal }) };
};

/**
 * block    the block that opens it
 * href     the page
 * place    where the project is: area() in the window, name: the element with its name, and drawing, if it can be seen there:
 *          { name, at(), width, progress() }. Otherwise the drawing comes in on the page, where it stands
 * rest     the other things in the area. They fade
 * onClose  it did not come to the page
 */
export const openDoor = ({ block, href, place, rest = [], colours, onClose }) => {
  let start; // where the way begins, as long as the page is not there
  let was = 0;
  let last = null;
  let go = null; // the way itself
  const { drawing } = place;
  const solved = drawing?.progress ?? (() => (go?.t0 ? part(clock.now, go.t0 + MS.answer, go.t0 + MS.answer + MS.arrive) : 0));

  const frame = () => (go ? move() : stand());
  const end = () => {
    last?.drop();
    if (!go) return onClose?.();
    // it is the head now, and the head goes on with the drawing
    const { head, room, body, scroll } = go;
    jump(scroll[1]);
    body.forEach(({ style }) => ['opacity', 'transform'].forEach((p) => style.removeProperty(p)));
    if (room) {
      const [x, y, s] = artIn(room);
      const [left, top] = areaOf(room);
      paintArt(room.firstElementChild, room.dataset.drawing, [x - left, y - top, s], s, colours, 2, solved());
    }
    head.dataset.landed = solved();
    head.classList.remove('is-away');
    head.dispatchEvent(new Event('door:land', { bubbles: true }));
  };
  const { layer, close, on } = begin({ colours, frame, end, href: new URL(href, location.href).href });
  came = block;
  const label = textOf(place.name, place.area());
  const small = layer.write(label);
  let sketch = drawing && layer.sketch(drawing.name);
  rest.forEach((el) => layer.copy(el).animate({ opacity: 0 }, LEAVE));
  // if the page takes its time, a line says that it is on its way
  const line = document.createElement('i');
  line.className = 'door__wait';
  layer.el.append(line);

  const stand = () => {
    const area = place.area();
    start = { area, at: drawing?.at() };
    layer.show(area);
    label.pieces.forEach(({ at }, i) => small(i, from(area, at)));
    if (drawing) sketch(start.at, start.at[2], drawing.width, solved());
    Object.assign(line.style, { left: `${area[0]}px`, top: `${area[1] + area[3] - 2}px`, width: `${area[2]}px` });
    return true;
  };
  const move = () => {
    const { box, scroll, way, body } = go;
    go.t0 ||= clock.now;
    const u = part(clock.now, go.t0, go.t0 + MS.door);
    const e = EASE.exp(u);
    if (scroll[0] !== scroll[1]) jump(lerp(...scroll, e));
    const area = between(start.area, box, e);
    layer.show(area);
    const { s, small: p, large: q, alpha } = way(e, u);
    p.forEach((at, i) => small(i, from(area, at), s, alpha[0]));
    q.forEach((at, i) => go.large(i, from(area, at), s / go.size, alpha[1]));
    if (drawing && go.at) sketch(between(start.at, go.at, e), go.max, lerp(drawing.width, 2, e), solved());
    else if (go.at) sketch(along(go.at, box, area), go.max, 2, solved(), part(u, 0.3, 0.7));
    go.texts(area, q, s / go.size, part(u, 0.55, 0.95));
    // the last page is covered, and what is left of it fades. The new one comes in with the lower edge of the area
    last.el.style.opacity = 1 - part(u, 0.2, 0.5);
    body.forEach(({ style }) => {
      style.opacity = part(u, 0.45, 0.9);
      style.transform = `translateY(${area[1] + area[3] - box[1] - box[3]}px)`;
    });
    if (u < 1) return true;
    close();
    return false;
  };

  on('astro:before-swap', (e) => {
    const next = e.newDocument.querySelector('[data-head]');
    if (!next) return;
    stand();
    was = scrollY;
    last = keepPage(e);
    next.classList.add('is-away');
    next.querySelectorAll('[data-reveal]').forEach((el) => (el.dataset.revealed = ''));
  });
  on('astro:after-swap', () => {
    const head = document.querySelector('[data-head]');
    if (!head || !last) return close();
    line.remove();
    // the page comes to rest with the bar at the top of the window. The bar comes in from above, or moves on from where it is
    const bar = barOf();
    jump(bar.offsetTop);
    const to = scrollY;
    const box = areaOf(head);
    const title = textOf(head.querySelector('.case__name'), box);
    const room = head.querySelector('[data-drawing]');
    const at = room && artIn(room);
    if (room) sketch ??= layer.sketch(room.dataset.drawing);
    // the small texts of the head keep their distance from the name: the label from its first line, and the text under it from
    // its last one
    const texts = ['.case__label', '.case__line'].flatMap((q, i) => {
      const el = head.querySelector(q);
      if (!el) return [];
      const text = textOf(el, box);
      return [{ text, put: layer.write(text), word: i ? title.pieces.length - 1 : 0, under: i }];
    });
    const top = layer.copy(head.querySelector('.case__top')).style;
    const [px, py] = ['paddingLeft', 'paddingTop'].map((p) => parseFloat(getComputedStyle(head)[p]));
    const first = Math.min(was, to + bar.offsetHeight);
    const body = underHead(head, Math.max(0, first - to));
    jump(first);
    last.el.style.top = `${scrollY}px`;
    go = {
      t0: 0,
      head,
      box,
      room,
      at,
      body,
      scroll: [scrollY, to],
      size: title.size / label.size,
      way: wayOf(label, title),
      large: layer.write(title),
      max: at && Math.max(at[2], start.at?.[2] ?? 0),
      texts: (area, name, scale, alpha) => {
        const dx = name[0][0] - title.pieces[0].at[0];
        for (const { text, put, word, under } of texts) {
          const { at, height } = title.pieces[word];
          const dy = name[word][1] - at[1] + under * height * (scale - 1);
          text.pieces.forEach((p, i) => put(i, from(area, [p.at[0] + dx, p.at[1] + dy]), 1, alpha));
        }
        Object.assign(top, { left: `${area[0] + px + dx}px`, top: `${area[1] + py}px`, width: `${Math.max(0, area[2] - px * 2 - dx)}px`, opacity: alpha });
      },
    };
    move();
    go.t0 = 0; // the clock starts with the next picture, when the work of the swap is done
    loop.wake();
  });
  loop.add(frame);
  frame();
  navigate(href);
  return { close };
};

// ---------- the way back. The blocks of a page say where a project is, and the head closes into that place
const homes = new Map();
/**
 * find(href) gives nothing, or the place of the project, as openDoor takes it, and
 * take(end)  the project is in the door now, so the block does not show it. end() ends the way at once
 * land()     and now it is in its place again
 */
export const addHome = (block, find) => {
  homes.set(block, find);
  return () => homes.delete(block);
};
/** the place of a project that is in the window when the page has come to rest. The block that opened it goes first */
const homeOf = (href, rest) => {
  for (const block of new Set([came, 'words', ...homes.keys()])) {
    const home = homes.get(block)?.(href);
    if (!home) continue;
    const [, y, , h] = rest(home.area());
    if (y + h / 2 > 0 && y + h / 2 < innerHeight) return home;
  }
  return null;
};

/** head: the head of this page. href: its address. back: the browser puts the next page where the visitor had left it */
export const closeDoor = (head, href, back) => {
  const colours = palette();
  let start;
  let was = 0;
  let last = null;
  let page = null; // the page that comes, from the moment it is there
  let scroll = [0, 0];
  let t0 = 0;
  let found = false;
  let go = null;
  let fading = false;

  const frame = () => {
    if (!page) return stand();
    last.el.style.opacity = part(clock.now - t0, MS.answer, 0);
    page.forEach(({ style }) => (style.opacity = part(clock.now - t0, MS.tick, MS.list)));
    if (go) return move();
    if (!fading) return seek();
    return clock.now - t0 < MS.list;
  };
  const end = () => {
    last?.drop();
    head.classList.remove('is-away');
    page?.forEach(({ style }) => style.removeProperty('opacity'));
    go?.home.land();
    document.dispatchEvent(new Event('door:land'));
  };
  const { layer, close, on } = begin({ colours, frame, end });
  const title = textOf(head.querySelector('.case__name'), areaOf(head));
  const large = layer.write(title);
  const room = head.querySelector('[data-drawing]');
  const sketch = room && layer.sketch(room.dataset.drawing);
  head.querySelectorAll('.case__top, .case__label, .case__line').forEach((el) => layer.copy(el).animate({ opacity: 0 }, LEAVE));
  head.classList.add('is-away');

  const stand = () => {
    start = { area: areaOf(head), at: room && artIn(room) };
    layer.show(start.area);
    title.pieces.forEach(({ at }, i) => large(i, from(start.area, at)));
    if (room) sketch(start.at, start.at[2], 2, 1);
    return true;
  };
  const fade = () => {
    fading = true;
    // never before the page has come in
    layer.el.animate({ opacity: 0 }, { ...LEAVE, duration: Math.max(MS.press, t0 + MS.list - clock.now) }).finished.then(close, close);
    return true;
  };
  // where the home will be in the window when the page has come to rest
  const rest = ([x, y, ...more]) => [x, y + scrollY - scroll[1], ...more];
  const seek = () => {
    const home = homeOf(href, rest);
    // the project is not in this part of the page, or the page has no blocks
    if (!home && clock.now - t0 > (homes.size ? MS.answer : MS.pass)) return fade();
    if (home && found) {
      // the blocks measured themselves, and one picture later everything in them stands in its place
      const label = textOf(home.name, home.area());
      go = { home, size: title.size / label.size, way: wayOf(label, title), small: layer.write(label), t0: clock.now };
      home.take(close);
    }
    found = !!home;
    return true;
  };
  const move = () => {
    const { home, way, small, size } = go;
    const u = part(clock.now, go.t0, go.t0 + MS.door);
    const e = EASE.exp(u);
    if (scroll[0] !== scroll[1]) jump(lerp(...scroll, e));
    const area = between(start.area, rest(home.area()), e);
    layer.show(area);
    const { s, small: p, large: q, alpha } = way(1 - e, 1 - u);
    p.forEach((at, i) => small(i, from(area, at), s, alpha[0]));
    q.forEach((at, i) => large(i, from(area, at), s / size, alpha[1]));
    if (room && home.drawing) sketch(between(start.at, rest(home.drawing.at()), e), start.at[2], lerp(2, home.drawing.width, e), 1);
    else if (room) sketch(along(start.at, start.area, area), start.at[2], 2, 1, part(u, 0.35, 0));
    if (u < 1) return true;
    go = null;
    home.land();
    return fade();
  };

  on('astro:before-swap', (e) => {
    stand();
    was = scrollY;
    last = keepPage(e, [realBar()].filter(Boolean));
  });
  on('astro:after-swap', () => {
    const main = document.querySelector('main');
    page = [main, main.nextElementSibling];
    // the bar goes back to where it was: it moves on, or it leaves at the top of the window. After a link it does not move
    const bar = barOf();
    const to = back ? scrollY : Math.min(was, bar.offsetTop);
    jump(to < bar.offsetTop + bar.offsetHeight ? was : to - bar.offsetHeight);
    scroll = [scrollY, to];
    last.el.style.top = `${scrollY}px`;
    t0 = clock.now;
    frame();
  });
  loop.add(frame);
  frame();
};
