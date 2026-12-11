// Builds the Lab line drawing in three.js from lab-geometry.json (the same source as the Blender model and the
// Figma drawings). Coordinates are metres: x along the back wall (−14.3..14), y up, z depth (−7.3 back .. +1 front).
// Each geometry group becomes: paper faces (background colour, pushed back with polygonOffset so they hide the
// lines behind them), ink fills, and 1 CSS px lines: crease edges of the solids plus the drawn ink lines.
// Curved solids (cylinders, cones, spheres) also get silhouettes, recomputed whenever the view direction changes.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

type V3 = [number, number, number];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Prim = Record<string, any>;
export interface GeometryFile {
  groups: { name: string; fixed: boolean; prims: Prim[] }[];
}

type Curve = { k: 'cyl'; c0: THREE.Vector3; c1: THREE.Vector3; r0: number; r1: number } | { k: 'sph'; c: THREE.Vector3; r: number };

export interface LabGroup {
  name: string;
  stations: string[]; // station ids this group belongs to ('01', '11'…); empty for architecture
  arch: boolean; // architecture and the Roomba: dim to 45 % instead of 25 %
  frontHide: boolean; // only drawn in the isometric view (table, chairs, front strip, Roomba)
  roomba: boolean;
  root: THREE.Group;
  pickables: THREE.Mesh[];
  paperMat: THREE.MeshBasicMaterial;
  inkMat: THREE.MeshBasicMaterial;
  lineMats: LineMaterial[];
  sil: LineSegments2 | null;
  curves: Curve[];
  box: THREE.Box3; // world bounds (Roomba: at its start position)
  extras: Prim[]; // screen rects and meta records (speakers, printer) for the animators
  anim: Prim[]; // prims drawn live by the animators instead of the static drawing
  leds: THREE.InstancedMesh | null;
  state: { hl: number; dim: number; fade: number };
}

export const ROOMBA_START: [number, number] = [0.4, -2.2];
const FRONT_HIDE = /central table|table items|chairs|Front strip|iso only|Roomba/;

const tri = (arr: number[], a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>) => arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);

function fill(arr: number[], pts: V3[]) {
  let p = pts;
  if (p.length > 3 && p[0].every((v, i) => Math.abs(v - p[p.length - 1][i]) < 1e-9)) p = p.slice(0, -1);
  if (p.length < 3) return;
  const n = [0, 0, 0];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2;
  const [u, v] = ax === 0 ? [1, 2] : ax === 1 ? [2, 0] : [0, 1];
  const c2 = p.map((q) => new THREE.Vector2(q[u], q[v]));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(c2, [])) tri(arr, p[a], p[b], p[c]);
}

function extrusion(arr: number[], base: V3[], e: V3) {
  const top = base.map((q) => [q[0] + e[0], q[1] + e[1], q[2] + e[2]] as V3);
  fill(arr, base);
  fill(arr, top);
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    tri(arr, base[i], base[j], top[j]);
    tri(arr, base[i], top[j], top[i]);
  }
}

const boxGeo = (arr: number[], [x0, x1, y0, y1, z0, z1]: number[]) => {
  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return;
  extrusion(arr, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, z1 - z0]);
};

const ring3 = (c: V3, r: number, axis: 'y' | 'z', n = 32): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n, a = r * Math.cos(t), b = r * Math.sin(t);
    return axis === 'y' ? [c[0] + a, c[1], c[2] + b] : [c[0] + a, c[1] + b, c[2]];
  });

function lathe(arr: number[], c0: V3, c1: V3, r0: number, r1: number, axis: 'y' | 'z') {
  const A = ring3(c0, r0, axis), B = ring3(c1, r1, axis);
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length;
    tri(arr, A[i], A[j], B[j]);
    tri(arr, A[i], B[j], B[i]);
  }
  if (r0 > 1e-6) fill(arr, A);
  if (r1 > 1e-6) fill(arr, B);
}

function appendGeo(arr: number[], g: THREE.BufferGeometry) {
  const ng = g.index ? g.toNonIndexed() : g;
  const pos = ng.getAttribute('position').array;
  for (let i = 0; i < pos.length; i++) arr.push(pos[i]);
}

const segs = (arr: number[], pts: V3[]) => {
  for (let i = 0; i + 1 < pts.length; i++) arr.push(...pts[i], ...pts[i + 1]);
};

function lineObj(pos: number[], mat: LineMaterial) {
  const g = new LineSegmentsGeometry();
  g.setPositions(pos);
  const l = new LineSegments2(g, mat);
  l.computeLineDistances();
  return l;
}

