// All work: a sentence that writes itself, the calendar of weeks (weeks.js), and one line of words for each project.
// There is no filter bar, because every word and every week is the filter. Point at a word and the lines that have it turn
// until the word stands in one column. Press it and the other lines leave. Drag over the weeks to choose a time.
// The HTML comes from AllWork.astro and can be read without this script.
import { addHome, openDoor } from './door.js';
import { BOX, draw } from './drawings.js';
import { clamp, clock, dwell, EASE, fontsReady, lerp, loop, MS, onTheme, palette, sheet, textWidth, tweens } from './kit.js';
import { calendar, dotSize, geometry, paintWeeks, placeOf, sayMonth, sayWeek, span, thisWeek } from './weeks.js';

const NOUN = {
  'Case study': ['case study', 'case studies'],
  Showcase: ['showcase', 'showcases'],
  'Proof of concept': ['proof of concept', 'proofs of concept'],
  Documentation: ['documentation project', 'documentation projects'],
};
const SIZES = [84, 76, 68, 60, 54, 48, 42, 36, 32, 28, 24, 20, 18, 16];
const linear = (t) => t;
const mod = (a, m) => ((a % m) + m) % m;
// large light letters start a little to the left, so their stems meet the grid
const hang = (z) => (z >= 24 ? z * 0.06 : 0);
const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const make = (tag, className, more = {}) => Object.assign(document.createElement(tag), { className, ...more });

// where the pointer is, also while another page of the site is open
let pointer = null;
addEventListener('pointermove', (e) => (pointer = [e.clientX, e.clientY]), { capture: true, passive: true });

/** onHeight: the list got shorter or longer. back: the visitor returns to the page, so nothing has to arrive again.
 * choice: the words and weeks to start with, as the last mount returned them */
