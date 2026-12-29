// The calendar of weeks. One dot is one week and a row is a year; on a phone a row is half a year. The more projects a
// week has, the larger its dot. When a phone scrolls, the calendar folds into one line that stays at the top.
// paintWeeks() draws it on a canvas from a plain list of shapes, so the picture is the same at any moment of a movement.
import { clamp, FONT, lerp, mix } from './kit.js';

const DAY = 864e5;
const WEEK = 7 * DAY;
const START = Date.UTC(2016, 7, 1); // Monday, 1 August 2016: the first role
const FIRST_YEAR = 2016;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const short = (m) => MONTHS[m].slice(0, 3);

/** this week in São Paulo. A new dot appears every Monday */
export const thisWeek = () => Math.floor((Date.now() - 3 * 36e5 - START) / WEEK);
const date = (i) => new Date(START + i * WEEK);
// the first Monday of a month, and the last week that begins in it
const firstOf = ([y, m]) => Math.floor((Date.UTC(y, m - 1, 1) - START + 6 * DAY) / WEEK);
const lastOf = ([y, m]) => firstOf(m === 12 ? [y + 1, 1] : [y, m + 1]) - 1;
/** first and last week of something that goes from one month to another. No last month: it goes on today */
export const span = (from, to, now) => [clamp(firstOf(from), 0, now), to ? Math.min(lastOf(to), now) : now];

export const sayWeek = (i) => `${date(i).getUTCDate()} ${short(date(i).getUTCMonth())} ${date(i).getUTCFullYear()}`;
export const sayMonth = (i, long) => `${long ? MONTHS[date(i).getUTCMonth()] : short(date(i).getUTCMonth())} ${date(i).getUTCFullYear()}`;

export const calendar = (count) =>
  Array.from({ length: count }, (_, i) => {
    const d = date(i);
    const y = d.getUTCFullYear();
    return { i, y, c: Math.floor(Math.round((d - Date.UTC(y, 0, 1)) / DAY) / 7) };
  });

// ---------- where every week stands
export const geometry = (w, phone, weeks) => {
  const G = phone
    ? { phone, w, L: 26, top: 26, rp: 10, nc: 27, bar: 52, unit: 1.7, r0: 0.75, r1: 1.1 }
    : { phone, w, L: 56, top: 28, rp: 14, nc: 53, bar: 72, r0: 0.9, r1: 1.3 };
  G.px = (w - G.L) / G.nc;
  if (!phone) G.unit = clamp(G.px / 27.3, 0.5, 1) * 2.35;
  G.row = (k) => (phone ? (k.y - FIRST_YEAR) * 2 + (k.c > 25 ? 1 : 0) - 1 : k.y - FIRST_YEAR);
  G.col = (k) => (phone ? k.c - (k.c > 25 ? 26 : 0) : k.c);
  G.rows = G.row(weeks[weeks.length - 1]) + 1; // one more every January
  G.x = (k) => G.L + (G.col(k) + 0.5) * G.px;
  G.y = (k) => G.top + (G.row(k) + 0.5) * G.rp;
  G.h = G.top + G.rows * G.rp + (phone ? 10 : 6);
  G.line = G.h - (phone ? 32 : 48); // where the folded line lies
  return G;
};
export const dotSize = (G, projects, role) => (projects > 0 ? G.unit * Math.sqrt(projects) : role ? G.r1 : G.r0);
/** a week on its way from the calendar to the single line */
export const placeOf = (G, weeks, i, fold) => {
  const k = weeks[i];
  if (!fold) return [G.x(k), G.y(k)];
  return [lerp(G.x(k), ((i + 0.5) / weeks.length) * G.w, fold), lerp(G.y(k), G.line, fold)];
};

// ---------- the picture
const n2 = (v) => Math.round(v * 100) / 100;
const disc = (x, y, r) => `M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0z`;
const bar = (x, y, w, h) => `M${n2(x)} ${n2(y)}h${n2(w)}v${n2(h)}h${n2(-w)}z`;

/**
 * weeks, G    from calendar() and geometry()
 * colours     from palette()
 * fold        0 is the calendar, 1 the single line
 * size, lit   for each week: how large its dot is, and how much it belongs to the answer (0 to 1)
 * band        the chosen time, [first, last + 1], with its strength in bandOn and the one of its two ends in endsOn
 * hand        the week under the pointer: { i, x, y, r, on }
 * seconds     of the minute, drawn around this week
 * head        [x, y] while the calendar is being written
 */
