// Live parts of the Lab drawing: screens, LEDs, speakers, the delta printer and the Roomba.
// Everything is drawn in the same 1 px ink as the room and follows the station's highlight and dimming:
// animated lines use their group's line material; LEDs and sound waves mix their own colours per frame.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { LabGroup } from './scene';

type V3 = [number, number, number];
type Colors = { ink: THREE.Color; bg: THREE.Color; link: THREE.Color; on: THREE.Color };

// a set of line segments rebuilt every frame
class Live {
  obj: LineSegments2;
  constructor(mat: LineMaterial, parent: THREE.Object3D) {
    this.obj = new LineSegments2(new LineSegmentsGeometry(), mat);
    this.obj.frustumCulled = false;
    parent.add(this.obj);
  }
  set(pos: number[]) {
    if (!pos.length) pos = [0, 0, 0, 0, 0, 0];
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    this.obj.geometry.dispose();
    this.obj.geometry = g;
  }
}

const seg = (out: number[], a: V3, b: V3) => out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
const poly = (out: number[], pts: V3[], close = false) => {
  for (let i = 0; i + 1 < pts.length; i++) seg(out, pts[i], pts[i + 1]);
  if (close && pts.length > 2) seg(out, pts[pts.length - 1], pts[0]);
};
const rect = (out: number[], P: (u: number, v: number) => V3, u0: number, v0: number, u1: number, v1: number) =>
  poly(out, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], true);
const ring = (out: number[], P: (u: number, v: number) => V3, cu: number, cv: number, r: number, n = 12) =>
  poly(out, Array.from({ length: n }, (_, i) => P(cu + r * Math.cos((i / n) * Math.PI * 2), cv + r * Math.sin((i / n) * Math.PI * 2))), true);
const fract = (x: number) => x - Math.floor(x);
const hash = (n: number) => fract(Math.sin(n * 127.1) * 43758.5453);

// ---------- beat clock
// The speakers and the Eurorack follow one shared beat. By default it is an idle groove (72 bpm, soft); a music
// player can take it over with setBeat (see the music widget pre-project): tempo, the beat phase at a given time
// and an energy level 0–1 that scales how far and how bright the waves go.
export interface Beat {
  bpm: number;
  energy: number; // 0–1
  t0: number; // stage time (s) of a downbeat
  playing: boolean;
}
export const IDLE_BEAT: Beat = { bpm: 72, energy: 0.55, t0: 0, playing: false };
const beatPhase = (b: Beat, t: number) => Math.max(0, (t - b.t0) * (b.bpm / 60)); // beats since t0
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

export interface Animators {
  setBeat(b: Partial<Beat>, now: number): void;
  update(t: number, dt: number, roombaOn: boolean): void;
  colorize(groupColor: (g: LabGroup) => THREE.Color, dimOf: (g: LabGroup) => number): void;
  materials: LineMaterial[];
}