export function buildLab(data: GeometryFile, colors: { ink: THREE.Color; bg: THREE.Color }) {
  const scene = new THREE.Scene();
  const groups: LabGroup[] = [];

  for (const g of data.groups) {
    const P: number[] = [], K: number[] = [], L: number[] = [], D: number[] = [], curves: Curve[] = [];
    const extras: Prim[] = [], anim: Prim[] = [], ledPts: number[][] = [];
    for (const p of g.prims) {
      if (p.t === 'screen' || p.t === 'meta') { extras.push(p); continue; }
      if (p.anim === 'led') { ledPts.push(p.c); continue; }
      if (p.anim) { anim.push(p); continue; }
      const ink = p.fl === '#161616';
      const F = ink ? K : P;
      switch (p.t) {
        case 'box': boxGeo(F, p.b); break;
        case 'poly':
          if (p.fl === 'none') segs(L, [...p.pts, p.pts[0]]);
          else fill(F, p.pts);
          break;
        case 'line': segs(p.dash ? D : L, p.pts); break;
        case 'cyl': {
          const c0: V3 = [p.c[0], p.y[0], p.c[1]], c1: V3 = [p.c[0], p.y[1], p.c[1]];
          lathe(F, c0, c1, p.r, p.r, 'y');
          curves.push({ k: 'cyl', c0: new THREE.Vector3(...c0), c1: new THREE.Vector3(...c1), r0: p.r, r1: p.r });
          break;
        }
        case 'cylZ': {
          const c0: V3 = [p.c[0], p.c[1], p.z[0]], c1: V3 = [p.c[0], p.c[1], p.z[1]];
          lathe(F, c0, c1, p.r, p.r, 'z');
          curves.push({ k: 'cyl', c0: new THREE.Vector3(...c0), c1: new THREE.Vector3(...c1), r0: p.r, r1: p.r });
          break;
        }
        case 'shade': {
          const c0: V3 = [p.c[0], p.y[0], p.c[1]], c1: V3 = [p.c[0], p.y[1], p.c[1]];
          lathe(F, c0, c1, p.r0, p.r1, 'y');
          curves.push({ k: 'cyl', c0: new THREE.Vector3(...c0), c1: new THREE.Vector3(...c1), r0: p.r0, r1: p.r1 });
          break;
        }
        case 'sph':
          appendGeo(F, new THREE.SphereGeometry(p.r, 24, 12).translate(p.c[0], p.c[1], p.c[2]));
          curves.push({ k: 'sph', c: new THREE.Vector3(...p.c), r: p.r });
          break;
        case 'dot': appendGeo(K, new THREE.SphereGeometry(Math.max(p.r, 0.008), 8, 6).translate(p.c[0], p.c[1], p.c[2])); break;
        case 'torus': {
          const t = new THREE.TorusGeometry(p.r, p.m, 16, 40);
          if (p.plane === 'xz') t.rotateX(Math.PI / 2);
          appendGeo(P, t.translate(p.c[0], p.c[1], p.c[2]));
          const axis = p.plane === 'xz' ? 'y' : 'z';
          for (const r of [p.r + p.m, p.r - p.m]) { const c = ring3(p.c, r, axis, 40); segs(L, [...c, c[0]]); }
          break;
        }
        case 'prism': extrusion(F, p.tri.map(([x, z]: number[]) => [x, p.y[0], z]), [0, p.y[1] - p.y[0], 0]); break;
        case 'extrude': extrusion(F, p.pts.map(([x, y]: number[]) => [x, y, p.z[0]]), [0, 0, p.z[1] - p.z[0]]); break;
        case 'extrudeX': extrusion(F, p.pts.map(([y, z]: number[]) => [p.x[0], y, z]), [p.x[1] - p.x[0], 0, 0]); break;
        case 'canvas': {
          const o = p.o, u = p.u, v = p.v;
          const q: V3[] = [o, [o[0] + u[0], o[1] + u[1], o[2] + u[2]], [o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]], [o[0] + v[0], o[1] + v[1], o[2] + v[2]]];
          extrusion(F, q, [0, 0, p.d]);
          break;
        }
        case 'wall_left': boxGeo(P, [-14.3, -14.0, 0, 6.5, -7.3, 1]); break;
      }
    }

    const head = g.name.split(' — ')[0];
    const stations = /Front strip/.test(head) ? [] : head.split(' + ').map((s) => s.slice(0, 2)).filter((n) => n !== '00');
    const roomba = /robot vacuum/.test(g.name);
    const root = new THREE.Group();
    root.name = g.name;

    const paperMat = new THREE.MeshBasicMaterial({ color: colors.bg, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const inkMat = new THREE.MeshBasicMaterial({ color: colors.ink, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 0.5 });
    const lineMat = new LineMaterial({ color: colors.ink, linewidth: 1 });
    const dashMat = new LineMaterial({ color: colors.ink, linewidth: 1, dashed: true, dashSize: 0.08, gapSize: 0.08 });
    const pickables: THREE.Mesh[] = [];

    const box = new THREE.Box3();
    const grow = (a: number[]) => { for (let i = 0; i < a.length; i += 3) box.expandByPoint(new THREE.Vector3(a[i], a[i + 1], a[i + 2])); };
    grow(P); grow(K); grow(L); grow(D);

    // the Roomba is built around its own centre so it can drive and turn
    const off = roomba ? new THREE.Vector3(ROOMBA_START[0], 0, ROOMBA_START[1]) : null;
    const local = (a: number[]) => (off ? a.map((v, i) => v - (i % 3 === 0 ? off.x : i % 3 === 2 ? off.z : 0)) : a);

    if (P.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(local(P), 3));
      const mesh = new THREE.Mesh(geo, paperMat);
      root.add(mesh);
      pickables.push(mesh);
      const edges = new THREE.EdgesGeometry(geo, 30).getAttribute('position').array;
      for (let i = 0; i < edges.length; i++) L.push(edges[i] + (off ? (i % 3 === 0 ? off.x : i % 3 === 2 ? off.z : 0) : 0));
    }
    if (K.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(local(K), 3));
      const mesh = new THREE.Mesh(geo, inkMat);
      root.add(mesh);
      pickables.push(mesh);
    }
    if (L.length) root.add(lineObj(local(L), lineMat));
    if (D.length) root.add(lineObj(local(D), dashMat));
    let leds: THREE.InstancedMesh | null = null;
    if (ledPts.length) {
      leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), ledPts.length);
      const m = new THREE.Matrix4();
      ledPts.forEach((c, i) => { leds!.setMatrixAt(i, m.makeTranslation(c[0], c[1], c[2])); leds!.setColorAt(i, colors.ink); });
      root.add(leds);
      for (const c of ledPts) box.expandByPoint(new THREE.Vector3(c[0], c[1], c[2]));
    }
    let sil: LineSegments2 | null = null;
    if (curves.length) {
      sil = lineObj([0, 0, 0, 0, 0, 0], lineMat);
      root.add(sil);
    }
    if (off) root.position.copy(off);

    const lg: LabGroup = {
      name: g.name,
      stations,
      arch: !stations.length,
      frontHide: FRONT_HIDE.test(g.name),
      roomba,
      root,
      pickables,
      paperMat,
      inkMat,
      lineMats: [lineMat, dashMat],
      sil,
      curves,
      box,
      extras,
      anim,
      leds,
      state: { hl: 0, dim: 1, fade: 1 },
    };
    for (const m of pickables) m.userData.group = lg;
    groups.push(lg);
    scene.add(root);
  }
  return { scene, groups };
}

