// Chapter ruler (see components/case/ChapterRuler.astro). Drawn on a canvas with springs. While the pane is open the
// pointer becomes one of the ruler's own ticks: the one under it grows longer and turns blue, and hands over to the next
// as the mouse moves. Nothing is ever drawn on top of a tick. The ones it leaves sink back as a trail, longer the faster
// it goes. The line at the very top follows the page and never swings past its place, and the page jump uses Carbon's
// expressive curve. Chapter marks are magnets, in IBM's productive motion: quick, firm and restrained. The pointer snaps
// in, knocks once past the mark and locks, within Carbon's moderate-02 (240ms). Its size says what it is doing: the
// site pointer's dot stretches into the tick when the pane opens, the tick grows again when it hits a chapter (that
// chapter takes the click) and sends one ripple out, and a press squeezes it. The site's pointer (scripts/cursor.ts)
// keeps its slower, expressive swing. With reduced motion: a 110ms fade, no springs, no trail, no animated scroll.
const TICKS = 188; // one per 8px at the full 1504px
const LAND = 64; // px left above a chapter after a jump
const OPEN_H = 56;
const REST_H = 4;
const WAIT = 110; // ms before it opens or closes, so passing over it does nothing
const MIN = 3; // ticks: the shortest chapter still has a 24px target
const K = { open: [260, 20], close: [420, 41], name: [420, 30], page: [220, 30], hop: [420, 41], rise: [6000, 116], grow: [2300, 48], gone: [2600, 102] }; // stiffness, damping
const FIELD = 28; // px: how far a chapter mark's pull reaches along the ruler; a click in there counts for that chapter
const HOLD = { w: 44, z: 0.55 }; // caught: stiff, one short knock and it locks (frequency in rad/s, damping ratio)
const FREE = { w: 60, z: 1 }; // let go: back at the mouse in about 110ms, no swing
const KNOCK = 9; // px past the mark, even after a short trip: firm enough to see
const SWING_MAX = 13; // px more after a very long trip…
const SWING_TRIP = 380; // …and the trip (px) that brings about two thirds of it
const PAUSE_MS = 120; // a mouse this long still starts a new trip, and so does turning back
const FAST = 1.2; // px/ms: quicker than this it flies past the marks; they catch it when it slows down
const CATCH_MS = 40; // or when it stops dead
// length and width in px of the tick under the pointer
const SIZE = { free: [24, 2], locked: [30, 2], pressed: [26, 3] };
const DOT = 6; // the site pointer's dot (.pointer::after), which it grows out of
const BIRTH = 110; // ms for the dot to reach the top edge: Carbon's fast-02
const HIT = [260, 60]; // px/s added to its length and width on impact
const RIPPLE = { ms: 240, ticks: 12, lift: 0.55 }; // moderate-02
const REACH = 5; // ticks lifted on each side of the marker
const COOL = 0.26; // s: how long a tick stays blue after the marker has passed
// the trail in Carbon blues, from the marker outward: Blue 40, 50, 60 on dark and Blue 60, 50, 40 on light
const BLUES = { dark: [[120, 169, 255], [69, 137, 255], [15, 98, 254]], light: [[15, 98, 254], [69, 137, 255], [120, 169, 255]] };

type Spring = { v: number; t: number; s: number };
type Tick = { base: number; baton: boolean; x: Spring; lift: number; heat: number; w: number };
const spring = (v: number): Spring => ({ v, t: v, s: 0 });
const step = (s: Spring, [k, c]: number[], dt: number) => { s.s += (-k * (s.v - s.t) - c * s.s) * dt; s.v += s.s * dt; };
const still = (s: Spring) => Math.abs(s.v - s.t) < 0.002 && Math.abs(s.s) < 0.01;

