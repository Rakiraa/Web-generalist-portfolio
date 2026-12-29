// Five line drawings, one for each case study. p goes from 0, the problem, to 1, what the work changed.
// Every drawing lives in a box of 288 by 144 and is made of the same lines, so it can be a small picture in a cell
// or fill a page.
import { clamp, EASE, lerp, smooth } from './kit.js';

export const BOX = { w: 288, h: 144 };
const TAU = Math.PI * 2;
// the part of the way from a to b, with its own ease
const part = (p, a, b, e = EASE.std) => e(clamp((p - a) / (b - a), 0, 1));
// a pen that draws the box at any place and size. c: a = main line, b = quiet line, g = ground
const penAt = (k, x, y, s, c, w) => {
  const at = (q) => ({
    moveTo: (a, b) => q.moveTo(x + a * s, y + b * s),
    lineTo: (a, b) => q.lineTo(x + a * s, y + b * s),
    rect: (a, b, m, n) => q.rect(x + a * s, y + b * s, m * s, n * s),
    closePath: () => q.closePath(),
    curve: (a, b, m, n, e, f) => q.curve(x + a * s, y + b * s, x + m * s, y + n * s, x + e * s, y + f * s),
    oval: (a, b, m, n) => q.oval(x + a * s, y + b * s, m * s, n * s),
    arc: (a, b, r, from, to, back) => q.arc(x + a * s, y + b * s, r * s, from, to, back),
  });
  const through = (points, shut) => (q) => {
    points.forEach(([a, b], i) => (i ? q.lineTo(a, b) : q.moveTo(a, b)));
    if (shut) q.closePath();
  };
  const d = {
    c,
    line: (f, quiet, wide = 1) => k.stroke(quiet ? c.b : c.a, w * wide, (q) => f(at(q))),
    fill: (f, colour = c.a) => k.fill(colour, (q) => f(at(q))),
    alpha: (a, inner) => k.alpha(a, inner),
    clip: (f, inner) => k.clip((q) => f(at(q)), inner),
  };
  d.poly = (points, quiet, shut, wide) => d.line(through(points, shut), quiet, wide);
  d.solid = (points, colour = c.g) => d.fill(through(points, true), colour);
  return d;
};
const box = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
// a rectangle with round corners
const round = (x, y, w, h, r) => (q) => {
  const k = r * 0.4477; // from the corner to the handle of a quarter of a circle
  q.moveTo(x + r, y);
  q.lineTo(x + w - r, y);
  q.curve(x + w - k, y, x + w, y + k, x + w, y + r);
  q.lineTo(x + w, y + h - r);
  q.curve(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h);
  q.lineTo(x + r, y + h);
  q.curve(x + k, y + h, x, y + h - k, x, y + h - r);
  q.lineTo(x, y + r);
  q.curve(x, y + k, x + k, y, x + r, y);
  q.closePath();
};

// ---- 1. six people look one way, and one looks another way. That one has an idea: the idea fills the whole head, and the
// others turn, one after the other, to look where it looks
// A head in profile, 100 wide and 136 high, that looks to the right. Two numbers are a line, six are a curve
const HEAD = [
  [31, 136],
  [31, 119],
  [31, 107, 27, 101, 20, 94], // the neck, and the back of the head
  [9, 83, 3, 70, 3, 53],
  [3, 25, 25, 3, 53, 3],
  [73, 3, 87, 17, 87, 37], // the forehead
  [87, 44, 87.4, 48, 88.4, 50.6],
  [96.4, 71], // the nose
  [97.8, 74.6, 96.4, 77, 93, 77],
  [90.4, 77],
  [89, 77, 88.6, 78, 88.8, 79.4],
  [89.1, 81.6, 90.6, 82.8, 90.6, 84.8], // the lips
  [90.6, 86.4, 89.7, 87.4, 88.6, 87.8],
  [89.7, 88.6, 90.2, 90, 90, 91.6],
  [89.8, 93.8, 88, 95.2, 88, 97.8],
  [88, 103], // the chin, and the neck again
  [88, 109.5, 84, 114, 77.5, 114],
  [70, 114],
  [65, 114, 62, 117, 62, 122],
  [62, 136],
];
const think = (d, p) => {
  const N = 7,
    s = 0.88,
    y = 12,
    step = 31 * s, // the width of a neck, so that the necks stand side by side
    first = 7.5 + 47 * s,
    wait = 0.16,
    turn = 0.4,
    head =
      (x, way = 1) =>
      (q) =>
        HEAD.forEach((v, i) => {
          const at = v.map((n, k) => (k % 2 ? y + n * s : x + (n - 50) * s * way));
          i ? (at.length > 2 ? q.curve(...at) : q.lineTo(...at)) : q.moveTo(...at);
        });
  // the nearest one turns first. Way: -1 looks to the left, 1 to the right, and 0 is the moment between
  const others = [...Array(N - 1).keys()].map((i) => {
    const from = wait + (i * (1 - wait - turn)) / (N - 2);
    return { x: first + (N - 2 - i) * step, way: lerp(-1, 1, part(p, from, from + turn, EASE.exp)) };
  });
  // each one covers the back of the next, so that every face is seen
  [...others.filter((o) => o.way < 0).reverse(), ...others.filter((o) => o.way >= 0)].forEach(({ x, way }) => {
    d.fill(head(x, way), d.c.g);
    d.line(head(x, way));
  });
  const X = first + (N - 1) * step + 26,
    idea = lerp(5.5, 100, part(p, 0, 0.4)) * s;
  d.fill(head(X), d.c.g);
  d.clip(head(X), () => d.fill((q) => q.oval(X - 4 * s, y + 46 * s, idea, idea)));
  d.line(head(X));
};