// Silhouettes of curved solids for a view direction (toward the viewer).
const _s = new THREE.Vector3(), _a = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
export function updateSilhouettes(groups: LabGroup[], dir: THREE.Vector3) {
  for (const g of groups) {
    if (!g.sil) continue;
    const pos: number[] = [];
    const off = g.roomba ? [ROOMBA_START[0], 0, ROOMBA_START[1]] : [0, 0, 0];
    for (const c of g.curves) {
      if (c.k === 'cyl') {
        _a.subVectors(c.c1, c.c0).normalize();
        _s.crossVectors(_a, dir);
        if (_s.lengthSq() < 1e-6) continue;
        _s.normalize();
        for (const sg of [1, -1])
          pos.push(
            c.c0.x + _s.x * c.r0 * sg - off[0], c.c0.y + _s.y * c.r0 * sg, c.c0.z + _s.z * c.r0 * sg - off[2],
            c.c1.x + _s.x * c.r1 * sg - off[0], c.c1.y + _s.y * c.r1 * sg, c.c1.z + _s.z * c.r1 * sg - off[2],
          );
      } else {
        _u.crossVectors(dir, Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
        _w.crossVectors(dir, _u).normalize();
        const n = 40;
        for (let i = 0; i < n; i++) {
          const t0 = (2 * Math.PI * i) / n, t1 = (2 * Math.PI * (i + 1)) / n;
          for (const t of [t0, t1])
            pos.push(c.c.x + c.r * (Math.cos(t) * _u.x + Math.sin(t) * _w.x) - off[0], c.c.y + c.r * (Math.cos(t) * _u.y + Math.sin(t) * _w.y), c.c.z + c.r * (Math.cos(t) * _u.z + Math.sin(t) * _w.z) - off[2]);
        }
      }
    }
    if (!pos.length) pos.push(0, 0, 0, 0, 0, 0);
    g.sil.geometry.dispose();
    const geo = new LineSegmentsGeometry();
    geo.setPositions(pos);
    g.sil.geometry = geo;
  }
}
