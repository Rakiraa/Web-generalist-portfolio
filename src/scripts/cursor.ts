// Pointer modeled on azumbrunnen.me (an iPadOS-style pointer), rebuilt for this site with Carbon tokens.
// - Idle: a 36px thin ring with a small blue dot follows the mouse directly, with no lag.
// - Over text (the letters themselves, not blank space or icons) it becomes a 3px caret, 1.4 × the font size tall.
// - Over buttons, links, project rows and Lab stations the ring goes and only the dot stays, inverting the
//   colors beneath it (difference blend, 30% transparent). It acts as a magnet on a heavy body in
//   zero gravity: the dot is drawn toward the element's center, carries on past it and swings back until it rests.
//   The pull starts FIELD px outside the element, like an invisible field around it, and a click there counts too.
//   The further the mouse travelled to get there, the bigger the swing. In the Lab drawing the stage sends
//   'pointer:magnet' while a station is hovered.
// Mouse and trackpad only: touch devices keep the system behavior, and a touch turns the pointer off.

const TEXT = 'h1, h2, h3, h4, h5, h6, p, dd, dt, figcaption, blockquote';
const FIELD = 16; // px: how far the magnetic field reaches beyond the element's edges
const PULL = 0.85; // how much of the way from the mouse to the center the dot rests
const PULL_MAX = 28; // px: in wide elements (project rows) the dot never rests further than this from the mouse
const DRAG = 0.35; // inside an element, the share of each move the dot is late for: its weight
const HOLD = { w: 18, z: 0.3 }; // the magnet's spring: natural frequency (rad/s) and damping ratio. Slow and heavy
const FREE = { w: 30, z: 1 }; // letting go: straight back to the mouse, no swing, so pointing stays precise
const SWING_MAX = 30; // px past the resting point after a very long trip…
const SWING_TRIP = 380; // …and the trip (px) that brings about two thirds of it
const PAUSE_MS = 120; // a mouse this long still starts a new trip
const OVER = 'a[href], button:not(:disabled), [role="button"], .row';
const BLUE = '[data-head], .fc__link.is-hot'; // the head of a case page, and a case of Featured work while it is lit