// ---- 2. a wide page finds the width of a hand. What is inside goes first and the frame follows, so nothing is ever cut,
// and the bar of the browser becomes the speaker of a phone
const mobile = (d, p) => {
  const f = part(p, 0.2, 0.9),
    F = [lerp(34, 109, f), lerp(24, 4, f), lerp(220, 70, f), lerp(116, 136, f)],
    hero = part(p, 0.1, 0.8),
    y = F[1] + lerp(13, 9, f),
    m = lerp(110, 10, part(p, 0.1, 0.8));
  d.line(round(...F, lerp(0, 9, f)));
  d.poly([[144 - m, y], [144 + m, y]], 1);
  d.poly(box(lerp(46, 117, hero), lerp(49, 22, hero), lerp(196, 54, hero), lerp(34, 30, hero)), 1, 1);
  [0, 1, 2].forEach((i) => {
    const e = part(p, i * 0.05, 0.7 + i * 0.05),
      b = box(lerp(46 + i * 68, 117, e), lerp(94, 59 + i * 25, e), lerp(60, 54, e), lerp(34, 18, e));
    d.solid(b);
    d.poly(b, 0, 1);
  });
};

// ---- 3. a path with detours becomes the short way
const path = (d, p) => {
  const e = part(p, 0, 1, EASE.exp),
    P = (t) => {
      const k = smooth(0, 0.16, t) * smooth(0, 0.16, 1 - t),
        a = TAU * 3 * t,
        r = 32;
      return [lerp(20 + 248 * t + r * Math.sin(a) * k, 20 + 248 * t, e), lerp(72 - r * Math.cos(a) * k, 72, e)];
    };
  d.line(
    (q) => {
      for (let i = 0; i <= 240; i++) {
        const [x, y] = P(i / 240);
        i ? q.lineTo(x, y) : q.moveTo(x, y);
      }
    },
    0,
    1,
  );
  [0.25, 0.5, 0.75].forEach((t) => {
    const [x, y] = P(t);
    d.fill((q) => q.oval(x, y, 4.5, 4.5), d.c.g);
    d.line((q) => q.oval(x, y, 4.5, 4.5));
  });
  const [x0, y0] = P(0),
    [x1, y1] = P(1);
  d.fill((q) => q.oval(x0, y0, 7, 7), d.c.g);
  d.line((q) => q.oval(x0, y0, 7, 7));
  d.fill((q) => q.oval(x1, y1, 7, 7));
};