/** Whole ticks in proportion to each length (largest remainder), at least MIN each. */
export function share(len: number[]): number[] {
  const total = len.reduce((a, b) => a + b, 0) || 1;
  const raw = len.map((v) => (v / total) * TICKS);
  const u = raw.map((v) => Math.max(MIN, Math.floor(v)));
  let left = TICKS - u.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - u[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; left--) u[order[k++ % order.length][1]]++;
  for (; left < 0; left++) u[u.indexOf(Math.max(...u))]--;
  return u;
}

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const f = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return (x: number) => {
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (f(x1, x2, t) < x) lo = t; else hi = t; }
    return f(y1, y2, t);
  };
}
const expressive = bezier(0.4, 0.14, 0.3, 1);
const entrance = bezier(0, 0, 0.38, 0.9); // Carbon's productive entrance

/** The speed that takes the caught marker from q0 (px before the mark) to `far` px past it, against the spring. */
function speedFor(q0: number, far: number): number {
  let lo = 0, hi = 9000;
  for (let n = 0; n < 16; n++) {
    const v0 = (lo + hi) / 2;
    let x = q0, v = v0, top = q0;
    for (let i = 0; i < 80; i++) { // 160ms, past the first peak
      v -= (HOLD.w * HOLD.w * x + 2 * HOLD.z * HOLD.w * v) * 0.002;
      x += v * 0.002;
      top = Math.max(top, x);
    }
    if (top < far) lo = v0; else hi = v0;
  }
  return (lo + hi) / 2;
}