export function mountCursor(): void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const root = document.documentElement;
  const el = document.createElement('div');
  el.className = 'pointer';
  el.setAttribute('aria-hidden', 'true');

  let x = 0;
  let y = 0;
  let seen = false; // nothing is drawn before the first mouse move
  let dead = false; // set by a touch
  let mode: 'circle' | 'text' | 'over' = 'circle';
  let textSize = 0;
  let frame = 0;

  let target: HTMLElement | null = null; // the element whose center attracts the dot
  let held: HTMLElement | null = null; // the element the physics is holding on to
  let gx = 0; // where the dot wants to rest: the mouse, or a point near the element's center
  let gy = 0;
  let qx = 0; // the dot's displacement from there, and its velocity (px/s)
  let qy = 0;
  let vx = 0;
  let vy = 0;
  let tripX = 0; // where the current trip of the mouse started
  let tripY = 0;
  let lastMove = 0;
  let pullFrame = 0;
  let pullTime = 0;
  let magnetEl: HTMLElement | null = null; // a station frame in the Lab drawing, while one is hovered

  // A modal <dialog> renders in the top layer, above every z-index. The pointer is a manual popover so it can
  // live in the top layer too; showing it again after a dialog opens puts it back on top of the stack.
  const layered = 'showPopover' in el;
  if (layered) el.setAttribute('popover', 'manual');
  const raise = () => {
    if (!layered || !el.isConnected) return;
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  };
  const attach = () => {
    if (!el.isConnected) document.body.appendChild(el);
    if (layered && !el.matches(':popover-open')) el.showPopover();
    root.classList.add('has-pointer');
  };
  // any dialog opening (or closing) anywhere on the page
  new MutationObserver((list) => {
    if (seen && !dead && list.some((m) => (m.target as Element).matches('dialog[open]'))) raise();
  }).observe(root, { subtree: true, attributeFilter: ['open'] });

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  // move the resting point to where it belongs now, and place the dot
  const follow = () => {
    const t = still.matches || !target?.isConnected ? null : target;
    let nx = x;
    let ny = y;
    if (t) {
      const r = t.getBoundingClientRect();
      const px = (r.left + r.width / 2 - x) * PULL;
      const py = (r.top + r.height / 2 - y) * PULL;
      const cap = Math.min(1, PULL_MAX / (Math.hypot(px, py) || 1));
      nx += px * cap;
      ny += py * cap;
    }
    if (still.matches) {
      qx = qy = vx = vy = 0;
    } else if (t !== held) {
      // caught or let go: the dot stays where it is and the forces take over
      qx += gx - nx;
      qy += gy - ny;
      if (t) {
        // it arrives with the momentum of the trip, enough to swing that far past the resting point
        const tx = x - tripX;
        const ty = y - tripY;
        const trip = Math.hypot(tx, ty);
        const swing = SWING_MAX * (1 - Math.exp(-trip / SWING_TRIP));
        const k = Math.sqrt(1 - HOLD.z * HOLD.z);
        const push = trip ? (swing * HOLD.w * Math.exp((HOLD.z * Math.acos(HOLD.z)) / k)) / trip : 0;
        vx += tx * push;
        vy += ty * push;
      }
      tripX = x;
      tripY = y;
    } else if (t) {
      qx -= (nx - gx) * DRAG;
      qy -= (ny - gy) * DRAG;
    }
    held = t;
    gx = nx;
    gy = ny;
    el.style.left = `${gx + qx}px`;
    el.style.top = `${gy + qy}px`;
  };

  // spring and damper, in small fixed steps so the swing is the same at any frame rate
  const swing = (now: number) => {
    pullFrame = 0;
    const { w, z } = held ? HOLD : FREE;
    const time = Math.min(0.1, (now - pullTime) / 1000);
    const n = Math.max(1, Math.ceil(time * 480));
    const dt = time / n;
    for (let i = 0; i < n; i++) {
      vx -= (w * w * qx + 2 * z * w * vx) * dt;
      vy -= (w * w * qy + 2 * z * w * vy) * dt;
      qx += vx * dt;
      qy += vy * dt;
    }
    pullTime = now;
    const settled = Math.hypot(qx, qy) < 0.1 && Math.hypot(vx, vy) < 3;
    if (settled) qx = qy = vx = vy = 0;
    follow();
    // a station's frame moves with the camera, so keep going while one holds the dot
    if (!settled || (held && held === magnetEl)) pullFrame = requestAnimationFrame(swing);
  };
  const attract = () => {
    if (pullFrame || (!held && !qx && !qy)) return;
    pullTime = performance.now();
    pullFrame = requestAnimationFrame(swing);
  };

  const circle = () => {
    target = null;
    mode = 'circle';
    textSize = 0;
    el.classList.remove('is-text', 'is-over');
  };

  const over = (t: HTMLElement) => {
    target = t;
    if (mode === 'over') return;
    mode = 'over';
    textSize = 0;
    el.classList.remove('is-text');
    el.classList.add('is-over');
  };

  const text = (t: Element) => {
    const size = parseFloat(getComputedStyle(t).fontSize) || 16;
    target = null;
    if (mode === 'text' && size === textSize) return;
    mode = 'text';
    textSize = size;
    el.classList.remove('is-over');
    el.classList.add('is-text');
    // the box keeps its idle size; the dot inside stretches to the caret height (see .pointer.is-text::after)
    el.style.setProperty('--caret-h', `${size * 1.4}px`);
  };

  // the element whose letters sit under the point, or null over blank space, icons, images and the canvas
  const range = document.createRange();
  type CaretDoc = Document & {
    caretPositionFromPoint?: (px: number, py: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (px: number, py: number) => Range | null;
  };
  const glyphAt = (px: number, py: number): Element | null => {
    const d = document as CaretDoc;
    let node: Node | null = null;
    let offset = 0;
    if (d.caretPositionFromPoint) {
      const pos = d.caretPositionFromPoint(px, py);
      if (pos) ({ offsetNode: node, offset } = pos);
    } else if (d.caretRangeFromPoint) {
      const r = d.caretRangeFromPoint(px, py);
      if (r) { node = r.startContainer; offset = r.startOffset; }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const len = node.textContent?.length ?? 0;
    for (const o of [offset - 1, offset]) {
      if (o < 0 || o >= len) continue;
      range.setStart(node, o);
      range.setEnd(node, o + 1);
      for (const r of range.getClientRects()) {
        if (r.width > 0 && px >= r.left - 1 && px <= r.right + 1 && py >= r.top && py <= r.bottom) return node.parentElement;
      }
    }
    return null;
  };

  // a link, button, row or station frame that attracts the dot; links inside running text don't
  const magnetic = (node: Element | null): HTMLElement | null => {
    const t = node?.closest<HTMLElement>(OVER) ?? null;
    return t && !t.parentElement?.closest(TEXT) ? t : null;
  };

  // the closest one whose field reaches the point. Sampling around the point (rather than measuring every element)
  // skips whatever is hidden or covered, for example by a modal. The canvases handle their own hits.
  const near = (node: Element | null, px: number, py: number): HTMLElement | null => {
    if (!node || node.closest('canvas, [data-canvas], [aria-disabled="true"], input, textarea, select, label')) return null;
    let best: HTMLElement | null = null;
    let min = FIELD;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 4;
      const d = i < 8 ? FIELD / 2 : FIELD;
      const t = magnetic(document.elementFromPoint(px + Math.cos(a) * d, py + Math.sin(a) * d));
      if (!t || t === best) continue;
      const r = t.getBoundingClientRect();
      const gap = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
      if (gap <= min) {
        min = gap;
        best = t;
      }
    }
    return best;
  };

  // what sits under the pointer decides its shape; links inside running text read as text
  const resolve = (node: Element | null) => {
    if (document.querySelector('.door')) return; // it keeps its shape until the page is there
    el.classList.toggle('is-on-blue', !!node?.closest(BLUE));
    if (magnetEl && node?.closest('[data-canvas]')) {
      over(magnetEl);
      return;
    }
    const overT = magnetic(node);
    if (overT) {
      over(overT);
      return;
    }
    const hit = node?.closest('[aria-disabled="true"]') ? null : glyphAt(x, y);
    const field = hit ? null : near(node, x, y);
    if (hit) text(hit);
    else if (field) over(field);
    else if (mode !== 'circle') circle();
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (dead || e.pointerType === 'touch') return;
      if (!seen || e.timeStamp - lastMove > PAUSE_MS) {
        tripX = seen ? x : e.clientX;
        tripY = seen ? y : e.clientY;
      }
      lastMove = e.timeStamp;
      x = e.clientX;
      y = e.clientY;
      if (!seen) {
        seen = true;
        gx = x;
        gy = y;
        attach();
      }
      el.classList.remove('is-out');
      resolve(e.target as Element);
      follow();
      attract();
    },
    { passive: true },
  );

  // a click inside the field goes to the element that attracts the dot (not after a drag or a text selection)
  let downX = 0;
  let downY = 0;
  document.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; }, { passive: true });
  document.addEventListener(
    'click',
    (e) => {
      if (!seen || dead || !e.isTrusted || !e.detail || e.button) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4 || getSelection()?.isCollapsed === false) return;
      const node = e.target as Element;
      if (magnetic(node) || node.closest(OVER) || glyphAt(e.clientX, e.clientY)) return;
      const t = near(node, e.clientX, e.clientY);
      if (!t || !t.matches('a[href], button, [role="button"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      t.focus({ preventScroll: true });
      const { clientX, clientY, metaKey, ctrlKey, shiftKey, altKey } = e;
      t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX, clientY, metaKey, ctrlKey, shiftKey, altKey }));
    },
    { capture: true },
  );

  // the page moves under a still mouse, or another page comes in: re-check the shape
  const check = () => {
    if (!seen || dead || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      resolve(document.elementFromPoint(x, y));
      follow();
      attract();
    });
  };
  window.addEventListener('scroll', check, { passive: true });
  document.addEventListener('astro:page-load', check);
  document.addEventListener('door:land', check);

  document.addEventListener('pointer:magnet', (e) => {
    if (dead) return;
    magnetEl = (e as CustomEvent<{ el: HTMLElement | null }>).detail.el;
    if (!seen) return;
    resolve(document.elementFromPoint(x, y));
    follow();
    attract();
  });

  // leaving the window hides it, like the system cursor
  document.addEventListener('mouseout', (e) => {
    if (e.relatedTarget || !seen) return;
    circle();
    el.classList.add('is-out');
  });

  window.addEventListener(
    'touchstart',
    () => {
      dead = true;
      circle();
      el.remove();
      root.classList.remove('has-pointer');
    },
    { passive: true, once: true },
  );

  // Work ⇄ About swaps <body> and the <html> attributes: put the pointer back and re-check what is under it
  document.addEventListener('astro:after-swap', () => {
    if (dead || !seen) return;
    attach();
    resolve(document.elementFromPoint(x, y));
    follow();
    attract();
  });
}