// ---- 4. one square, twelve of the same family
const GLYPH = [
  (d, x, y) => d.fill((q) => q.oval(x, y, 9, 9)),
  (d, x, y) =>
    d.line((q) => {
      q.oval(x, y, 9, 9);
      q.oval(x, y, 4, 4);
    }),
  (d, x, y) =>
    d.solid(
      [
        [x - 9, y + 9],
        [x + 9, y + 9],
        [x, y - 9],
      ],
      d.c.a,
    ),
  (d, x, y) =>
    d.line((q) => {
      for (let i = -8; i <= 8; i += 4) {
        q.moveTo(x - 9, y + i);
        q.lineTo(x + 9, y + i);
      }
    }),
  (d, x, y) =>
    d.solid(
      [
        [x, y - 10],
        [x + 10, y],
        [x, y + 10],
        [x - 10, y],
      ],
      d.c.a,
    ),
  (d, x, y) => d.fill((q) => [-6, 0, 6].forEach((a) => [-6, 0, 6].forEach((b) => q.oval(x + a, y + b, 1.7, 1.7)))),
  (d, x, y) =>
    d.line(
      (q) => {
        q.moveTo(x - 9, y);
        q.lineTo(x + 9, y);
        q.moveTo(x, y - 9);
        q.lineTo(x, y + 9);
      },
      0,
      2,
    ),
  (d, x, y) =>
    d.clip(
      (q) => q.rect(x - 10, y - 10, 10, 20),
      () => d.fill((q) => q.oval(x, y, 9, 9)),
    ),
  (d, x, y) =>
    d.line((q) =>
      [0, 5, 10].forEach((a) => {
        q.moveTo(x - 9 + a, y + 9);
        q.lineTo(x - 9 + a, y - 9 + a);
        q.lineTo(x + 9, y - 9 + a);
      }),
    ),
  (d, x, y) => d.solid(box(x - 8, y - 8, 16, 16), d.c.a),
  (d, x, y) =>
    d.line((q) =>
      [-6, 0, 6].forEach((a) => {
        q.moveTo(x + a, y - 9);
        q.lineTo(x + a, y + 9);
      }),
    ),
  (d, x, y) =>
    d.line((q) => {
      q.moveTo(x - 9, y + 9);
      q.lineTo(x + 9, y - 9);
      q.moveTo(x - 9, y);
      q.lineTo(x, y - 9);
      q.moveTo(x, y + 9);
      q.lineTo(x + 9, y);
    }),
];
const twelve = (d, p) => {
  // the square gets the size of its children, parts into two rows, and each row slides open
  const s = lerp(96, 40, part(p, 0, 0.3)),
    mid = lerp(68, 72, part(p, 0, 0.3)), // at both ends it stands on the same line
    v = part(p, 0.22, 0.46),
    h = part(p, 0.4, 0.82, EASE.exp),
    L = GLYPH.map((g, i) => ({
      g,
      i,
      u: Math.abs((i % 6) - 2.5),
      x: ((i % 6) - 2.5) * 48,
      y: (Math.floor(i / 6) - 0.5) * 48,
    })).sort((a, b) => b.u - a.u);
  L.forEach(({ g, u, x, y }) => {
    const cx = 144 + x * h,
      cy = mid + y * v;
    d.solid(box(cx - s / 2, cy - s / 2, s, s));
    d.poly(box(cx - s / 2, cy - s / 2, s, s), 0, 1);
    const a = part(p, 0.62 + (2.5 - u) * 0.05, 0.84 + (2.5 - u) * 0.05);
    if (a > 0) d.alpha(a, () => g(d, cx, cy));
  });
  const c = 1 - part(p, 0, 0.16);
  if (c > 0)
    d.alpha(c, () => {
      d.poly(box(120, 44, 48, 48), 1, 1);
      [
        [96, 20, 120, 44],
        [192, 20, 168, 44],
        [96, 116, 120, 92],
        [192, 116, 168, 92],
      ].forEach(([x, y, m, n]) =>
        d.poly(
          [
            [x, y],
            [m, n],
          ],
          1,
        ),
      );
    });
};

// ---- 5. loose cabinets close into one run
const kitchen = (d, p) => {
  const U = 33,
    O = [94, 43],
    at = ([x, y, z]) => [O[0] + (x - y) * U * 0.866, O[1] + (x + y) * U * 0.5 - z * U],
    solid = (x, y, z, w, dp, h, front) => {
      const v = (a, b, c) => at([x + a, y + b, z + c]),
        T = [v(0, 0, h), v(w, 0, h), v(w, dp, h), v(0, dp, h)],
        F = [v(0, dp, h), v(w, dp, h), v(w, dp, 0), v(0, dp, 0)],
        S = [v(w, 0, h), v(w, dp, h), v(w, dp, 0), v(w, 0, 0)];
      [T, F, S].forEach((f) => {
        d.solid(f);
        d.poly(f, 0, 1);
      });
      if (front) front((a, c) => v(a * w, dp, c * h));
    };
  const door = (f) => d.poly([f(0.8, 0.72), f(0.8, 0.46)]),
    draws = (f) => [0.36, 0.68].forEach((h) => d.poly([f(0, h), f(1, h)], 1)),
    oven = (f) => d.poly([f(0.16, 0.18), f(0.84, 0.18), f(0.84, 0.7), f(0.16, 0.7)], 1, 1);
  const B = [
      [0, -0.5, -0.1, 0.02],
      [1, -0.34, 0.62, -0.12],
      [2, 0.3, -0.5, 0.3],
      [3, 0.2, 0.3, 0.25],
    ],
    F = [door, draws, oven, door];
  B.forEach(([x, a, b, c], i) => {
    const e = part(p, 0.04 + i * 0.08, 0.56 + i * 0.08);
    solid(x + lerp(a, 0, e), lerp(b, 0, e), lerp(c, 0, e), 1, 1, 1.12, F[i]);
  });
  const t = part(p, 0.66, 1, EASE.enter),
    z = lerp(1.72, 1.12, t),
    a = part(p, 0.5, 0.72);
  if (a > 0) d.alpha(a, () => solid(-0.04, 0, z, 4.08, 1.06, 0.1));
};

/** the lowest line of a solved drawing, so that it can stand on a line of text. The path keeps the middle of its box */
export const FOOT = { think: 131.7, mobile: 140, path: 140, twelve: 116, kitchen: 125.5 };
const DRAWINGS = { think, mobile, path, twelve, kitchen };
/** pen: from sheet(). x, y, s: where and how large. colours: { a: main line, b: quiet line, g: ground } */
export const draw = (name, pen, x, y, s, colours, width, p) =>
  DRAWINGS[name](penAt(pen, x, y, s, colours, width), clamp(p, 0, 1));