export function makeAnimators(groups: LabGroup[], colors: Colors): Animators {
  const updaters: ((t: number, dt: number) => void)[] = [];
  const colorizers: ((gc: (g: LabGroup) => THREE.Color, dimOf: (g: LabGroup) => number) => void)[] = [];
  const materials: LineMaterial[] = [];
  const beat: Beat = { ...IDLE_BEAT };
  let energy = beat.energy; // eased toward beat.energy so tempo or energy changes never jump

  for (const g of groups) {
    const mat = g.lineMats[0];

    // ---------- screens
    for (const sc of g.extras.filter((e) => e.t === 'screen')) {
      const [ox, oy, oz] = sc.o as V3, w = sc.w as number, h = sc.h as number;
      const P = (u: number, v: number): V3 => [ox + u * w, oy + v * h, oz];
      const live = new Live(mat, g.root);
      const kind = sc.kind as string;
      if (kind === 'code') {
        // an editor typing, line by line, with a blinking block cursor; scrolls when the page is full
        const lens = Array.from({ length: 40 }, (_, i) => 0.25 + hash(i + 1) * 0.6);
        const ind = Array.from({ length: 40 }, (_, i) => (hash(i + 7) > 0.6 ? 0.08 : hash(i + 3) > 0.8 ? 0.16 : 0));
        updaters.push((t) => {
          const out: number[] = [];
          const chars = t * 1.6; // lines per second, roughly
          const done = Math.floor(chars), part = chars - done, rows = 9, lh = 0.1;
          const first = Math.max(0, done - rows + 1);
          for (let r = 0; r < rows; r++) {
            const i = first + r;
            if (i > done) break;
            const k = i % lens.length, x0 = 0.06 + ind[k], len = i === done ? lens[k] * part : lens[k];
            const v = 0.9 - r * lh;
            if (len > 0.01) seg(out, P(x0, v), P(Math.min(0.94, x0 + len), v));
            if (i === done && fract(t * 1.6) < 0.5) rect(out, P, Math.min(0.92, x0 + len + 0.02), v - 0.03, Math.min(0.95, x0 + len + 0.05), v + 0.03);
          }
          live.set(out);
        });
      } else if (kind === 'design') {
        // a wireframe board: three cards, a selection that moves between them, two progress bars
        updaters.push((t) => {
          const out: number[] = [];
          const cards = [0.06, 0.37, 0.68];
          for (const u of cards) {
            rect(out, P, u, 0.47, u + 0.26, 0.9);
            seg(out, P(u, 0.47), P(u + 0.26, 0.9));
            seg(out, P(u, 0.9), P(u + 0.26, 0.47));
          }
          const k = Math.floor(t / 1.6) % 3, e = Math.min(1, fract(t / 1.6) * 4);
          const u = cards[(k + 2) % 3] + (cards[k] - cards[(k + 2) % 3]) * (1 - Math.pow(1 - e, 3));
          rect(out, P, u - 0.025, 0.43, u + 0.285, 0.94);
          seg(out, P(0.06, 0.24), P(0.06 + 0.88 * fract(t / 5), 0.24));
          seg(out, P(0.06, 0.1), P(0.06 + 0.88 * (0.5 + 0.4 * Math.sin(t * 0.9)), 0.1));
          live.set(out);
        });
      } else if (kind === 'llm') {
        // a network graph with a pulse running along its edges, and a chat that types its replies
        const nd: [number, number][] = [[0.15, 0.54], [0.29, 0.8], [0.29, 0.27], [0.46, 0.68], [0.46, 0.39], [0.61, 0.54]];
        const ed: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 4], [1, 4], [2, 3], [3, 5], [4, 5]];
        updaters.push((t) => {
          const out: number[] = [];
          for (const [a, b] of ed) seg(out, P(nd[a][0] * 0.62, nd[a][1]), P(nd[b][0] * 0.62, nd[b][1]));
          nd.forEach(([u, v], i) => ring(out, P, u * 0.62, v, 0.045 + (Math.floor(t * 2) % 6 === i ? 0.02 : 0), 10));
          const [a, b] = ed[Math.floor(t * 1.5) % ed.length], f = fract(t * 1.5);
          const pu = (nd[a][0] + (nd[b][0] - nd[a][0]) * f) * 0.62, pv = nd[a][1] + (nd[b][1] - nd[a][1]) * f;
          rect(out, P, pu - 0.018, pv - 0.03, pu + 0.018, pv + 0.03);
          const cyc = fract(t / 9) * 9;
          [[0.86, 0.25, 0], [0.66, 0.3, 1.6], [0.46, 0.22, 3.4], [0.26, 0.28, 5.2]].forEach(([v, len, at], i) => {
            if (cyc < at) return;
            const L = Math.min(len, (cyc - at) * 0.35), u0 = i % 2 ? 0.63 : 0.67;
            if (L > 0.02) rect(out, P, u0, v - 0.06, u0 + L, v + 0.05);
          });
          live.set(out);
        });
      } else if (kind === 'scope') {
        // the oscilloscope trace drifts and breathes
        updaters.push((t) => {
          const out: number[] = [];
          const amp = 0.28 + 0.08 * Math.sin(t * 0.7);
          const pts: V3[] = Array.from({ length: 28 }, (_, i) => { const u = 0.04 + (i / 27) * 0.92; return P(u, 0.5 + amp * Math.sin(u * 14 - t * 6)); });
          poly(out, pts);
          seg(out, P(0.04, 0.5), P(0.07, 0.5));
          live.set(out);
        });
      }
    }

    // ---------- speakers: one slow wave per beat that swells out and fades, two in flight, and a note now and then
    for (const sp of g.extras.filter((e) => e.speaker)) {
      const [x, y, z, r] = sp.speaker as number[];
      const rings = [0, 1].map(() => {
        const m = new LineMaterial({ color: colors.ink, linewidth: 1, transparent: true });
        materials.push(m);
        return { live: new Live(m, g.root), m, a: 0 };
      });
      const note = { live: new Live(mat, g.root) };
      const side = x > 4.5 ? 1 : -1;
      updaters.push((t) => {
        const ph = beatPhase(beat, t);
        rings.forEach((rg, i) => {
          // ring i carries every other beat, so each one has two beats to travel: a long, unhurried swell
          const f = fract((ph - i) / 2);
          const R = r * 1.15 + easeOut(f) * (0.16 + 0.22 * energy);
          const out: number[] = [];
          const n = 20, span = Math.PI / 1.5;
          for (let k = 0; k < n; k++) {
            const a0 = -span / 2 + (k / n) * span, a1 = -span / 2 + ((k + 1) / n) * span;
            for (const s of [1, -1]) seg(out, [x + s * R * Math.cos(a0), y + R * Math.sin(a0), z + 0.004], [x + s * R * Math.cos(a1), y + R * Math.sin(a1), z + 0.004]);
          }
          rg.live.set(out);
          // fade in over the first tenth, then out slowly
          rg.a = Math.min(1, f * 10) * Math.pow(1 - f, 1.6) * (0.45 + 0.55 * energy);
        });
        // a note rises from one speaker every 4 beats, alternating sides, and drifts like it is carried by the sound
        const out: number[] = [];
        const bar = Math.floor(ph / 4), f = fract(ph / 4);
        if ((bar % 2 === 0) === side > 0 && f < 0.9) {
          const nx = x + side * (0.1 + f * 0.08) + Math.sin(f * Math.PI * 2) * 0.02, ny = y + 0.28 + easeOut(f) * 0.4;
          const P = (u: number, v: number): V3 => [nx + u, ny + v, z + 0.004];
          ring(out, P, 0, 0, 0.022, 10);
          seg(out, P(0.022, 0), P(0.022, 0.1));
          seg(out, P(0.022, 0.1), P(0.052, 0.075));
        }
        note.live.set(out);
      });
      colorizers.push((gc, dimOf) => {
        const c = gc(g);
        for (const rg of rings) rg.m.color.copy(colors.bg).lerp(c, rg.a * Math.min(1, dimOf(g) * 1.2));
      });
    }

    // ---------- LEDs: blinking at their own pace (rack: steady activity; Eurorack: on the beat)
    if (g.leds) {
      const n = g.leds.count, rack = /server rack/.test(g.name);
      const state = new Float32Array(n), next = new Float32Array(n).map((_, i) => hash(i + 11) * 2);
      const tmp = new THREE.Color(), on = new THREE.Color();
      let base = colors.ink.clone(), onDim = 1;
      updaters.push((t) => {
        for (let i = 0; i < n; i++) {
          if (t >= next[i]) {
            state[i] = state[i] > 0.5 ? 0 : 1;
            const spb = 60 / beat.bpm;
            next[i] = t + (rack ? 0.05 + hash(i + t) * (state[i] ? 0.25 : 0.9) : spb * (hash(i * 3 + Math.floor(t)) > 0.5 ? 0.5 : 1));
          }
          on.copy(colors.bg).lerp(rack ? colors.on : colors.link, onDim);
          tmp.copy(base).lerp(on, state[i]);
          g.leds!.setColorAt(i, tmp);
        }
        g.leds!.instanceColor!.needsUpdate = true;
      });
      colorizers.push((gc, dimOf) => {
        base = gc(g).clone();
        onDim = dimOf(g);
      });
    }

    // ---------- delta printer: the effector traces each layer while the print grows
    const pr = g.extras.find((e) => e.printer)?.printer;
    if (pr) {
      const [cx, cz] = pr.c as number[], tri = pr.tri as number[][], bed = pr.bed as number, arm = pr.arm as number;
      const live = new Live(mat, g.root);
      const printMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 1, 8, 1).translate(0, 0.5, 0), g.paperMat);
      const printEdges = new LineSegments2(new LineSegmentsGeometry().setPositions([...new THREE.EdgesGeometry(printMesh.geometry, 20).getAttribute('position').array]), mat);
      for (const o of [printMesh, printEdges]) { o.position.set(cx, bed, cz); g.root.add(o); }
      const effMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), g.paperMat);
      g.root.add(effMesh);
      const carts = tri.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.07), g.paperMat); g.root.add(m); return m; });
      updaters.push((t) => {
        const cyc = fract(t / 26) * 26, p = Math.min(cyc / 22, 1) * 0.12;
        const h = Math.max(0.002, p);
        printMesh.scale.y = h;
        printEdges.scale.y = h;
        const a = t * 4, printing = cyc < 22, rr = printing ? 0.03 : 0;
        const ex = cx + rr * Math.cos(a), ez = cz + rr * Math.sin(a);
        const tip = bed + h + 0.004 + (printing ? 0 : (cyc - 22) * 0.04);
        const eY = tip + 0.09;
        effMesh.position.set(ex, eY + 0.01, ez);
        const out: number[] = [];
        seg(out, [ex, tip, ez], [ex, eY - 0.01, ez]);
        tri.forEach(([tx, tz], i) => {
          const bx = ex + (tx - cx) * 0.2, bz = ez + (tz - cz) * 0.2;
          const topx = tx + (cx - tx) * 0.15, topz = tz + (cz - tz) * 0.15;
          const d = Math.hypot(topx - bx, topz - bz), cy = eY + Math.sqrt(Math.max(arm * arm - d * d, 0));
          seg(out, [bx, eY, bz], [topx, cy, topz]);
          carts[i].position.set(tx, cy, tz);
        });
        // layer lines on the print
        for (let k = 1; k * 0.012 < h; k++) {
          const y = bed + k * 0.012, r = 0.034 - (0.004 * k * 0.012) / 1, n = 8;
          for (let j = 0; j < n; j++) {
            const a0 = (j / n) * Math.PI * 2 + Math.PI / 8, a1 = ((j + 1) / n) * Math.PI * 2 + Math.PI / 8;
            seg(out, [cx + r * Math.cos(a0), y, cz + r * Math.sin(a0)], [cx + r * Math.cos(a1), y, cz + r * Math.sin(a1)]);
          }
        }
        live.set(out);
      });
      // static edges for the moving solids
      for (const m of [effMesh, ...carts]) {
        const e = new LineSegments2(new LineSegmentsGeometry().setPositions([...new THREE.EdgesGeometry(m.geometry, 20).getAttribute('position').array]), mat);
        m.add(e);
      }
    }
  }

  // ---------- Roomba: drives straight, and on a bump backs off and turns a random amount
  const roomba = groups.find((g) => g.roomba);
  const obstacles: { x0: number; x1: number; z0: number; z1: number }[] = [];
  const R = 0.19;
  for (const g of groups) {
    if (g.roomba || g.box.isEmpty() || g.box.min.y > 0.25) continue;
    const b = g.box;
    if (b.max.x - b.min.x > 8 || b.max.z - b.min.z > 6) continue; // floor, walls, roof
    if (/route|rug/.test(g.name) && b.max.y < 0.05) continue;
    obstacles.push({ x0: b.min.x - R, x1: b.max.x + R, z0: b.min.z - R, z1: b.max.z + R });
  }
  const blocked = (x: number, z: number) =>
    x < -14 + R || x > 14 - R || z < -6.95 + R || z > 0.95 - R || obstacles.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
  const bot = { x: 0.4, z: -2.2, h: 2.4, turn: 0, target: 0, wobble: 0 };
  if (blocked(bot.x, bot.z)) {
    outer: for (let x = -3; x < 3; x += 0.25) for (let z = -1.5; z > -6; z -= 0.25) if (!blocked(x, z)) { bot.x = x; bot.z = z; break outer; }
  }
  const driveBot = (dt: number) => {
    if (!roomba) return;
    if (bot.turn) {
      const step = Math.sign(bot.target - bot.h) * Math.min(Math.abs(bot.target - bot.h), 2.6 * dt);
      bot.h += step;
      if (Math.abs(bot.target - bot.h) < 1e-3) bot.turn = 0;
    } else {
      const v = 0.32;
      bot.wobble += dt;
      const nx = bot.x + Math.sin(bot.h) * v * dt, nz = bot.z + Math.cos(bot.h) * v * dt;
      if (blocked(nx, nz)) {
        bot.x -= Math.sin(bot.h) * 0.03;
        bot.z -= Math.cos(bot.h) * 0.03;
        bot.turn = 1;
        bot.target = bot.h + (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.5 + Math.random() * Math.PI * 0.8);
      } else {
        bot.x = nx;
        bot.z = nz;
      }
    }
    roomba.root.position.set(bot.x, 0, bot.z);
    roomba.root.rotation.y = bot.h;
    roomba.box.setFromCenterAndSize(new THREE.Vector3(bot.x, 0.05, bot.z), new THREE.Vector3(0.36, 0.1, 0.36));
  };
  driveBot(0);

  return {
    materials,
    setBeat(b, now) {
      b = Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined && !Number.isNaN(v)));
      if (b.bpm && b.bpm !== beat.bpm && b.t0 === undefined) b.t0 = now - beatPhase(beat, now) * (60 / b.bpm); // keep the phase
      Object.assign(beat, b);
    },
    update(t, dt, roombaOn) {
      energy += (beat.energy - energy) * Math.min(1, dt * 1.5);
      for (const u of updaters) u(t, dt);
      if (roombaOn) driveBot(Math.min(dt, 0.1));
    },
    colorize(gc, dimOf) {
      for (const c of colorizers) c(gc, dimOf);
    },
  };
}