const shapes = ({ weeks, G, colours, fold: f, size, lit, band, bandOn, endsOn, hand, seconds, head, sweep }) => {
  const list = [];
  const path = (d, more) => d && list.push({ d, ...more });
  const word = (x, y, s, colour, more) => list.push({ s, x: n2(x), y: n2(y), fill: colour, ...more });
  const N = weeks.length;
  const { phone } = G;
  const at = (i) => placeOf(G, weeks, i, f);
  const pitch = lerp(G.px, G.w / N, f);

  // the chosen stretch of time, drawn the way text is selected
  const tall = lerp(phone ? 13 : G.rp - 11, phone ? 20 : 28, f);
  if (band && bandOn > 0 && band[1] > band[0]) {
    let d = '';
    if (f >= 1) d = bar((band[0] / N) * G.w, G.line - tall / 2, ((band[1] - band[0]) / N) * G.w, tall);
    else {
      const end = Math.min(N, Math.ceil(band[1]));
      for (let i = Math.max(0, Math.floor(band[0])); i < end; ) {
        const row = G.row(weeks[i]);
        let j = i;
        while (j + 1 < end && G.row(weeks[j + 1]) === row) j++;
        const x0 = at(i)[0] - pitch / 2 + (Math.max(band[0], i) - i) * pitch;
        const x1 = at(j)[0] - pitch / 2 + (Math.min(band[1], j + 1) - j) * pitch;
        d += bar(x0, at(i)[1] - tall / 2, x1 - x0, tall);
        i = j + 1;
      }
    }
    path(d, { fill: colours.band, o: bandOn });
  }

  // the weeks, in a few steps between quiet and lit
  const thin = lerp(1, phone ? 0.34 : 0.5, f);
  const held = hand && hand.on > 0.5;
  const steps = {};
  for (let i = 0; i < N; i++) {
    if ((held && i === hand.i) || (i === N - 1 && !head)) continue;
    const [x, y] = at(i);
    const k = Math.round(lit[i] * 6) / 6;
    (steps[k] = steps[k] || []).push(disc(x, y, Math.max(size[i] * thin, phone ? 0.5 : 0.75)));
  }
  if (hand && hand.on > 0 && !f) path(bar(hand.x - 0.5, phone ? 20 : 26, 1, hand.y - (phone ? 20 : 26)), { fill: colours.brand, o: hand.on });
  Object.keys(steps)
    .sort((a, b) => a - b)
    .forEach((k) => path(steps[k].join(''), { fill: mix(colours.line, colours.lit, +k) }));
  if (held) {
    const [x, y] = f ? at(hand.i) : [hand.x, hand.y];
    path(disc(x, y, Math.max(hand.r, phone ? 4 : 6)), { fill: colours.brand });
  }
  // this week, still being written: a ring that closes once a minute
  if (!head && !(held && hand.i === N - 1)) {
    const [x, y] = at(N - 1);
    const r = phone ? 5.5 : 8.5;
    const a = (seconds / 60) * Math.PI * 2;
    path(disc(x, y, lerp(phone ? 3 : 4.5, phone ? 2.5 : 4, f)), { fill: colours.brand });
    if (a > 0.01 && f < 0.5) path(`M${n2(x)} ${n2(y - r)}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${n2(x + r * Math.sin(a))} ${n2(y - r * Math.cos(a))}`, { stroke: colours.brand, width: phone ? 1 : 1.5, o: 1 - 2 * f });
  }

  // after a press on a discipline a hand sweeps the calendar once, and every week answers when it has passed
  if (sweep) path(bar(sweep.x - 0.5, phone ? 20 : 26, 1, G.h - (phone ? 30 : 32)), { fill: colours.brand, o: sweep.on });

  // the years
  for (let y = FIRST_YEAR; y <= weeks[N - 1].y; y++) {
    const x = (Math.max(0, Math.ceil((Date.UTC(y, 0, 1) - START) / WEEK)) / N) * G.w;
    const room = phone ? 24 : 38;
    // the first year is only five months long, and a new year has no room on the line yet
    if (y === FIRST_YEAR && (phone || (f > 0.3 && (22 / N) * G.w < room))) continue;
    const row = phone ? (y - FIRST_YEAR) * 2 - 1 : y - FIRST_YEAR;
    const near = held && weeks[hand.i].y === y;
    word(lerp(0, x, f), lerp(G.top + (row + 0.5) * G.rp + 4, G.line + (phone ? 20 : 26), f), phone ? `’${String(y).slice(2)}` : String(y), near ? colours.text : colours.helper, { o: G.w - x < room ? 1 - f : 1 });
  }
  // the months. The date of the hand takes the place of the ones it would touch
  const open = 1 - Math.min(1, f * 3);
  const half = phone ? 42 : 46;
  const x0 = hand ? clamp(hand.x, G.L + half - 14, G.w - half) : 0;
  const own = phone ? 25 : 11;
  if (open > 0)
    for (let m = 0; m < (phone ? 6 : 12); m += phone ? 2 : 1) {
      const x = G.L + m * 4.42 * G.px;
      const clear = hand && hand.on > 0 ? clamp((Math.abs(x0 - x - own) - half - own) / 16, 0, 1) : 1;
      word(x, phone ? 14 : 16, phone ? `${short(m)}/${short(m + 6)}` : short(m), colours.helper, { o: open * lerp(1, clear, hand ? hand.on : 0) });
    }
  if (hand && hand.on > 0 && !f) word(x0, phone ? 14 : 16, sayWeek(hand.i), colours.text, { center: true, o: hand.on });

  // two hands at the ends of the chosen time
  if (band && endsOn > 0)
    for (const q of [0, 1]) {
      const v = clamp(band[q], 0, N);
      const i = clamp(q ? Math.ceil(v) - 1 : Math.floor(v), 0, N - 1);
      const [x, y] = at(i);
      const edge = f >= 1 ? (v / N) * G.w : x - pitch / 2 + (v - i) * pitch;
      const h = lerp(phone ? 17 : G.rp - 3, phone ? 28 : 36, f);
      path(bar(edge - (q ? 0 : 2), y - h / 2, 2, h), { fill: colours.brand, o: endsOn });
    }
  if (head) path(disc(head[0], head[1], phone ? 3.5 : 5), { fill: colours.brand });
  return list;
};

export const paintWeeks = (c, state) => {
  for (const e of shapes(state)) {
    c.globalAlpha = e.o == null ? 1 : clamp(e.o, 0, 1);
    if (!c.globalAlpha) continue;
    if (e.s) {
      c.font = `400 12px ${FONT}`;
      c.textAlign = e.center ? 'center' : 'left';
      c.fillStyle = e.fill;
      c.fillText(e.s, e.x, e.y);
      continue;
    }
    const d = new Path2D(e.d);
    if (e.fill) {
      c.fillStyle = e.fill;
      c.fill(d);
    } else {
      c.strokeStyle = e.stroke;
      c.lineWidth = e.width;
      c.stroke(d);
    }
  }
  c.globalAlpha = 1;
};
