// Small tools shared by the two blocks of the Work page: easing, one clock, tweens, text widths, a sharp canvas
// and the colours of the theme (always read from the Carbon tokens of the page).

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const B = rgb(b);
  return '#' + rgb(a).map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
};

// ---------- Carbon motion: curves and durations (ms)
const bezier = (x1, y1, x2, y2) => (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 12; i++) {
    const q = 1 - u;
    const x = 3 * q * q * u * x1 + 3 * q * u * u * x2 + u * u * u - t;
    if (Math.abs(x) < 1e-5) break;
    u = clamp(u - x / Math.max(0.02, 3 * q * q * x1 + 6 * q * u * (x2 - x1) + 3 * u * u * (1 - x2)), 0, 1);
  }
  const q = 1 - u;
  return 3 * q * q * u * y1 + 3 * q * u * u * y2 + u * u * u;
};
export const EASE = { std: bezier(0.2, 0, 0.38, 0.9), exp: bezier(0.4, 0.14, 0.3, 1), enter: bezier(0, 0, 0.38, 0.9) };
export const MS = { tick: 70, press: 110, answer: 150, list: 240, pass: 400, door: 560, arrive: 700 };

// ---------- one clock for everything that moves. It runs only while something needs the next picture
export const clock = { now: 0, still: false };
export const loop = (() => {
  const frames = new Set();
  let id = 0;
  let last = 0;
  const go = (now) => {
    id = 0;
    clock.now += last ? Math.min(50, now - last) : 16;
    last = now;
    let more = false;
    [...frames].forEach((f) => {
      if (f()) more = true;
    });
    if (more) wake();
    else last = 0;
  };
  const wake = () => {
    if (!id) id = requestAnimationFrame(go);
  };
  return { add: (f) => (frames.add(f), wake()), cut: (f) => frames.delete(f), wake };
})();

// named values on their way from a to b
export const tweens = () => {
  const T = {};
  const value = (k, d = 0) => {
    const t = T[k];
    if (!t) return d;
    const u = t.d ? (clock.now - t.t0) / t.d : 1;
    return u >= 1 ? t.b : u <= 0 ? t.a : t.a + (t.b - t.a) * t.e(u);
  };
  return {
    value,
    goal: (k, d = 0) => (T[k] ? T[k].b : d),
    set: (k, b) => (T[k] = { a: b, b, d: 0, t0: 0, e: EASE.std }),
    to: (k, b, d = MS.press, e = EASE.std, wait = 0) => {
      if (T[k] && T[k].b === b) return;
      T[k] = { a: value(k), b, d: clock.still ? 0 : d, t0: clock.now + (clock.still ? 0 : wait), e };
    },
    busy: () => Object.values(T).some((t) => t.d && clock.now < t.t0 + t.d),
  };
};

// a choice that has to be meant: it counts only after the pointer has stayed on it
export const dwell = () => {
  let w = null;
  return {
    on: (key, ms, f) => {
      w = { key, due: w && w.key === key ? w.due : clock.now + ms, f };
    },
    off: () => (w = null),
    tick: () => {
      if (w && clock.now >= w.due) {
        const { f } = w;
        w = null;
        f();
      }
      return !!w;
    },
  };
};

// ---------- text. Widths are measured at 100 px once and scaled
export const FONT = "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif";
const ruler = document.createElement('canvas').getContext('2d');
let widths = {};
export const textWidth = (s, size, weight = 400) => {
  const key = weight + '|' + s;
  if (!(key in widths)) {
    ruler.font = `${weight} 100px ${FONT}`;
    widths[key] = ruler.measureText(s).width / 100;
  }
  return widths[key] * size;
};
/** the page is measured with its own typeface, so everything waits for it (never longer than two seconds) */
export const fontsReady = () =>
  Promise.race([
    Promise.all([300, 400].map((w) => document.fonts.load(`${w} 20px 'IBM Plex Sans'`, 'Aa1é'))).catch(() => {}),
    new Promise((ok) => setTimeout(ok, 2000)),
  ]).then(() => {
    widths = {};
  });

// ---------- a canvas as sharp as the screen, in the units of the page, and the few things the drawings need
const shape = (c) => ({
  moveTo: (x, y) => c.moveTo(x, y),
  lineTo: (x, y) => c.lineTo(x, y),
  rect: (x, y, w, h) => c.rect(x, y, w, h),
  closePath: () => c.closePath(),
  curve: (x1, y1, x2, y2, x, y) => c.bezierCurveTo(x1, y1, x2, y2, x, y),
  // ovals and arcs start with a move of their own, so no line runs from the last point
  oval: (x, y, a, b) => {
    c.moveTo(x + a, y);
    c.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
  },
  arc: (x, y, r, a, b, back) => {
    c.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
    c.arc(x, y, r, a, b, back);
  },
});
export const sheet = (cv, W, H) => {
  const d = Math.min(devicePixelRatio || 1, 3);
  const w = Math.round(W * d);
  const h = Math.round(H * d);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
  }
  const c = cv.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, W, H);
  const p = shape(c);
  return {
    c,
    stroke: (color, width, f) => {
      c.beginPath();
      f(p);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    },
    fill: (color, f) => {
      c.beginPath();
      f(p);
      c.fillStyle = color;
      c.fill();
    },
    clip: (f, inner) => {
      c.save();
      c.beginPath();
      f(p);
      c.clip();
      inner();
      c.restore();
    },
    alpha: (a, inner) => {
      if (a <= 0) return;
      const was = c.globalAlpha;
      c.globalAlpha = was * a;
      inner();
      c.globalAlpha = was;
    },
  };
};

// ---------- colours: Carbon tokens only, read again whenever the page changes its theme
export const palette = () => {
  const style = getComputedStyle(document.documentElement);
  const token = (name) => {
    ruler.fillStyle = '#000000';
    ruler.fillStyle = style.getPropertyValue(`--cds-${name}`).trim();
    return ruler.fillStyle; // always #rrggbb
  };
  const brand = token('background-brand');
  const onBrand = token('text-on-color');
  return {
    ground: token('background'),
    band: token('layer-01'),
    line: token('border-subtle-01'),
    quiet: token('border-strong-01'),
    helper: token('text-helper'),
    second: token('text-secondary'),
    text: token('text-primary'),
    link: token('link-primary'),
    brand,
    onBrand,
    onBrandQuiet: mix(brand, onBrand, 0.64),
  };
};
export const onTheme = (f) => {
  const seen = new MutationObserver(f);
  seen.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => seen.disconnect();
};
