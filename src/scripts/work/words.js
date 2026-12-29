// The three words of the header, and the case studies they open. A word opens in its own line, and the other words make room.
// With less than 1360 px the case studies open under their word
import { addHome, openDoor } from './door.js';
import { BOX, draw } from './drawings.js';
import { clock, dwell, EASE, fontsReady, loop, mix, MS, onTheme, palette, sheet, tweens } from './kit.js';

const AIR = 8;
const LINE = 1.1;
const linear = (t) => t;

export const mountWords = (root) => {
  root.dataset.mounted = '';
  const T = tweens();
  const wait = dwell();
  const q = (s, el = root) => el.querySelector(s);
  const [line, strip] = ['[data-line]', '[data-strip]'].map((s) => q(s));
  const topics = [...root.querySelectorAll('.kw')].map((el) => ({
    el, word: q('.kw__word', el), box: q('.kw__open', el), inner: q('.kw__in', el),
    cases: [...el.querySelectorAll('.kw__case')].map((a) => ({ a, drawing: a.dataset.drawing, art: q('.kw__art', a), canvas: q('canvas', a), name: q('.kw__name', a) })),
  }));
  const cases = topics.flatMap((t) => t.cases);
  cases.forEach((c, i) => (c.i = i));
  let colours = palette();
  let open = null;
  let hot = null;
  let door = null;
  let dirty = 2;
  let ready = false;
  const wide = () => root.classList.contains('is-wide');
  const wake = () => { dirty = 2; loop.wake(); };

  // ---------- where the answer stands
  const measure = () => {
    // the window in the line needs room for the words beside it. With less, it opens under its word
    root.classList.toggle('is-wide', root.clientWidth >= 1360);
    // a name on two lines is only as wide as its longest line
    cases.forEach(({ name }) => {
      name.style.width = '';
      if (!wide()) return;
      const range = document.createRange();
      range.selectNodeContents(name);
      name.style.width = `${Math.ceil(range.getBoundingClientRect().width)}px`;
    });
    topics.forEach((t) => (wide() ? t.box.style.setProperty('--w', `${Math.ceil(t.inner.scrollWidth)}px`) : t.box.style.removeProperty('--w')));
    slide();
    wake();
  };
  // when the line is full, it moves until the word and its window are inside
  const slide = () => {
    let x = 0;
    const tight = open && wide();
    if (tight) {
      const from = topics.slice(0, topics.indexOf(open)).reduce((n, t) => n + t.word.offsetWidth + q('.kw__after', t.el).offsetWidth + 12, 0);
      const end = from + open.word.offsetWidth + open.inner.scrollWidth;
      x = Math.min(0, line.clientWidth - 10 - end);
    }
    strip.style.transform = x ? `translateX(${x}px)` : '';
    const total = tight ? topics.reduce((n, t) => n + t.word.offsetWidth + q('.kw__after', t.el).offsetWidth + 12, 0) + open.inner.scrollWidth + x : 0;
    line.classList.toggle('is-tight', total > line.clientWidth && open !== topics[topics.length - 1]);
  };

  // ---------- opening and closing
  const light = (c) => {
    if (hot === c) return;
    hot = c;
    cases.forEach((d) => {
      d.a.classList.toggle('is-hot', d === c);
      const on = d === c;
      T.to(`solve${d.i}`, on ? 1 : 0, on ? MS.arrive : MS.pass, on ? linear : EASE.std, on ? MS.answer : 0);
    });
    wake();
  };
  const show = (t, { still, first } = {}) => {
    wait.off();
    if (t === open) return;
    open = t;
    if (still) root.classList.add('is-still');
    topics.forEach((o) => {
      o.el.classList.toggle('is-open', o === t);
      o.word.setAttribute('aria-expanded', String(o === t));
    });
    root.classList.toggle('has-open', !!t);
    slide();
    // one case study alone shows its drawing at once. Two wait for the pointer
    hot = undefined;
    light(first ?? (t?.cases.length === 1 ? t.cases[0] : null));
    if (still) {
      cases.forEach((c) => T.set(`solve${c.i}`, c === hot ? 1 : 0));
      root.getBoundingClientRect();
      root.classList.remove('is-still');
    }
  };

  // ---------- the drawings
  const artOf = (c) => {
    const w = c.art.offsetWidth;
    const h = c.art.offsetHeight;
    const s = Math.min(w / BOX.w, h / BOX.h);
    return { s, x: (w - BOX.w * s) / 2, y: h - BOX.h * s };
  };
  const paint = () => {
    for (const c of open?.cases ?? []) {
      if (!c.art.offsetWidth) continue;
      const { s, x, y } = artOf(c);
      const pen = sheet(c.canvas, c.art.offsetWidth + AIR * 2, c.art.offsetHeight + AIR * 2);
      const ground = c === hot && open.cases.length > 1 ? mix(colours.brand, colours.onBrand, 0.12) : colours.brand;
      const ink = { a: colours.onBrand, b: colours.onBrandQuiet, g: ground };
      draw(c.drawing, pen, x + AIR, y + AIR, s, ink, LINE, T.value(`solve${c.i}`));
    }
  };
  const frame = () => {
    const waiting = wait.tick();
    if (T.busy()) dirty = 2;
    if (dirty) { dirty--; paint(); }
    return waiting || dirty > 0;
  };

  // ---------- pointer, finger and keys
  const inside = (e) => !!open && open.el.contains(e.target);
  const mouse = (e) => e.pointerType === 'mouse';
  addEventListener('pointermove', (e) => {
    if (!mouse(e) || door || !ready) return;
    const word = e.target.closest?.('.kw__word');
    const t = word && topics.find((o) => o.word === word);
    if (t) {
      if (t === open) wait.off();
      else { wait.on(t.el.dataset.topic, open ? MS.answer : 100, () => show(t)); wake(); }
      return;
    }
    const link = open && e.target.closest?.('.kw__case');
    const c = link && open.cases.find((o) => o.a === link);
    if (c) light(c);
    if (inside(e)) wait.off();
    else if (open) { wait.on('out', MS.list, () => show(null)); wake(); }
    else wait.off();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (open && !door) { wait.on('out', MS.list, () => show(null)); wake(); } });
  addEventListener('pointerdown', (e) => open && !mouse(e) && !root.contains(e.target) && show(null));
  let byTouch = false;
  root.addEventListener('pointerdown', (e) => (byTouch = !mouse(e)), true);
  topics.forEach((t) => {
    t.word.addEventListener('click', (e) => {
      if (!ready) return;
      if ((byTouch || !e.detail) && open === t) show(null);
      else show(t);
    });
    t.el.addEventListener('focusin', (e) => {
      const c = t.cases.find((o) => o.a === e.target);
      if (c && e.target.matches(':focus-visible')) light(c);
      else if (e.target === t.word && t.word.matches(':focus-visible')) show(t);
    });
    t.el.addEventListener('focusout', (e) => { if (open === t && !door && e.relatedTarget && !t.el.contains(e.relatedTarget)) show(null); });
    t.cases.forEach((c) => c.a.addEventListener('click', (e) => {
      if (new URL(c.a.href).pathname === location.pathname) { e.preventDefault(); show(null); return; }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || clock.still) return;
      e.preventDefault();
      go(c);
    }));
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return;
    const { word } = open;
    if (root.contains(document.activeElement)) word.focus();
    show(null);
  });

  // ---------- a case study opens: its place grows until it is the head of the page
  const placeOf = (c) => {
    const area = () => { const b = c.a.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; };
    const at = () => { const { s, x, y } = artOf(c); const r = c.art.getBoundingClientRect(); return [r.left + x, r.top + y, s]; };
    return { area, name: c.name, drawing: c.art.offsetWidth ? { name: c.drawing, at, width: LINE, progress: () => T.value(`solve${c.i}`) } : null };
  };
  const go = (c) => {
    door?.end?.();
    if (door) return;
    light(c);
    door = openDoor({ block: 'words', href: c.a.href, place: placeOf(c), rest: [], colours, onClose: () => { door = null; } });
    wake();
  };
  document.addEventListener('astro:after-swap', () => { if (door && !door.end) door = null; show(null, { still: true }); });
  // another place took the case study back, so the word is not needed
  document.addEventListener('door:land', () => { if (!landed && open && !door) show(null, { still: true }); landed = false; });
  let landed = false;
  addHome('words', (href) => {
    const c = cases.find((o) => o.a.href === href);
    if (!c || !ready || location.pathname !== '/') return null;
    const t = topics.find((o) => o.cases.includes(c));
    if (open !== t) { show(t, { still: true, first: c }); }
    return {
      ...placeOf(c),
      take: (end) => { door = { end }; c.a.classList.add('is-away'); },
      land: () => { door = null; landed = true; c.a.classList.remove('is-away'); wait.off(); },
    };
  });

  new ResizeObserver(measure).observe(root);
  onTheme(() => { colours = palette(); wake(); });
  loop.add(frame);
  fontsReady().then(() => { ready = true; measure(); });
};