export function mountRuler(nav: HTMLElement): () => void {
  const ac = new AbortController();
  const on = { signal: ac.signal };
  const all = <T extends Element>(s: string) => [...nav.querySelectorAll<T>(s)];
  const glass = nav.querySelector<HTMLElement>('.ruler__glass')!;
  const cv = nav.querySelector('canvas')!;
  const cx = cv.getContext('2d')!;
  const track = nav.querySelector<HTMLElement>('.ruler__track')!;
  const links = all<HTMLAnchorElement>('.ruler__track a');
  const names = all<HTMLElement>('.ruler__name');
  const tap = nav.querySelector<HTMLButtonElement>('.ruler__tap')!;
  const sheet = nav.querySelector<HTMLElement>('.ruler__sheet')!;
  const rows = all<HTMLAnchorElement>('.ruler__sheet a');
  const sections = links.map((a) => document.getElementById(a.hash.slice(1))!);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!links.length || sections.some((s) => !s)) return () => {};

  let u: number[] = [];
  let cum: number[] = [];
  let starts: number[] = []; // the scroll position where each chapter begins, plus the end of the last one
  let W = 0, L = 0, tick = 8, dpr = 1;
  let ink = '', accent = '', blues = BLUES.dark;
  let ticks: Tick[] = [];
  const S = { open: spring(0), page: spring(0), from: spring(0), to: spring(0), name: spring(0), at: spring(0), len: spring(0), wide: spring(2) };
  let isOpen = false, ring = false, running = false;
  let hot = -1, shown = -1, pend = -1, here = -2;
  let mouseX = 0, mouseY = 0; // px along the ruler, and from the top
  let near = -1; // the chapter whose mark is within reach of the mouse
  let held = -1; // the one that holds the marker
  let rest = 0, q = 0, qv = 0; // where the marker wants to be, how far it is from there, and its speed (px/s)
  let goal = -1, struck = false; // the mark it is heading for, and whether it has hit it
  let pressed = false;
  let born = -1e4, bornX = 0, bornY = 0; // when and where the dot started to stretch
  let ripple: null | { k: number; at: number } = null;
  let trip = 0, way = 0, lastMove = 0; // where the mouse's current trip started, and its direction
  let nameA = 0, clock = 0, last = 0, raf = 0;
  let jump: null | { i: number; from: number; to: number; at: number; ms: number } = null;
  let tOpen = 0, tShut = 0, tAim = 0, tCatch = 0;

  const colors = () => {
    const s = getComputedStyle(document.documentElement);
    ink = s.getPropertyValue('--cds-text-primary').trim();
    accent = s.getPropertyValue('--cds-link-primary').trim();
    const c = ink.match(/^#(..)/);
    blues = c && parseInt(c[1], 16) < 128 ? BLUES.light : BLUES.dark; // dark text means a light theme
  };

  // measure the page: chapter lengths are their real heights, so the marks move when images or the window change
  const layout = () => {
    dpr = window.devicePixelRatio || 1;
    const vw = document.documentElement.clientWidth;
    const box = sections[0].getBoundingClientRect();
    L = box.left;
    W = box.width;
    tick = W / TICKS;
    cv.width = vw * dpr;
    cv.height = 72 * dpr;
    cv.style.width = `${vw}px`;
    cv.style.height = '72px';
    const rects = sections.map((s) => s.getBoundingClientRect());
    const max = document.documentElement.scrollHeight - window.innerHeight;
    starts = rects.map((r) => Math.max(0, r.top + window.scrollY - LAND));
    // the last chapters may never reach the top of the window: share what is left of the scroll between them
    const k = starts.findIndex((v) => v >= max);
    if (k > 0) {
      const from = starts[k - 1];
      const n = starts.length - k + 1;
      for (let i = k; i < starts.length; i++) starts[i] = from + ((max - from) * (i - k + 1)) / n;
    }
    starts.push(Math.min(max, rects[rects.length - 1].bottom + window.scrollY - LAND));
    const lens = rects.map((r, i) => (rects[i + 1]?.top ?? r.bottom) - r.top); // with the space before the next chapter
    const next = share(lens);
    if (next.join() !== u.join()) {
      u = next;
      cum = [0];
      u.forEach((n, i) => cum.push(cum[i] + n));
      const batons = new Map(links.map((a, i) => [cum[i], 'mark' in a.dataset ? 14 : 10]));
      ticks = Array.from({ length: TICKS + 1 }, (_, i) => ({ base: batons.get(i) ?? 6, baton: batons.has(i), x: spring(0), lift: 0, heat: 0, w: batons.has(i) ? 2 : 1 }));
      const was = hot;
      hot = -1;
      if (was >= 0) aim(was);
    }
    if (jump) jump.to = starts[jump.i]; // the page changed height on the way
    links.forEach((a, i) => { a.style.left = `${L + cum[i] * tick}px`; a.style.width = `${u[i] * tick}px`; });
    place();
    wake();
  };

  // the chapter being read. During a jump it is already the one that was clicked, so nothing flickers on the way
  const current = () => {
    if (jump) return jump.i;
    const y = window.scrollY + 1; // jumps land on whole pixels
    let i = u.length - 1;
    while (i >= 0 && starts[i] > y) i--;
    return i;
  };
  // where the line at the top should be: how far the page is, and the ends of the current chapter
  const follow = () => {
    const i = current();
    const f = jump || i < 0 ? 0 : (window.scrollY - starts[i]) / (starts[i + 1] - starts[i] || 1);
    S.page.t = i < 0 ? 0 : (cum[i] + Math.max(0, Math.min(1, f)) * u[i]) * tick;
    S.from.t = i < 0 ? 0 : cum[i] * tick;
    S.to.t = i < 0 ? 0 : cum[i + 1] * tick;
    if (i === here) return;
    here = i;
    for (const set of [links, rows]) set.forEach((l, k) => (k === i ? l.setAttribute('aria-current', 'location') : l.removeAttribute('aria-current')));
  };

  // the chapter under the marker shows its name
  function aim(i: number) {
    if (i === hot) return;
    hot = i;
    if (i >= 0) {
      if (shown >= 0 && shown !== i) names[shown].style.opacity = '0';
      shown = i;
      place();
      S.name = { v: 0, s: 0, t: 1 };
      nameA = Math.min(nameA, 0.2);
    } else S.name.t = 0;
    links.forEach((a, k) => (a.tabIndex = k === Math.max(0, i) ? 0 : -1));
    wake();
  }
  // the name starts at its mark; near the right edge it ends there instead
  function place() {
    if (shown < 0) return;
    const x = L + cum[shown] * tick;
    const w = names[shown].offsetWidth;
    names[shown].style.left = `${Math.max(L - 8, x + w - 8 > L + W ? x - w + 10 : x - 8)}px`;
  }

  const open = (wait: number) => {
    clearTimeout(tShut);
    if (isOpen) return;
    clearTimeout(tOpen);
    tOpen = window.setTimeout(() => {
      isOpen = true;
      S.open.t = 1;
      nav.classList.add('is-open');
      S.at = spring(ring && pend >= 0 ? cum[pend] * tick : mouseX); // the marker appears under the pointer…
      q = S.at.v - rest; // …and the closest mark pulls it in
      qv = 0;
      struck = false;
      if (S.len.v < 1) {
        const dot = !ring && !reduce.matches;
        born = dot ? clock : -1e4;
        bornX = mouseX;
        bornY = dot ? mouseY : 0;
        S.len = spring(dot ? mouseY + DOT / 2 : 0);
        S.wide = spring(dot ? DOT : SIZE.free[1]);
      }
      tAim = window.setTimeout(() => { if (isOpen && pend >= 0) aim(pend); }, reduce.matches ? 0 : 120);
      wake();
    }, wait);
  };
  const shut = (wait: number) => {
    clearTimeout(tOpen);
    clearTimeout(tShut);
    tShut = window.setTimeout(() => {
      isOpen = false;
      ring = false;
      S.open.t = 0;
      pressed = false;
      pend = -1;
      aim(-1);
      nav.classList.remove('is-open');
      wake();
    }, wait);
  };

  const goTo = (i: number, focus: boolean) => {
    const from = window.scrollY;
    const to = starts[i];
    history.replaceState(history.state, '', `#${sections[i].id}`);
    if (focus) sections[i].focus({ preventScroll: true });
    if (reduce.matches) window.scrollTo({ top: to, behavior: 'instant' });
    else jump = { i, from, to, at: clock, ms: Math.min(700, 320 + Math.abs(to - from) * 0.08) };
    wake();
  };

  // ---------- mouse and keyboard
  const mouse = (e: PointerEvent) => e.pointerType !== 'touch';
  // the marker goes to a mark (or, with -1, to the mouse): it stays where it is and the forces take over
  const pull = (to: number) => {
    const next = to < 0 ? mouseX : cum[to] * tick;
    if (to !== held) {
      q += rest - next;
      if (to >= 0) {
        // it hits the mark with the exact speed that carries it `far` past
        const far = KNOCK + SWING_MAX * (1 - Math.exp(-Math.abs(mouseX - trip) / SWING_TRIP));
        const dir = q ? -Math.sign(q) : way;
        qv = dir * speedFor(-Math.abs(q), far);
      }
    }
    held = to;
    rest = next;
  };
  const point = (e: PointerEvent) => {
    if (!mouse(e)) return;
    const x = Math.max(0, Math.min(W, e.clientX - L));
    const ms = Math.max(1, e.timeStamp - lastMove);
    const dir = Math.sign(x - mouseX);
    if (ms > PAUSE_MS || (dir && dir !== way)) trip = mouseX;
    if (dir) way = dir;
    const fast = Math.abs(x - mouseX) / ms > FAST;
    lastMove = e.timeStamp;
    mouseX = x;
    mouseY = e.clientY;
    let over = links.length - 1; // the chapter under the mouse
    while (over && cum[over] * tick > x) over--;
    near = -1;
    if (!reduce.matches) [over, over + 1].forEach((i) => {
      const d = i < links.length ? Math.abs(cum[i] * tick - x) : Infinity;
      if (d < FIELD && (near < 0 || d < Math.abs(cum[near] * tick - x))) near = i;
    });
    if (ring) { q = S.at.v - rest; qv = 0; } // back from the keys: it leaves from where they put it
    ring = false;
    pull(fast ? -1 : near);
    clearTimeout(tCatch);
    if (fast && near >= 0) tCatch = window.setTimeout(() => { if (!ring) { pull(near); wake(); } }, CATCH_MS);
    pend = near < 0 ? over : near;
    if (isOpen && S.open.v > 0.4) aim(pend);
    wake();
  };
  nav.addEventListener('pointerenter', (e) => { point(e); if (mouse(e)) open(WAIT); }, on);
  nav.addEventListener('pointermove', point, on);
  nav.addEventListener('pointerleave', (e) => { if (mouse(e) && !(ring && nav.contains(document.activeElement))) shut(WAIT); }, on);
  const indexOf = (e: Event) => links.indexOf((e.target as Element).closest('a') as HTMLAnchorElement);
  track.addEventListener('focusin', (e) => {
    if (!(e.target as Element).matches(':focus-visible')) return;
    pend = indexOf(e);
    ring = true;
    if (isOpen) { aim(pend); wake(); } else open(0);
  }, on);
  nav.addEventListener('focusout', (e) => { if (ring && !nav.contains(e.relatedTarget as Node)) shut(0); }, on);
  track.addEventListener('keydown', (e) => {
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    const go = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: links.length - 1 } as Record<string, number>)[e.key];
    if (go !== undefined) {
      e.preventDefault();
      const n = links[Math.max(0, Math.min(links.length - 1, go))];
      n.tabIndex = 0;
      n.focus();
    } else if (e.key === 'Escape') {
      (document.activeElement as HTMLElement).blur();
      shut(0);
    }
  }, on);
  track.addEventListener('pointerdown', (e) => { if (mouse(e) && !e.button) { pressed = true; wake(); } }, on);
  for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, () => { if (pressed) { pressed = false; wake(); } }, on);
  track.addEventListener('click', (e) => {
    const i = e.detail && near >= 0 && !ring ? near : indexOf(e); // the mark that pulls the marker takes the click
    if (i < 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation(); // the page router must not handle it too
    goTo(i, !e.detail); // from the keyboard, focus follows to the chapter
  }, on);

  // ---------- touch: a tap on the edge opens the list
  const list = (show: boolean) => {
    sheet.hidden = !show;
    tap.setAttribute('aria-expanded', String(show));
    if (show) rows[Math.max(0, here)]?.scrollIntoView({ block: 'center' });
  };
  tap.addEventListener('click', () => list(sheet.hidden === true), on);
  sheet.addEventListener('click', (e) => {
    const i = rows.indexOf((e.target as Element).closest('a') as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    list(false);
    goTo(i, !e.detail);
  }, on);
  document.addEventListener('pointerdown', (e) => { if (!sheet.hidden && !nav.contains(e.target as Node)) list(false); }, on);
  nav.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { list(false); tap.focus(); } }, on);

  // ---------- drawing
  let side = 0; // which side of the mark it was on
  const grown = () => Math.max(0, Math.min(1.3, (S.len.v - SIZE.free[0]) / (SIZE.locked[0] - SIZE.free[0]))) * (goal < 0 ? 0 : 1);
  const lead = () => Math.max(0, Math.min(TICKS, Math.round(S.at.v / tick))); // the tick under the pointer
  function size() {
    const [l, w] = !isOpen ? [0, SIZE.free[1]] : pressed ? SIZE.pressed : struck ? SIZE.locked : SIZE.free;
    S.len.t = l;
    S.wide.t = w;
  }
  function wake() {
    if (running || ac.signal.aborted) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now: number) {
    const ms = Math.min(64, now - last);
    last = now;
    if (jump) {
      const p = Math.min(1, (clock + ms - jump.at) / jump.ms);
      window.scrollTo({ top: jump.from + (jump.to - jump.from) * expressive(p), behavior: 'instant' });
      if (p >= 1) jump = null;
    }
    follow();
    const aimed = !isOpen ? goal : ring ? hot : held; // closing, it stays where it is
    if (aimed !== goal) { goal = aimed; struck = false; }
    size();
    S.at.t = ring && hot >= 0 ? cum[hot] * tick : rest;
    const x0 = S.at.v;
    for (let left = ms; left > 0; left -= 4) {
      const d = Math.min(4, left) / 1000;
      clock += d * 1000;
      if (reduce.matches) {
        S.open.v += Math.sign(S.open.t - S.open.v) * Math.min(Math.abs(S.open.t - S.open.v), d / 0.11);
        S.open.s = 0;
        for (const k of ['page', 'from', 'to', 'name', 'at', 'len', 'wide'] as const) S[k] = spring(S[k].t);
        ticks.forEach((t, k) => {
          const on = isOpen && k === lead();
          t.heat = t.lift = on ? 1 : 0;
          t.x = spring(on ? S.len.v - t.base : 0);
          t.w = on || t.baton ? 2 : 1;
        });
      } else {
        step(S.open, S.open.t ? K.open : K.close, d);
        for (const k of ['page', 'from', 'to'] as const) step(S[k], K.page, d);
        step(S.name, S.name.t ? K.name : K.close, d);
        if (ring) step(S.at, K.hop, d); // keys: it travels to the next chapter
        else {
          const { w, z } = held < 0 ? FREE : HOLD;
          qv -= (w * w * q + 2 * z * w * qv) * d;
          q += qv * d;
          S.at = { v: x0 + (rest + q - x0) * Math.min(1, 1 - (left - 4) / ms), t: rest, s: 0 }; // passing every tick on the way
        }
        // the hit: it reaches the mark, or has just gone past it
        const gap = goal < 0 ? 0 : S.at.v - cum[goal] * tick;
        if (isOpen && goal >= 0 && !struck && (Math.abs(gap) < 1.5 || gap * side < 0)) {
          struck = true;
          S.len.s += HIT[0];
          S.wide.s += HIT[1];
          ripple = { k: cum[goal], at: clock };
          size();
        }
        side = Math.sign(gap);
        for (const k of ['len', 'wide'] as const) step(S[k], isOpen ? K.grow : K.gone, d);
        const wave = ripple ? (clock - ripple.at) / RIPPLE.ms : 1;
        const front = RIPPLE.ticks * entrance(Math.min(1, wave));
        if (wave >= 1) ripple = null;
        const x = lead();
        const big = grown();
        ticks.forEach((t, k) => {
          const near = Math.abs(k - x) / (REACH + 2 * big); // it lifts more of its neighbors once it has grown
          let lift = isOpen && near < 1 ? Math.cos((near * Math.PI) / 2) ** 2 : 0;
          if (ripple) lift = Math.max(lift, RIPPLE.lift * (1 - wave) * Math.max(0, 1 - Math.abs(Math.abs(k - ripple.k) - front) / 2));
          t.lift = lift;
          t.heat = Math.max(lift, t.heat * Math.exp(-d / COOL));
          t.x.t = t.heat ** 1.3 * (SIZE.free[0] - 2 + 4 * big - t.base); // it sinks as it cools, so the trail tapers
          if (isOpen && k === x) t.x.t = S.len.v - t.base;
          step(t.x, K.rise, d);
          t.w += ((isOpen && k === x ? S.wide.v : t.baton ? 2 : 1) - t.w) * (1 - Math.exp(-d / 0.02));
        });
      }
      nameA += (S.name.t - nameA) * (1 - Math.exp(-d / 0.04));
    }
    draw();
    const busy = jump || !still(S.open) || !still(S.name) || !still(S.len) || !still(S.wide) || ripple || clock - born < BIRTH || Math.abs(S.name.t - nameA) > 0.005
      || [S.page, S.from, S.to, S.at].some((v) => Math.abs(v.v - v.t) > 0.05 || Math.abs(v.s) > 0.5)
      || (!ring && Math.abs(qv) > 3) || (!reduce.matches && ticks.some((t) => !still(t.x) || t.heat - t.lift > 0.005 || Math.abs(t.w - (t.lift === 1 ? S.wide.v : t.baton ? 2 : 1)) > 0.05));
    if (busy) raf = requestAnimationFrame(frame);
    else running = false;
  }
  const blue = (h: number) => {
    const p = (1 - Math.min(1, h)) * 2;
    const i = Math.min(1, Math.floor(p));
    return `rgb(${blues[i].map((c, k) => Math.round(c + (blues[i + 1][k] - c) * (p - i))).join()})`;
  };
  function draw() {
    const o = Math.max(0, S.open.v);
    const a = Math.min(1, o);
    const g = reduce.matches ? (o > 0 ? 1 : 0) : o; // the pane's height; with reduced motion it only fades
    glass.style.height = `${REST_H + (OPEN_H - REST_H) * g}px`;
    glass.style.opacity = reduce.matches && o > 0 ? String(a) : '1';
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, cv.width, cv.height);
    const px = (v: number) => Math.round(v * dpr) / dpr;
    const rect = (x: number, y: number, w: number, h: number, c: string, al: number) => {
      if (al <= 0.004 || h <= 0 || w <= 0) return;
      cx.globalAlpha = Math.min(1, al);
      cx.fillStyle = c;
      cx.fillRect(px(x), y, w, h);
    };
    u.forEach((n, i) => rect(L + cum[i] * tick, 0, n * tick - 2, 1, ink, 0.56 * (1 - a)));
    const sparse = tick < 5;
    const p = Math.min(1, (clock - born) / BIRTH);
    const top = lead();
    const n = Math.max(0, Math.min(W - 2, S.page.v));
    const page = Math.round(n / tick);
    const mid = (i: number) => px(L + i * tick - (i === TICKS ? 1 : 0)) + (ticks[i].baton ? 1 : 0.5); // the center of a tick
    ticks.forEach((t, i) => {
      if (isOpen && i === top && p < 1) return; // still the dot
      if (sparse && !t.baton && i % 2 && t.heat < 0.05 && i !== page) return;
      const w = Math.min(px(t.w), tick * 0.6);
      const h = Math.max(i === page ? 14 * g : 0, isOpen && i === top ? t.base + t.x.v : t.base * g + Math.max(-t.base, t.x.v) * Math.min(1, g));
      const lit = Math.min(1, t.heat * 1.5);
      const x = mid(i) - w / 2;
      rect(x, 0, w, h, ink, (i === page ? 1 : t.baton ? 0.64 : 0.36) * a * (1 - lit));
      rect(x, 0, w, h, blue(t.heat), lit * a);
    });
    // the dot on its way to becoming the tick under it
    if (isOpen && p < 1) {
      const e = entrance(p);
      const y = Math.max(0, bornY - DOT / 2) * (1 - e);
      const x = bornX + (mid(top) - L - bornX) * e;
      const w = S.wide.v;
      cx.globalAlpha = 1;
      cx.fillStyle = blue(1);
      cx.beginPath();
      cx.roundRect(L + x - w / 2, y, w, Math.max(0, S.len.v - y), (w / 2) * (1 - e));
      cx.fill();
    }
    // the page: what was read in ink, what is left of this chapter in blue. Open, its place is the white (or black) tick
    const from = Math.max(n + 2, S.from.v);
    rect(L, 0, n, 2, ink, 0.9);
    rect(L + from, 0, S.to.v - 2 - from, 2, accent, 1);
    rect(L + n, 0, 2, 2, accent, 1 - a);
    if (shown >= 0) {
      const el = names[shown];
      el.style.opacity = String(Math.min(1, nameA) * a);
      el.style.transform = `translateY(${(1 - S.name.v) * -8}px)`;
      el.classList.toggle('is-focus', ring && hot >= 0);
    }
  }

  // ---------- keep it in step with the page
  for (const ev of ['wheel', 'touchstart'] as const) window.addEventListener(ev, () => (jump = null), { passive: true, signal: ac.signal });
  window.addEventListener('scroll', wake, { passive: true, signal: ac.signal });
  window.addEventListener('resize', layout, on);
  const sizes = new ResizeObserver(layout);
  sections.forEach((s) => sizes.observe(s));
  sizes.observe(document.body);
  const theme = new MutationObserver(() => { colors(); wake(); });
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  colors();
  layout();
  follow();
  for (const k of ['page', 'from', 'to'] as const) S[k] = spring(S[k].t);

  return () => {
    ac.abort();
    sizes.disconnect();
    theme.disconnect();
    cancelAnimationFrame(raf);
    [tOpen, tShut, tAim, tCatch].forEach(clearTimeout);
  };
}