export const mountAllWork = (root, { onHeight, back, choice } = {}) => {
  const A = tweens();
  const wait = dwell();
  const off = new AbortController();
  const listen = (el, name, f, more = {}) => el.addEventListener(name, f, { signal: off.signal, ...more });
  const mouse = (e) => e.pointerType === 'mouse';
  const [head, sentence, field, list, stick, short, resetter] = ['.aw__head', '.aw__say', '.aw__weeks', '.aw__list', '.aw__stick', '.aw__short', '.aw__reset'].map((q) => root.querySelector(q));
  const facets = [...root.querySelectorAll('.aw__facet')].map((el) => ({ el, t: el.dataset.word, n: el.querySelector('.aw__fn') }));
  const closeIcon = root.querySelector('template').innerHTML;

  // ---------- the projects and the roles, read from the page
  const now = thisWeek();
  const N = now + 1;
  const weeks = calendar(N);
  const month = (s) => (s ? s.split('-').map(Number) : null);
  const rows = [...list.children].map((li, i) => {
    const title = li.querySelector('.aw__title');
    const ring = li.querySelector('.aw__words');
    const words = [...ring.children].map((e) => {
      const el = make('button', 'aw__word', { type: 'button', textContent: e.textContent, tabIndex: -1 });
      return { t: e.textContent, k: e.dataset.kind, el };
    });
    ring.replaceChildren(...words.map((w) => w.el));
    const mark = make('i', 'aw__mark');
    li.append(mark);
    const [a, b] = span(month(li.dataset.from), month(li.dataset.to), now);
    return { i, li, title, link: title.matches('a') ? title : null, ring, words, mark, a, b, name: title.textContent.trim(), drawing: li.dataset.drawing, on: true, cur: null, to: null };
  });
  const role = new Uint8Array(N);
  JSON.parse(root.dataset.roles).forEach(({ from, to }) => {
    const [a, b] = span(from, to, now);
    for (let i = a; i <= b; i++) role[i] = 1;
  });
  const kindOf = (t) => rows.flatMap((o) => o.words).find((w) => w.t === t)?.k;

  // ---------- what only a script needs: the count, the pictures, the two handles of the time, a voice
  const digits = [0, 1, 2].map(() => make('span', 'aw__digit', { innerHTML: `<span>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<b>${n}</b>`).join('')}</span>` }));
  const count = make('span', 'aw__count');
  count.append(...digits);
  const text = make('span', '');
  sentence.replaceChildren(count, text);
  const sky = make('canvas', '');
  const grips = ['First week', 'Last week'].map((name) => {
    const e = make('span', 'aw__grip', { tabIndex: 0 });
    e.setAttribute('role', 'slider');
    e.setAttribute('aria-label', name);
    return e;
  });
  field.append(sky, ...grips);
  const sketch = make('canvas', 'aw__sketch');
  const axisLine = make('i', 'aw__axis');
  const board = make('div', 'aw__board');
  // Safari styles a new element inside a size container only after a layout. Without this one, the page is shorter
  // for a moment and Safari scrolls up. So the board takes its place first, and then the list moves in.
  list.before(board);
  board.getBoundingClientRect();
  board.append(sketch, axisLine, list);
  const voice = make('p', 'sr-only');
  voice.setAttribute('aria-live', 'polite');
  root.append(voice);
  [sky, sketch, axisLine].forEach((e) => e.setAttribute('aria-hidden', 'true'));

  let colours = null;
  const readColours = () => (colours = { ...palette() });
  readColours();
  short.style.opacity = 0;
  let view = null; // the measures of the block
  let G = null; // where the weeks stand
  let keep = choice?.keep ?? []; // the words that were pressed, in order
  let range = null; // the chosen time: [first week, last week + 1]
  let look = null; // the word under the pointer: { i, t, x }
  let title = -1; // the title under the pointer
  let week = null; // the week under the pointer
  let pull = null; // a drag over the weeks
  let fold = 0; // the calendar folds into a line while the page scrolls
  let shown = []; // the lines that are left
  let one = null; // the drawing of the only answer
  let door = null;
  let dirty = 2;
  const axis = { x: 0, kept: null };
  const wake = () => {
    dirty = 2;
    loop.wake();
  };

  // ---------- what is left
  const has = (o, t) => o.words.some((w) => w.t === t);
  const result = (words = keep, time = range) => rows.filter((o) => words.every((t) => has(o, t)) && (!time || (o.a < time[1] && o.b >= time[0]))).map((o) => o.i);
  const asked = () => (look && !keep.includes(look.t) ? [...keep, look.t] : keep);

  // ---------- places in a line. The fewer the answers, the larger they get
  const fitName = (R, size, room) => {
    const widest = Math.max(1, ...R.map((i) => textWidth(rows[i].name, 1, view.phone ? 400 : 300))) + (view.phone ? 0 : 1);
    return SIZES.find((z) => z <= size && z * widest <= room) || (view.phone ? 14 : 16);
  };
  // h: height of a line; zt, zw: size of the title and the words; tx, ty, x0, wy: where they stand; two: title over words
  const lay = (R) => {
    const { W, H, phone, z, x0 } = view;
    const n = R.length;
    if (phone) {
      const zt = fitName(R, n > 9 ? 16 : n > 5 ? 18 : n > 2 ? 20 : n > 1 ? 28 : 32, W - 14);
      const h = n > 9 ? 56 : n > 5 ? 68 : n > 2 ? 84 : n > 1 ? 104 : 140;
      const picture = n === 1 && rows[R[0]].drawing ? W / 2 : 0;
      return { h, zt, zw: 14, x0: 0, tx: 0, two: 1, ty: zt * 1.05, wy: zt * 1.05 + (n > 9 ? 23 : 28), H: n * h + picture };
    }
    if (n > 8) {
      const h = Math.min(H / n, 48);
      return { h, zt: z, zw: z, x0, tx: 0, two: 0, ty: h / 2 + z * 0.35, wy: h / 2 + z * 0.35, H };
    }
    const zt = fitName(R, { 8: 24, 7: 28, 6: 32, 5: 36, 4: 42, 3: 54, 2: 60, 1: 84 }[n] || 24, W - 16);
    const h = Math.min(H / Math.max(n, 1), 180);
    const gap = zt * 0.3 + z * 1.35;
    const ty = Math.max(zt * 0.8, n < 3 ? zt : (h - zt * 0.74 - gap) / 2 + zt * 0.74);
    return { h, zt, zw: z, x0: 0, tx: 0, two: 1, ty, wy: ty + gap, H };
  };

  // The words of a line are a ring. In one row it is as long as the block: a word leaves on the left and comes back on the
  // right. Under a large title it is only as long as its words, so after the last word comes the first again.
  const gapOf = (z) => z * (view.phone ? 1.05 : 1.15);
  const ringOf = (i, z, two) => {
    let x = 0;
    const items = rows[i].words.map(({ t }) => {
      const item = { t, x, w: textWidth(t, z, view.phone ? 400 : 300) };
      x += item.w + gapOf(z);
      return item;
    });
    const lap = textWidth('Proof of concept', z, 400) + 40;
    return { items, len: two ? x : Math.max(x, view.W) + lap, back: two ? (q) => q.w + gapOf(z) - 0.5 : () => lap };
  };
  const placeIn = (ring, q, s) => mod(q.x + s + ring.back(q), ring.len) - ring.back(q);

  // One line on its way from where it is to where it should be. All its measures share one clock, so nothing drifts
  const goal = (o) => o.to || o.cur || { s: 0 };
  const send = (o, to, d, e = EASE.exp, pause = 0) => {
    const from = { ...(o.cur || to) };
    o.from = from;
    o.to = { ...from, ...to };
    o.t0 = clock.now + (clock.still ? 0 : pause);
    o.d = clock.still ? 0 : d;
    o.e = e;
    wake();
  };
  const run = (o) => {
    if (!o.to) return false;
    const u = o.d ? (clock.now - o.t0) / o.d : 1;
    if (u <= 0) return true;
    // when a title goes over its words, the words leave first; when it comes back, the title does
    const turn = (o.to.two || 0) - (o.from.two || 0);
    const first = o.e(u * 1.8);
    const then = o.e((u - 0.35) / 0.65);
    const pace = (k) => {
      if (!turn) return o.e(u);
      if (k === 'wy') return turn > 0 ? first : then;
      return k === 'zt' || k === 'ty' ? (turn > 0 ? then : first) : o.e(u);
    };
    for (const k in o.to) o.cur[k] = u >= 1 ? o.to[k] : lerp(o.from[k], o.to[k], pace(k));
    if (u < 1) return true;
    o.to = null;
    return false;
  };
  /** where a word stands now, from the left edge of the block */
  const wordAt = (i, t) => {
    const { cur } = rows[i];
    const ring = ringOf(i, cur.zw, goal(rows[i]).two);
    const q = ring.items.find((e) => e.t === t);
    return q ? cur.x0 + placeIn(ring, q, cur.s) : null;
  };
  // how far the ring of a line has to turn, by the shorter way, until the word stands at x; and back to its first word
  const turnTo = (i, t, x, { x0, zw, two }) => {
    const ring = ringOf(i, zw, two);
    const s = x - x0 - ring.items.find((e) => e.t === t).x;
    return s + Math.round((goal(rows[i]).s - s) / ring.len) * ring.len;
  };
  const turnHome = (i, { zw, two }) => {
    const { len } = ringOf(i, zw, two);
    return Math.round(goal(rows[i]).s / len) * len;
  };

  const arrange = (d = MS.pass, quick) => {
    const R = result();
    const Y = lay(R);
    const last = keep[keep.length - 1];
    const back = shown.length && goal(rows[shown[0]]).two && !Y.two;
    const pause = !quick && shown.some((i) => !R.includes(i)) ? MS.tick : 0;
    shown = R;
    if (last) {
      if (Y.two) axis.x = Y.tx = Y.x0 = view.phone ? 12 : 16;
      else axis.x = clamp(axis.x, Y.x0 + 14, view.W - textWidth(last, Y.zw, 400) - 8);
      axis.kept = axis.x;
    }
    let k = 0;
    rows.forEach((o) => {
      const stays = R.includes(o.i);
      const was = o.on;
      o.on = stays;
      o.li.inert = !stays;
      if (!stays) {
        send(o, { a: 0 }, MS.press, EASE.std);
        return;
      }
      const { H, ...place } = Y;
      const to = { ...place, y: k * Y.h, a: 1, s: last ? turnTo(o.i, last, axis.x, Y) : turnHome(o.i, Y) };
      k++;
      if (was && o.cur) {
        send(o, to, d, EASE.exp, quick ? 0 : pause + Math.min(k, 4) * 12);
        return;
      }
      // a line that comes back appears in its place
      run(o);
      o.cur = { ...to, a: o.cur ? o.cur.a : 0, s: last ? to.s : 0 };
      send(o, to, MS.answer, EASE.enter, quick ? 0 : back ? MS.pass + 48 : MS.list);
    });
    board.style.height = `${Math.round(Y.H)}px`;
    root.classList.toggle('is-one', R.length === 1);
    root.classList.toggle('is-large', !!Y.two && !view.phone);
    showSketch(Y);
    placeAxis();
    placeRover();
  };

  // ---------- when one answer is left and it is a case study, its drawing comes too: the same one as in the block above
  let known = !!back; // a visitor who returns finds the drawing as it was
  const showSketch = (Y) => {
    const i = shown.length === 1 ? shown[0] : -1;
    if (i < 0 || !rows[i].drawing) {
      A.to('sketch', 0, MS.press);
      sketch.style.pointerEvents = 'none';
      return;
    }
    const { W, H, phone } = view;
    const w = phone ? W : Math.min(Math.round(W / 2 - 16), 560);
    if (one?.i !== i) {
      A.set('sketch', +known);
      A.set('solve', +known);
    }
    one = { i, w, h: w / 2, x: W - w, y: phone ? Y.wy + 24 : Math.min(Y.wy + 16, H - w / 2) };
    sketch.style.pointerEvents = '';
    A.to('sketch', 1, MS.list, EASE.enter, MS.list);
    A.to('solve', 1, MS.arrive, linear, MS.list + MS.press);
  };
  const paintSketch = () => {
    const a = A.value('sketch');
    if (!one || a <= 0) {
      if (sketch.width > 1) {
        sketch.width = 1;
        sketch.style.width = '0';
      }
      if (one && !A.goal('sketch')) one = null;
      return;
    }
    const pen = sheet(sketch, one.w, one.h);
    sketch.style.transform = `translate(${one.x}px,${one.y}px)`;
    pen.alpha(a, () => draw(rows[one.i].drawing, pen, 0, 0, one.w / BOX.w, { a: colours.second, b: colours.quiet, g: colours.ground }, view.phone ? 1.5 : 2, A.value('solve')));
  };

  // ---------- the blue line that joins the word of all the lines
  const placeAxis = () => {
    const word = look ? look.t : keep[keep.length - 1];
    const R = look ? result(asked()) : shown;
    const large = shown.length && goal(rows[shown[0]]).two;
    const marks = !!look && !!large; // over large titles each line has its own short mark
    rows.forEach((o) => {
      const { wy = 0 } = goal(o);
      o.mark.style.cssText = `left:${axis.x - 11}px;top:${wy - view.z * 1.05}px;height:${view.z * 1.4}px`;
      o.mark.classList.toggle('is-on', marks && R.includes(o.i));
    });
    if (!word || !R.length || marks) {
      A.to('axis', 0, MS.press);
      return;
    }
    const a = goal(rows[R[0]]);
    const b = goal(rows[R[R.length - 1]]);
    const from = a.two ? a.y + a.ty - a.zt * 0.72 : a.y + 5;
    const to = b.y + b.wy + (view.phone ? 4 : 5);
    const fresh = A.value('axis') < 0.02;
    Object.entries({ axisX: axis.x, axisFrom: from, axisTo: to }).forEach(([k, v]) => (fresh ? A.set(k, v) : A.to(k, v, MS.pass, EASE.exp)));
    A.to('axis', 1, MS.press, EASE.std, fresh && a.two ? MS.list : 0);
    wake();
  };

  // ---------- pointing at a word turns the lines that have it. Nothing leaves yet
  const point = (l) => {
    if (l && look ? l.t === look.t && l.i === look.i : !l && !look) return;
    look = l;
    const R = new Set(l ? result(asked()) : shown);
    const last = keep[keep.length - 1];
    if (l) axis.x = l.x;
    else if (last && axis.kept != null) axis.x = axis.kept;
    shown.forEach((i) => {
      const o = rows[i];
      const c = goal(o);
      const answers = R.has(i);
      o.li.classList.toggle('is-off', !answers);
      if (!answers) return;
      const word = l ? l.t : last;
      const s = word ? turnTo(i, word, axis.x, c) : turnHome(i, c);
      send(o, { ...c, s }, MS.pass, EASE.exp, l ? Math.abs(shown.indexOf(i) - shown.indexOf(l.i)) * 12 : 0);
    });
    paintWords();
    placeAxis();
    aim();
    speak();
  };
  const paintWords = () => {
    const words = asked();
    rows.forEach((o) =>
      o.words.forEach(({ t, el }) => {
        el.classList.toggle('is-asked', words.includes(t));
        el.classList.toggle('is-kept', keep.includes(t));
        el.setAttribute('aria-pressed', String(keep.includes(t)));
      }),
    );
  };
  const settle = (d, quick) => {
    rows.forEach((o) => o.li.classList.remove('is-off'));
    arrange(d, quick);
    paintWords();
    aim(sweeping ? MS.answer : MS.list);
    speak();
    placeGrips();
    voice.textContent = plain();
  };
  let sweeping = false;
  // a press on a discipline: the hand sweeps the calendar once, and every week answers after it
  const pass = (f) => {
    sweeping = !clock.still && fold < 0.02;
    if (sweeping) {
      A.set('sweep', 0);
      A.to('sweep', 1, MS.pass, EASE.exp);
    }
    f();
    sweeping = false;
  };
  const take = (t, x) => {
    wait.off();
    if (keep.includes(t)) {
      drop(t);
      return;
    }
    look = null;
    week = null;
    keep = [...keep, t];
    axis.x = x;
    settle();
  };
  const drop = (t) => {
    keep = keep.filter((q) => q !== t);
    look = null;
    const last = keep[keep.length - 1];
    if (last && shown.length) axis.x = wordAt(shown[0], last) ?? axis.x;
    settle();
  };
  const dropTime = () => {
    range = null;
    A.to('band', 0, MS.answer);
    A.to('ends', 0, MS.tick);
  };

  // ---------- the sentence. Every word of it that was chosen can be taken away again
  const when = (a, b) => [sayMonth(a, !view.phone), b >= N - 1 ? 'today' : sayMonth(b, !view.phone)];
  const parts = () => {
    if (week != null && !pull) {
      const n = shown.filter((i) => rows[i].a <= week && rows[i].b >= week).length;
      return [n, [{ q: n === 1 ? 'project in the week of ' : 'projects in the week of ' }, { em: sayWeek(week) }]];
    }
    if (title >= 0) {
      const { a, b } = rows[title];
      const [x, y] = when(a, b);
      return [b - a + 1, [{ q: a === b ? 'week, from ' : 'weeks, from ' }, { em: x }, { q: ' to ' }, { em: y }]];
    }
    const words = asked();
    const R = result(words);
    const n = R.length;
    const by = (k) => words.filter((t) => kindOf(t) === k);
    const chip = (t, s = t) => ({ chip: s, t, kept: keep.includes(t) });
    const [type] = by('type');
    const [status] = by('status');
    const [who] = by('who');
    const [year] = by('year');
    const crafts = by('craft');
    const say = [];
    if (status === 'Public') say.push(chip(status, 'public'), { q: ' ' });
    say.push(type ? chip(type, NOUN[type][n === 1 ? 0 : 1]) : { q: n === 1 ? 'project' : 'projects' });
    crafts.forEach((t, i) => say.push({ q: i === 0 ? ' with ' : i === crafts.length - 1 ? ' and ' : ', ' }, chip(t)));
    if (who) say.push({ q: ' for ' }, chip(who));
    if (year) say.push({ q: ' from ' }, chip(year));
    if (status && status !== 'Public') say.push({ q: ', ' }, chip(status, status.toLowerCase()));
    if (range) {
      const [a, b] = when(range[0], range[1] - 1);
      const time = range[1] - range[0] === 1 ? `in the week of ${sayWeek(range[0])}` : a === b ? `in ${a}` : view.phone ? `${a} to ${b}` : `between ${a} and ${b}`;
      say.push({ q: ', ' }, { chip: time, kept: true });
    } else if (n && !year) {
      const [a, b] = when(Math.min(...R.map((i) => rows[i].a)), Math.max(...R.map((i) => rows[i].b)));
      say.push({ q: `, from ${a} to ${b}` });
      if (!words.length) say.push({ q: view.phone ? '. Pick a word' : '. Pick a word or a week' });
    }
    return [n, say];
  };
  const plain = () => {
    const [n, say] = parts();
    return `${n} ${say.map((p) => p.q || p.em || p.chip).join('')}.`;
  };
  let said = '';
  const speak = (quick) => {
    const [n, say] = parts();
    const html = say
      .map((p) => {
        if (p.q) return safe(p.q);
        if (p.em) return `<em>${safe(p.em)}</em>`;
        if (!p.kept) return `<em class="is-maybe">${safe(p.chip)}</em>`;
        return `<button type="button" class="aw__chip"${p.t ? ` data-word="${safe(p.t)}"` : ''} aria-label="Remove ${safe(p.chip)}">${safe(p.chip)}<span>${closeIcon}</span></button>`;
      })
      .join('');
    if (html !== said) {
      said = html;
      text.innerHTML = ` ${html}.`;
      sentence.classList.toggle('is-small', view.phone && textWidth(plain(), 24, 300) > view.W * 1.8);
      if (!quick && !clock.still) text.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: MS.answer, easing: 'cubic-bezier(0,0,.38,.9)' });
    }
    // the bar says the same in short, and each discipline says how many projects it would leave
    if (!view.phone) {
      const time = say.find((p) => p.em) ? say.filter((p) => p.em).map((p) => p.em).join(' to ') : range ? when(range[0], range[1] - 1).join(' to ') : '';
      const R = result(asked());
      const [a, b] = !time && R.length ? when(Math.min(...R.map((i) => rows[i].a)), Math.max(...R.map((i) => rows[i].b))) : [];
      const words = title >= 0 ? 'weeks' : 'projects';
      const line = `<b>${n} ${n === 1 ? words.slice(0, -1) : words}</b>${safe(time || (a ? `${a} to ${b}` : ''))}`;
      if (short.innerHTML !== line) short.innerHTML = line.replace(/(January|February|March|April|August|September|October|November|December)/g, (m) => m.slice(0, 3));
    }
    facets.forEach(({ el, t, n: out }) => {
      const kept = keep.includes(t);
      const m = result(kept ? keep : [...keep, t]).length;
      out.textContent = m;
      el.classList.toggle('is-empty', !m);
      el.classList.toggle('is-near', !!look && look.t === t);
      el.setAttribute('aria-pressed', String(kept));
      el.setAttribute('aria-label', `${t}, ${m} ${m === 1 ? 'project' : 'projects'}`);
    });
    resetter.disabled = !keep.length && !range;
    const s = String(n).padStart(3, '0');
    digits.forEach((d, i) => {
      const { style } = d.firstElementChild;
      d.style.transition = style.transition = quick ? 'none' : '';
      style.transform = `translateY(${-10 * +s[i]}%)`;
      d.classList.toggle('is-off', n < 10 ** (2 - i) && i < 2);
    });
  };

  // ---------- the weeks. Each dot has its own small movement, from one size and light to the next
  const F = () => new Float64Array(N);
  const dots = { r0: F(), r1: F(), k0: F(), k1: F(), t0: F(), d: F() };
  const size = F();
  const lit = F();
  let dotsEnd = 0;
  let written = null; // when the calendar began to be written
  let last = 0; // the last week that was pointed at
  let hush = null; // after a press, the same week does not light up again at once
  const readDot = (i) => {
    const e = dots.d[i] ? EASE.std(clamp((clock.now - dots.t0[i]) / dots.d[i], 0, 1)) : 1;
    size[i] = lerp(dots.r0[i], dots.r1[i], e);
    lit[i] = lerp(dots.k0[i], dots.k1[i], e);
  };
  // when the hand is there
  const reach = (part) => {
    let [a, b] = [0, 1];
    for (let i = 0; i < 12; i++) EASE.exp((a + b) / 2) < part ? (a = (a + b) / 2) : (b = (a + b) / 2);
    return b;
  };
  const aim = (d = MS.list, first) => {
    if (!G) return;
    const n = new Uint8Array(N);
    (title >= 0 ? [title] : result(asked())).forEach((i) => {
      for (let j = rows[i].a; j <= rows[i].b; j++) if (title >= 0 || !range || (j >= range[0] && j < range[1])) n[j]++;
    });
    for (let i = 0; i < N; i++) {
      const r = n[i] ? dotSize(G, title >= 0 ? 4 : n[i]) : dotSize(G, 0, role[i]);
      const k = n[i] ? 1 : 0;
      if (!first && Math.abs(r - dots.r1[i]) < 0.001 && k === dots.k1[i]) continue;
      readDot(i);
      dots.r0[i] = first ? r : size[i];
      dots.k0[i] = first ? k : lit[i];
      dots.r1[i] = r;
      dots.k1[i] = k;
      dots.d[i] = clock.still || first ? 0 : d;
      dots.t0[i] = clock.now + (sweeping && !first ? reach((G.x(weeks[i]) - G.L) / (G.w - G.L)) * MS.pass : 0);
    }
    dotsEnd = Math.max(dotsEnd, clock.now + d + (sweeping ? MS.pass : 0));
    wake();
  };
  const sweepAt = () => {
    const u = A.value('sweep', 1);
    return u > 0 && u < 1 ? { x: lerp(G.L, G.w, u), on: Math.min(1, u * 10, (1 - u) / 0.15) } : null;
  };
  const paintField = () => {
    const pen = sheet(sky, view.W + 24, G.h);
    pen.c.translate(12, 0);
    for (let i = 0; i < N; i++) readDot(i);
    let headAt = null;
    if (written != null || !(arrived || clock.still)) {
      // before somebody sees it, the calendar is empty and the blue dot waits at the first week
      const u = written == null ? 0 : clamp((clock.now - written) / 900, 0, 1);
      const h = EASE.exp(u) * N;
      for (let i = 0; i < N; i++) size[i] *= clamp((h - i) / 14, 0, 1);
      if (u < 1) headAt = placeOf(G, weeks, clamp(Math.floor(h), 0, N - 1), fold);
      else written = null;
    }
    const on = A.value('hand');
    const i = week ?? last;
    paintWeeks(pen.c, {
      weeks,
      G,
      colours: { ...colours, lit: title >= 0 ? colours.link : colours.text },
      fold,
      size,
      lit,
      seconds: clock.still ? 0 : new Date().getSeconds() + 1,
      head: headAt,
      hand: on > 0.01 || (on > 0 && week != null) ? { i, on, x: A.value('handX'), y: A.value('handY'), r: size[i] + 1 } : null,
      band: A.value('band') > 0 ? [A.value('band0'), A.value('band1')] : null,
      bandOn: A.value('band'),
      endsOn: A.value('ends'),
      sweep: sweepAt(),
    });
  };

  // ---------- pointing at a week, and choosing a stretch of time
  const moveHand = (i, d) => {
    const [x, y] = placeOf(G, weeks, i, fold);
    if (A.value('hand') < 0.05) {
      A.set('handX', x);
      A.set('handY', y);
    } else {
      A.to('handX', x, d);
      A.to('handY', y, d);
    }
    A.to('hand', 1, MS.press);
  };
  const hover = (i) => {
    if (i === week) return;
    week = i;
    if (i == null) A.to('hand', 0, MS.answer);
    else {
      last = i;
      moveHand(i, MS.press);
    }
    shown.forEach((j) => rows[j].li.classList.toggle('is-off', i != null && !pull && !(rows[j].a <= i && rows[j].b >= i)));
    speak(true);
    wake();
  };
  // time never ends in nothing: the nearest week that has an answer
  const nearest = (i) => {
    let best = null;
    let d = Infinity;
    result(keep, null).forEach((j) => {
      const { a, b } = rows[j];
      const e = i < a ? a - i : i > b ? i - b : 0;
      if (e < d) {
        d = e;
        best = clamp(i, a, b);
      }
    });
    return best;
  };
  const setRange = (from, to) => {
    const a = clamp(from, 0, N - 1);
    const b = clamp(to, a + 1, N);
    if (range && range[0] === a && range[1] === b) return;
    if (range) {
      A.to('band0', a, MS.press);
      A.to('band1', b, MS.press);
    } else {
      A.set('band0', a);
      A.set('band1', b);
      A.to('band', 1, MS.press);
      A.to('ends', 1, MS.press);
    }
    range = [a, b];
    const R = result();
    if (R.length !== shown.length || R.some((i, k) => i !== shown[k])) settle(MS.list, true);
    else {
      aim(MS.answer);
      speak(true);
      placeGrips();
    }
    wake();
  };
  const notEmpty = () => {
    if (!range || result().length) return;
    const m = nearest(Math.floor((range[0] + range[1] - 1) / 2));
    if (m != null) setRange(Math.min(range[0], m), Math.max(range[1], m + 1));
  };
  // one press takes one week. The same press again gives the time back
  const pick = (i) => {
    if (range && range[1] - range[0] === 1 && range[0] === i) {
      dropTime();
      return;
    }
    const m = result(keep, [i, i + 1]).length ? i : nearest(i);
    if (m != null) setRange(m, m + 1);
  };

  const cells = new Map();
  const inField = (e) => {
    const r = sky.getBoundingClientRect();
    return [e.clientX - r.left - 12, e.clientY - r.top];
  };
  const weekAt = (x, y) => {
    if (fold > 0.98) return clamp(Math.floor((x / G.w) * N), 0, N - 1);
    if (fold > 0.02) return null;
    const r = Math.floor((y - G.top) / G.rp);
    const c = Math.floor((x - G.L) / G.px);
    if (r < 0 || r >= G.rows || c < -1 || c > G.nc) return null;
    for (const j of [0, 1, -1]) {
      const i = cells.get(r * 100 + clamp(c, 0, G.nc - 1) + j);
      if (i != null) return i;
    }
    return null;
  };
  const edgeAt = (q, v = range[q]) => {
    const i = clamp(q ? v - 1 : v, 0, N - 1);
    const half = lerp(G.px, G.w / N, fold) / 2;
    const [x, y] = placeOf(G, weeks, i, fold);
    return [x + (q ? half : -half), y];
  };
  const grabAt = (x, y, reach) => {
    let best = -1;
    let d = reach;
    if (range)
      [0, 1].forEach((q) => {
        const [a, b] = edgeAt(q);
        if (Math.abs(y - b) < Math.max(G.rp * 0.8, fold > 0.98 ? 30 : 0) && Math.abs(x - a) < d) {
          d = Math.abs(x - a);
          best = q;
        }
      });
    return best;
  };
  const placeGrips = () => {
    if (!G) return;
    const R = range || [0, N];
    grips.forEach((e, q) => {
      const [x, y] = edgeAt(q, R[q]);
      const i = clamp(q ? R[q] - 1 : R[q], 0, N - 1);
      e.style.transform = `translate(${x}px,${y}px)`;
      Object.entries({ min: 0, max: N - 1, now: i, text: sayWeek(i) }).forEach(([k, v]) => e.setAttribute(`aria-value${k}`, String(v)));
    });
  };
  const drag = (i) => {
    const { edge, was } = pull;
    if (edge < 0) setRange(Math.min(pull.i, i), Math.max(pull.i, i) + 1);
    else {
      let a = edge ? was[0] : i;
      let b = edge ? i + 1 : was[1];
      // one end can pass the other
      if (a >= b) [a, b] = edge ? [i, was[0] + 1] : [was[1] - 1, i + 1];
      setRange(a, b);
    }
    moveHand(i, 40);
    last = week = i;
    speak(true);
  };
  listen(field, 'pointermove', (e) => {
    const [x, y] = inField(e);
    const i = weekAt(x, y);
    if (pull) {
      if (i == null || (!pull.far && Math.hypot(x - pull.x, y - pull.y) < 6)) return;
      pull.far = true;
      drag(i);
      return;
    }
    if (!mouse(e)) return;
    const q = grabAt(x, y, 9);
    field.style.cursor = q >= 0 ? 'ew-resize' : i != null ? 'pointer' : '';
    if (look) point(null);
    if (hush != null) {
      if (i === hush) return;
      hush = null;
    }
    hover(q >= 0 ? null : i);
  });
  listen(field, 'pointerdown', (e) => {
    if (e.button) return;
    const [x, y] = inField(e);
    const i = weekAt(x, y);
    const edge = grabAt(x, y, mouse(e) ? 10 : 26);
    if (i == null && edge < 0) return;
    pull = { i: i ?? 0, x, y, edge, was: range?.slice(), far: false, mouse: mouse(e) };
    field.setPointerCapture(e.pointerId);
  });
  const letGo = (e) => {
    if (!pull) return;
    const was = pull;
    pull = null;
    if (!was.far && e.type === 'pointerup' && was.edge < 0) pick(was.i);
    notEmpty();
    hover(null);
    hush = was.mouse ? weekAt(...inField(e)) : null;
    settle(MS.pass);
  };
  listen(field, 'pointerup', letGo);
  listen(field, 'pointercancel', letGo);
  listen(field, 'pointerleave', (e) => {
    hush = null;
    if (!pull && mouse(e)) hover(null);
  });
  grips.forEach((grip, q) =>
    listen(grip, 'keydown', (e) => {
      let [a, b] = range || [0, N];
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 4, PageDown: -4 }[e.key];
      if (step) q ? (b += step * (e.shiftKey ? 4 : 1)) : (a += step * (e.shiftKey ? 4 : 1));
      else if (e.key === 'Home') q ? (b = a + 1) : (a = 0);
      else if (e.key === 'End') q ? (b = N) : (a = b - 1);
      else return;
      e.preventDefault();
      if (q) b = clamp(b, a + 1, N);
      else a = clamp(a, 0, b - 1);
      setRange(a, b);
      notEmpty();
    }),
  );

  // ---------- the lines: pointer and finger
  const wordOf = (el) => {
    const i = rows.findIndex((o) => o.li.contains(el));
    const { t } = rows[i].words.find((w) => w.el === el);
    return { i, t, x: wordAt(i, t) };
  };
  const rowOf = (el) => rows.findIndex((o) => o.li.contains(el));
  const over = (i) => {
    if (i === title) return;
    title = i;
    rows.forEach((o) => o.li.classList.toggle('is-hot', o.i === i));
    aim(MS.answer);
    speak(true);
  };
  // The page can move under a pointer that rests: after a press, a scroll or the way back from a case page. That is not
  // pointing: it has to move first
  let resting = null;
  const under = (e) => {
    if (!mouse(e)) return;
    if (e.type === 'pointerover' && (!pointer || (pointer[0] === e.clientX && pointer[1] === e.clientY))) resting ??= [e.clientX, e.clientY];
    if (resting) {
      if (Math.hypot(e.clientX - resting[0], e.clientY - resting[1]) < 4) {
        wait.off();
        over(-1);
        point(null);
        return;
      }
      resting = null;
    } else if (e.type === 'pointermove') return;
    const name = e.target.closest('.aw__title');
    if (name) {
      wait.off();
      over(rowOf(name));
      return;
    }
    over(-1);
    const el = e.target.closest('.aw__word');
    const q = el && wordOf(el);
    if (!q || look?.t === q.t || keep.includes(q.t)) {
      wait.off();
      return;
    }
    wait.on(q.i + q.t, look ? 200 : 120, () => point(wordOf(el)));
    wake();
  };
  listen(board, 'pointerover', under);
  listen(board, 'pointermove', under);
  listen(board, 'pointerleave', (e) => {
    if (!mouse(e)) return;
    resting = null;
    wait.off();
    over(-1);
    point(null);
  });
  // on a phone a line can be turned with the thumb, like the ring of a lock, and it stops on a word
  let turning = null;
  let turned = false;
  listen(board, 'pointerdown', (e) => {
    turned = false;
    const i = mouse(e) ? -1 : rowOf(e.target);
    if (i >= 0) turning = { o: rows[i], x: e.clientX, from: null, id: e.pointerId };
  });
  listen(board, 'pointermove', (e) => {
    if (!turning) return;
    const dx = e.clientX - turning.x;
    if (turning.from == null) {
      if (Math.abs(dx) < 8) return;
      turning.from = goal(turning.o).s;
      turning.o.to = null;
      board.setPointerCapture(turning.id);
      turned = true;
    }
    turning.o.cur.s = turning.from + dx;
    wake();
  });
  const endTurn = () => {
    if (turning?.from != null) {
      const { o } = turning;
      const ring = ringOf(o.i, o.cur.zw, goal(o).two);
      const gaps = ring.items.flatMap((q) => [placeIn(ring, q, o.cur.s), placeIn(ring, q, o.cur.s) - ring.len]);
      const d = gaps.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
      send(o, { ...o.cur, s: o.cur.s - d }, MS.answer, EASE.std);
    }
    turning = null;
  };
  listen(board, 'pointerup', endTurn);
  listen(board, 'pointercancel', endTurn);
  listen(board, 'click', (e) => {
    if (turned) {
      turned = false;
      e.preventDefault();
      return;
    }
    const name = e.target.closest('a.aw__title');
    if (name) {
      // a new tab, or a visitor who asked for less motion: the plain link
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || clock.still) return;
      e.preventDefault();
      open(rowOf(name));
      return;
    }
    const el = e.target.closest('.aw__word');
    if (!el) return;
    const q = wordOf(el);
    if (e.detail) resting = [e.clientX, e.clientY];
    take(q.t, look?.t === q.t ? axis.x : q.x);
    if (e.detail === 0) {
      rover = [q.i, 1 + rows[q.i].words.findIndex((w) => w.t === q.t)];
      focusRover();
    }
  });
  listen(sketch, 'click', () => one && (clock.still ? rows[one.i].link?.click() : open(one.i)));
  listen(sentence, 'click', (e) => {
    const chip = e.target.closest('.aw__chip');
    if (!chip) return;
    if (chip.dataset.word) drop(chip.dataset.word);
    else {
      dropTime();
      settle();
    }
    if (e.detail === 0) (sentence.querySelector('.aw__chip') || stopsOf(rover[0])[rover[1]]).focus();
  });

  // ---------- the six disciplines. Pointing at one turns the lines until its word stands in a column under the button
  const under6 = ({ el, t }) => {
    const x = el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) - root.getBoundingClientRect().left;
    return view.phone ? 12 : clamp(x, view.x0 + 14, view.W - textWidth(t, view.z, 400) - 8);
  };
  const aimAt = (f) => {
    const R = result([...keep, f.t]);
    if (keep.includes(f.t) || !R.length) return;
    over(-1);
    point({ i: R[0], t: f.t, x: under6(f) });
  };
  facets.forEach((f) => {
    listen(f.el, 'pointerenter', (e) => {
      if (!mouse(e)) return;
      wait.on('facet' + f.t, look ? 60 : 100, () => aimAt(f));
      wake();
    });
    listen(f.el, 'pointerleave', (e) => {
      if (!mouse(e)) return;
      wait.off();
      point(null);
    });
    listen(f.el, 'focus', () => f.el.matches(':focus-visible') && aimAt(f));
    listen(f.el, 'blur', () => point(null));
    listen(f.el, 'click', () => {
      if (!keep.includes(f.t) && !result([...keep, f.t]).length) return;
      pass(() => take(f.t, under6(f)));
      toList();
    });
  });
  // the answer starts right under the bar, also when the visitor had read further down
  const toList = () => {
    const roof = stick.getBoundingClientRect().bottom;
    const { top } = board.getBoundingClientRect();
    if (top < roof - 8) scrollBy({ top: top - roof - 12, behavior: clock.still ? 'instant' : 'smooth' });
  };
  listen(resetter, 'click', () => {
    if (!clock.still) resetter.firstElementChild.animate([{ rotate: '0deg' }, { rotate: '-360deg' }], { duration: MS.pass, easing: 'cubic-bezier(.4,.14,.3,1)' });
    keep = [];
    look = null;
    dropTime();
    settle();
  });

  // ---------- keys: one stop for Tab, arrows inside the list, and letters go to the next word that starts with them
  let rover = [0, 0]; // the line, and the place in it: 0 is the title, when it is a link
  let typed = '';
  let typedAt = 0;
  const stopsOf = (i) => [rows[i].link, ...rows[i].words.map((w) => w.el)];
  const placeRover = () => {
    if (!shown.includes(rover[0])) rover = [shown[0] ?? 0, rover[1]];
    const stops = stopsOf(rover[0]);
    rover[1] = clamp(rover[1], stops[0] ? 0 : 1, stops.length - 1);
    rows.forEach((o) => stopsOf(o.i).forEach((el, j) => el && (el.tabIndex = o.i === rover[0] && j === rover[1] ? 0 : -1)));
  };
  const focusRover = () => {
    placeRover();
    const el = stopsOf(rover[0])[rover[1]];
    el.focus({ preventScroll: true });
    // only the page scrolls, and no more than the line needs
    const { top, bottom } = el.getBoundingClientRect();
    const roof = (view.phone ? head.offsetHeight : 0) + G.bar + 48;
    if (top < roof) scrollBy(0, top - roof - 16);
    else if (bottom > innerHeight) scrollBy(0, bottom - innerHeight + 16);
  };
  listen(board, 'focusin', (e) => {
    if (!e.target.matches(':focus-visible')) return;
    const i = rowOf(e.target);
    if (i < 0) return;
    const j = stopsOf(i).indexOf(e.target);
    rover = [i, j];
    placeRover();
    if (!j) {
      point(null);
      over(i);
      return;
    }
    over(-1);
    const { t } = rows[i].words[j - 1];
    point(keep.includes(t) ? null : { i, t, x: wordAt(i, t) });
  });
  listen(board, 'focusout', (e) => {
    if (board.contains(e.relatedTarget)) return;
    over(-1);
    point(null);
  });
  listen(root, 'keydown', (e) => {
    if (e.key === 'Escape' && (keep.length || range)) {
      e.preventDefault();
      if (keep.length) drop(keep[keep.length - 1]);
      else {
        dropTime();
        settle();
      }
      return;
    }
    if (!board.contains(e.target)) return;
    const [i, j] = rover;
    const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (move) {
      e.preventDefault();
      const k = shown.indexOf(i);
      if (!move[0]) rover = [i, j + move[1]];
      else if (!j) {
        // from title to title, over the projects that have no page yet
        const next = (move[0] > 0 ? shown.slice(k + 1) : shown.slice(0, k).reverse()).find((m) => rows[m].link);
        if (next != null) rover = [next, 0];
      } else {
        // to the same word of the next line, or to the one of the same kind
        const next = shown[clamp(k + move[0], 0, shown.length - 1)];
        const { t, k: kind } = rows[i].words[j - 1];
        const same = rows[next].words.findIndex((w) => w.t === t);
        rover = [next, 1 + (same >= 0 ? same : rows[next].words.findIndex((w) => w.k === kind))];
      }
      focusRover();
      return;
    }
    if (e.key === 'Backspace' && keep.length) {
      e.preventDefault();
      drop(keep[keep.length - 1]);
      focusRover();
      return;
    }
    if (e.key.length !== 1 || !/\S/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
    typed = clock.now - typedAt > 900 ? e.key : typed + e.key;
    typedAt = clock.now;
    const starts = (s) => s.toLowerCase().startsWith(typed.toLowerCase());
    const line = shown.find((m) => rows[m].words.some((w) => starts(w.t)));
    const name = shown.find((m) => starts(rows[m].name));
    if (line != null) rover = [line, 1 + rows[line].words.findIndex((w) => starts(w.t))];
    else if (name != null) rover = [name, 0];
    else return;
    e.preventDefault();
    focusRover();
  });

  // the line of a project in the window. It is as wide as the page, so the name already stands under the title it will be
  const lineOf = (o) => {
    const page = root.closest('.page').getBoundingClientRect();
    const { y, h } = goal(o);
    return [page.left, board.getBoundingClientRect().top + y, page.width, h];
  };

  // ---------- opening a project: its line grows until it is the head of the page
  const open = (i) => {
    const o = rows[i];
    door?.end?.();
    if (door || !o.link) return;
    // the only answer already shows its drawing
    const seen = one?.i === i && A.value('sketch') > 0;
    const at = () => {
      const { left, top } = board.getBoundingClientRect();
      return [left + one.x, top + one.y, one.w / BOX.w];
    };
    door = openDoor({
      block: 'all',
      href: o.link.href,
      place: {
        area: () => lineOf(o),
        name: o.title,
        drawing: seen ? { name: o.drawing, at, width: view.phone ? 1.5 : 2, progress: () => A.value('solve') } : null,
      },
      rest: o.words.filter(({ el }) => !el.cut).map(({ el }) => el),
      colours,
      onClose: reset,
    });
    wake();
  };
  const reset = () => {
    door?.close();
    door = null;
    wake();
  };
  // the way back: the head of the page closes into the line of its project
  const home = (href) => {
    const o = view && rows.find((q, i) => q.link?.href === href && shown.includes(i));
    if (!o) return null;
    const away = (on) => o.li.classList.toggle('is-away', on);
    return {
      area: () => lineOf(o),
      name: o.title,
      take: (end) => {
        door = { end };
        away(true);
      },
      land: () => {
        door = null;
        away(false);
      },
    };
  };

  // ---------- measures. The style sheet decides between the wide block and the one for a phone
  const measure = () => {
    const W = Math.floor(root.clientWidth);
    if (!W) return;
    const phone = getComputedStyle(root).getPropertyValue('--phone').trim() === '1';
    G = geometry(W, phone, weeks);
    // sentence, calendar and lines are never taller than the window together, so all the names can be read at once
    const H = clamp(innerHeight - 192 - G.h, 462, 594);
    if (view && view.W === W && view.H === H) return;
    view = { W, H, phone, z: 14, x0: 0 };
    root.classList.toggle('is-tight', !phone && W < 1400);
    if (!phone) {
      // the words stand on a column of the page grid, clear of the longest name, in the largest type that shows them all
      const spacing = parseFloat(getComputedStyle(rows[0].title).letterSpacing) || 0;
      const column = (z) => {
        const names = Math.max(...rows.map((o) => textWidth(o.name, z, 400) + o.name.length * spacing)) + 20;
        return W < 1000 ? names : Math.max(4, Math.ceil(names / (W / 16))) * (W / 16);
      };
      const longest = (z) => Math.max(...rows.map((o) => ringOf(o.i, z, true).len)) - gapOf(z);
      view.z = [20, 18, 16].find((z) => z * 1.3 <= H / rows.length && column(z) + longest(z) <= W) || 14;
      view.x0 = column(view.z);
    }
    cells.clear();
    weeks.forEach((k) => cells.set(G.row(k) * 100 + G.col(k), k.i));
    field.style.height = `${G.h}px`;
    root.style.setProperty('--weeks', `${G.h}px`);
    root.style.setProperty('--folded', `${G.bar}px`);
    rows.forEach((o) => {
      o.to = o.cur = null;
      o.on = false;
    });
    aim(0, true);
    arrange(0, true);
    rows.forEach((o) => {
      if (o.to) o.cur = o.to;
      o.to = null;
    });
    paintWords();
    speak(true);
    placeGrips();
    readFold();
    wake();
  };
  const readFold = () => {
    if (!view) return;
    const roof = view.phone ? head.getBoundingClientRect().bottom : 0;
    const f = clamp((roof - field.getBoundingClientRect().top) / (G.h - G.bar), 0, 1);
    if (f === fold) return;
    fold = f;
    short.style.opacity = f;
    root.classList.toggle('is-folded', f > 0.98);
    if (week != null && !pull) hover(null);
    placeGrips();
    wake();
  };

  // ---------- the page follows the numbers
  const place = () => {
    let moves = false;
    for (const o of rows) {
      if (run(o)) moves = true;
      const c = o.cur;
      if (!c) continue;
      const { style } = o.li;
      const visible = c.a > 0.001;
      if (o.visible !== visible) {
        style.visibility = visible ? 'visible' : 'hidden';
        o.visible = visible;
      }
      if (!visible) continue;
      const key = [c.y, c.zt, c.zw, c.x0, c.tx, c.ty, c.wy, c.s, c.a].map((v) => Math.round(v * 20)).join();
      if (key === o.key) continue;
      o.key = key;
      style.transform = `translateY(${n2(c.y)}px)`;
      style.opacity = c.a >= 1 ? '' : n2(c.a);
      style.height = `${c.h}px`;
      o.title.style.fontSize = `${n2(c.zt)}px`;
      o.title.style.fontWeight = c.zt > 26 ? 300 : 400;
      o.title.style.transform = `translate(${n2(c.tx - hang(c.zt))}px,${n2(c.ty - c.zt * 1.025)}px)`;
      o.ring.style.fontSize = `${c.zw}px`;
      o.ring.style.left = `${n2(c.x0)}px`;
      o.ring.style.transform = `translateY(${n2(c.wy - c.zw * 1.375)}px)`;
      const { two } = goal(o);
      const ring = ringOf(o.i, c.zw, two);
      ring.items.forEach((q, j) => {
        const { el } = o.words[j];
        const x = placeIn(ring, q, c.s);
        const cut = x < -1 || (!view.phone && x + q.w > view.W - c.x0 + 1);
        const lap = `${Math.floor((q.x + c.s + ring.back(q)) / ring.len)}:${two}`;
        el.style.transform = `translateX(${n2(x)}px)`;
        if (el.cut !== cut) {
          el.cut = cut;
          el.classList.toggle('is-cut', cut);
        }
        // a word that came round to the other side fades in there
        if (el.lap && el.lap !== lap && !cut && !clock.still && Math.abs(x - el.at) > 60) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS.answer, easing: 'ease-out' });
        el.lap = lap;
        el.at = x;
      });
    }
    const a = A.value('axis');
    axisLine.style.opacity = a;
    if (a > 0) {
      const y = A.value('axisFrom');
      const large = shown.length && goal(rows[shown[0]]).two;
      axisLine.style.transform = `translate(${n2(A.value('axisX') - (large ? axis.x : 11))}px,${n2(y)}px)`;
      axisLine.style.height = `${n2(Math.max(0, A.value('axisTo') - y))}px`;
    }
    return moves;
  };
  const frame = () => {
    if (!view) return false;
    const waiting = wait.tick();
    if (place() || A.busy() || clock.now < dotsEnd || written != null) dirty = 2;
    if (dirty) {
      dirty--;
      paintField();
      paintSketch();
    }
    return waiting || dirty > 0;
  };

  // ---------- arriving: time writes the calendar, and every project comes in when its first week is written
  const arrive = () => {
    root.classList.add('is-here');
    if (clock.still) return;
    written = clock.now;
    const momentOf = (part) => {
      let a = 0;
      let b = 1;
      for (let i = 0; i < 18; i++) EASE.exp((a + b) / 2) < part ? (a = (a + b) / 2) : (b = (a + b) / 2);
      return b;
    };
    rows.forEach((o) => {
      if (!o.on) return;
      const to = { ...goal(o) };
      o.cur = { ...to, a: 0 };
      o.to = null;
      send(o, to, MS.list, EASE.enter, momentOf(o.a / N) * 900);
    });
    wake();
  };

  // ---------- life
  listen(window, 'scroll', readFold, { passive: true });
  listen(window, 'resize', () => measure());
  listen(window, 'pageshow', (e) => e.persisted && reset());
  listen(board, 'transitionend', (e) => e.target === board && onHeight?.());
  let inView = false;
  let arrived = !!back;
  root.classList.toggle('is-here', arrived);
  const resized = new ResizeObserver(measure);
  const seen = new IntersectionObserver(
    ([e]) => {
      inView = e.isIntersecting;
      if (!inView || arrived) return;
      arrived = true;
      arrive();
    },
    { rootMargin: '0px 0px -20% 0px' },
  );
  // this week's ring moves once a second, and only while somebody can see it
  const beat = setInterval(() => inView && !document.hidden && !clock.still && wake(), 1000);
  const offTheme = onTheme(() => {
    readColours();
    wake();
  });
  let alive = true;
  let offHome;
  fontsReady().then(() => {
    if (!alive) return;
    root.classList.add('is-on');
    measure();
    if (choice?.range) setRange(...choice.range);
    known = false;
    resized.observe(root);
    seen.observe(root);
    loop.add(frame);
    onHeight?.();
    offHome = addHome('all', home);
  });

  return () => {
    alive = false;
    clearInterval(beat);
    off.abort();
    resized.disconnect();
    seen.disconnect();
    offTheme();
    offHome?.();
    loop.cut(frame);
    return { keep, range };
  };
};
const n2 = (v) => Math.round(v * 100) / 100;
