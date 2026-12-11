// Lab stage: the Three.js controller behind the Home/Lab hero (Figma "Home/Lab — stage, states and build notes").
// Two orthographic views (Front, Isometric) that tween into each other, hover and select per station, a panel
// (desktop) or bottom sheet (mobile), and the Roomba looping its route in the isometric view.
// Renders on demand; continuously only while the Roomba drives and the stage is on screen.
import * as THREE from 'three';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { gsap, reduceMotion } from '../motion';
import { buildLab, updateSilhouettes, type GeometryFile, type LabGroup } from './scene';
import { makeAnimators } from './animate';
import type { Station } from '../../data/lab';

type View = 'front' | 'iso';
const DIRS: Record<View, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0, 1),
  iso: new THREE.Vector3(1, 1, 1).normalize(),
};
const UP = new THREE.Vector3(0, 1, 0);
const PANEL_W = 400;
const MAGNET = 28; // px: a station within this distance of the pointer counts as hovered

interface Cam { dir: THREE.Vector3; target: THREE.Vector3; ppm: number }

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000';

export interface LabStage {
  hover(id: string | null): void;
  select(id: string | null): void;
  destroy(): void;
}

export async function mountLabStage(root: HTMLElement, stations: Station[]): Promise<LabStage | null> {
  const canvasWrap = root.querySelector<HTMLElement>('[data-canvas]')!;
  const brackets = root.querySelector<HTMLElement>('[data-brackets]')!;
  const tip = root.querySelector<HTMLElement>('[data-tip]')!;
  const panel = root.querySelector<HTMLElement>('[data-panel]')!;
  const hint = root.querySelector<HTMLElement>('[data-hint]')!;
  const live = root.querySelector<HTMLElement>('[data-live]')!;
  const scaleBar = root.querySelector<HTMLElement>('[data-scale]')!;
  const scrub = root.querySelector<HTMLElement>('[data-scrub]');
  const viewBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const byId = Object.fromEntries(stations.map((s) => [s.id, s]));
  const hintIdle = hint.textContent ?? '';

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    root.classList.add('is-fallback');
    return null;
  }
  const data: GeometryFile = await (await fetch('/lab/lab-geometry.json')).json();

  const colors = { ink: new THREE.Color(), bg: new THREE.Color(), link: new THREE.Color(), on: new THREE.Color() };
  const readColors = () => {
    colors.ink.set(css('--cds-icon-primary'));
    colors.bg.set(css('--cds-background'));
    colors.link.set(css('--cds-link-primary'));
    colors.on.set(css('--cds-support-success'));
    renderer.setClearColor(colors.bg);
  };
  readColors();

  const { scene, groups } = buildLab(data, colors);
  const anims = makeAnimators(groups, colors);
  const lineMats: LineMaterial[] = [...groups.flatMap((g) => g.lineMats), ...anims.materials];
  const pickables = groups.flatMap((g) => g.pickables);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  canvasWrap.appendChild(renderer.domElement);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

  let W = 1, H = 1;
  const mobile = () => W < 672;
  // every visit opens on the front elevation; the iso view is one click away
  let view: View = 'front';
  let hovered: string | null = null;
  let selected: string | null = null;
  const cam: Cam = { dir: DIRS.front.clone(), target: new THREE.Vector3(), ppm: 50 };
  let fitPpm = 50;

  // ---------- camera
  const basis = (dir: THREE.Vector3) => {
    const right = new THREE.Vector3().crossVectors(UP, dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    return { right, up };
  };
  const shownIn = (g: LabGroup, v: View) => !(v === 'front' && g.frontHide);
  // projected bounds of everything drawn in a view, in camera right/up metres
  const extent = (v: View, only?: (g: LabGroup) => boolean) => {
    const { right, up } = basis(DIRS[v]);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const p = new THREE.Vector3();
    for (const g of groups) {
      if (!shownIn(g, v) || (only && !only(g)) || g.box.isEmpty()) continue;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? g.box.max.x : g.box.min.x, i & 2 ? g.box.max.y : g.box.min.y, i & 4 ? g.box.max.z : g.box.min.z);
        const a = p.dot(right), b = p.dot(up);
        x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
      }
    }
    return { x0, x1, y0, y1, right, up };
  };
  const extents: Record<View, ReturnType<typeof extent>> = { front: extent('front'), iso: extent('iso') };
  const isoStations = extent('iso', (g) => g.stations.length > 0);
  const ISO_ZOOM = 1.28; // room height on stage, × stage height (Figma 215:4730 was 1.07; zoomed in further)
  const ISO_SHIFT: [number, number] = [0.085, -0.085]; // station centre offset on stage, × W and × H (right, up)

  // the whole room for a view: front edge to edge (about 34 px/m on mobile, panned), iso fills the stage height
  const roomCam = (v: View): Cam => {
    const e = extents[v];
    const bw = e.x1 - e.x0, bh = e.y1 - e.y0;
    let ppm: number;
    if (v === 'front') ppm = mobile() ? 34 : Math.min(W / bw, (H - 96) / bh);
    else ppm = mobile() ? Math.min(W / bw, (H - 120) / bh) : Math.min((H * ISO_ZOOM) / bh, (W * 1.18) / bw);
    // iso frames the stations, not the room's bounding box: the empty floor corners (front left, back right) crop
    // off the stage, and the drawing's centre of mass (the back wall) sits a little right of and below centre,
    // clear of the title at top left
    let cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2 + (v === 'front' ? 8 / ppm : 0);
    if (v === 'iso' && !mobile()) {
      const s = isoStations;
      cx = (s.x0 + s.x1) / 2 - (W * ISO_SHIFT[0]) / ppm;
      cy = (s.y0 + s.y1) / 2 - (H * ISO_SHIFT[1]) / ppm;
    }
    const target = e.right.clone().multiplyScalar(cx).addScaledVector(e.up, cy);
    return { dir: DIRS[v].clone(), target, ppm };
  };

  // groups that frame a station: the ones it leads (shared groups such as the left wall belong to their first station)
  const own = (id: string) => (groups.some((g) => g.stations[0] === id) ? (g: LabGroup) => g.stations[0] === id : (g: LabGroup) => g.stations.includes(id));

  // a station, zoomed and kept clear of the panel (desktop) or the sheet (mobile)
  const stationCam = (v: View, id: string): Cam => {
    const base = roomCam(v);
    const e = extent(v, own(id));
    const ppm = (mobile() ? fitPpmFor(v) : base.ppm) * (v === 'front' ? 1.9 : 1.6);
    const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
    let sx = W / 2, sy = H / 2; // where the station should land on the stage
    if (!mobile()) sx = (W - PANEL_W) / 2;
    else {
      const r = root.getBoundingClientRect();
      const sheetTop = window.innerHeight - sheetHeight();
      sy = Math.max(48, (Math.min(r.bottom, sheetTop) - r.top) / 2);
    }
    const target = e.right.clone().multiplyScalar(cx + (W / 2 - sx) / ppm).addScaledVector(e.up, cy - (H / 2 - sy) / ppm);
    return { dir: DIRS[v].clone(), target, ppm };
  };
  const fitPpmFor = (v: View) => {
    const e = extents[v];
    return Math.min(W / (e.x1 - e.x0), H / (e.y1 - e.y0));
  };
  const sheetHeight = () => Math.min(470, window.innerHeight * 0.6);

  const applyCam = () => {
    camera.position.copy(cam.target).addScaledVector(cam.dir, 150);
    camera.up.copy(UP);
    camera.lookAt(cam.target);
    camera.zoom = cam.ppm;
    camera.updateProjectionMatrix();
  };

  // keep the drawing covering the stage when it is larger than the stage; centre it when it is smaller
  const clampCam = () => {
    const { right, up } = basis(cam.dir);
    const e = extent(view);
    const hw = W / 2 / cam.ppm, hh = H / 2 / cam.ppm;
    let tx = cam.target.dot(right), ty = cam.target.dot(up);
    const pad = 24 / cam.ppm;
    tx = e.x1 - e.x0 + 2 * pad > 2 * hw ? THREE.MathUtils.clamp(tx, e.x0 - pad + hw, e.x1 + pad - hw) : (e.x0 + e.x1) / 2;
    ty = e.y1 - e.y0 + 2 * pad > 2 * hh ? THREE.MathUtils.clamp(ty, e.y0 - pad + hh, e.y1 + pad - hh) : ty;
    cam.target.copy(right.multiplyScalar(tx)).addScaledVector(up, ty);
  };

  let camTween: gsap.core.Tween | null = null;
  let lastDir = new THREE.Vector3();
  const tweenTo = (to: Cam, duration = 0.7, onDone?: () => void) => {
    camTween?.kill();
    const from: Cam = { dir: cam.dir.clone(), target: cam.target.clone(), ppm: cam.ppm };
    const set = (t: number) => {
      cam.dir.copy(from.dir).lerp(to.dir, t).normalize();
      cam.target.copy(from.target).lerp(to.target, t);
      cam.ppm = Math.exp(THREE.MathUtils.lerp(Math.log(from.ppm), Math.log(to.ppm), t));
      requestRender();
    };
    if (reduceMotion() || duration === 0) {
      set(1);
      onDone?.();
      return;
    }
    const o = { t: 0 };
    camTween = gsap.to(o, { t: 1, duration, ease: 'expressive', onUpdate: () => set(o.t), onComplete: () => { camTween = null; onDone?.(); } });
  };

  // ---------- colours and states
  const tmp = new THREE.Color();
  const lineColor = new Map<LabGroup, THREE.Color>();
  const applyColors = () => {
    for (const g of groups) {
      const { hl, dim, fade } = g.state;
      tmp.copy(colors.ink).lerp(colors.link, hl);
      const c = colors.bg.clone().lerp(tmp, dim * fade);
      lineColor.set(g, c);
      for (const m of g.lineMats) m.color.copy(c);
      g.inkMat.color.copy(c);
      g.paperMat.color.copy(colors.bg);
      const tr = fade < 0.999;
      if (g.paperMat.transparent !== tr) { g.paperMat.transparent = tr; g.inkMat.transparent = tr; g.paperMat.needsUpdate = g.inkMat.needsUpdate = true; }
      g.paperMat.opacity = g.inkMat.opacity = fade;
      g.root.visible = fade > 0.001;
    }
    anims.colorize((g) => lineColor.get(g) ?? colors.ink, (g) => g.state.dim * g.state.fade);
  };

  const focus = () => selected ?? hovered;
  const updateStates = () => {
    const f = focus();
    const into = !!f;
    for (const g of groups) {
      const hl = f && g.stations.includes(f) ? 1 : 0;
      const dim = !f || hl ? 1 : g.arch ? 0.45 : 0.25;
      gsap.to(g.state, { hl, dim, duration: reduceMotion() ? 0 : into ? 0.07 : 0.11, ease: 'productive', overwrite: 'auto', onUpdate: requestRender });
    }
    requestRender();
  };

  // ---------- overlays: corner brackets and tooltip around the focused station
  const screenRect = (id: string) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const p = new THREE.Vector3();
    const mine = own(id);
    for (const g of groups) {
      if (!mine(g) || !g.root.visible) continue;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? g.box.max.x : g.box.min.x, i & 2 ? g.box.max.y : g.box.min.y, i & 4 ? g.box.max.z : g.box.min.z).project(camera);
        const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    return x0 < x1 ? { x0, x1, y0, y1 } : null;
  };
  const placeOverlays = () => {
    const f = focus();
    const r = f ? screenRect(f) : null;
    root.classList.toggle('has-focus', !!r);
    if (!f || !r) return;
    const pad = 12;
    brackets.style.transform = `translate(${r.x0 - pad}px, ${r.y0 - pad}px)`;
    brackets.style.width = `${r.x1 - r.x0 + 2 * pad}px`;
    brackets.style.height = `${r.y1 - r.y0 + 2 * pad}px`;
    const showTip = !selected && !!hovered;
    root.classList.toggle('has-tip', showTip);
    if (showTip) {
      const cx = (r.x0 + r.x1) / 2;
      const tw = tip.offsetWidth;
      const left = THREE.MathUtils.clamp(cx - tw / 2, 16, W - tw - 16);
      tip.style.transform = `translate(${left}px, ${r.y0 - pad - 10 - tip.offsetHeight}px)`;
      tip.style.setProperty('--caret', `${cx - left}px`);
    }
  };

  const scaleUpdate = () => {
    // 0 · 1 · 2 · 5 m: true length in front; along the room's axes in iso (each axis is foreshortened to √(2/3))
    const along = Math.hypot(cam.dir.x, cam.dir.z) > 0.01 ? Math.sqrt(1 - cam.dir.x * cam.dir.x) : 1;
    scaleBar.style.setProperty('--m', `${cam.ppm * along}px`);
  };
  const scrubUpdate = () => {
    if (!scrub) return;
    const { right } = basis(cam.dir);
    const e = extent(view);
    const tx = cam.target.dot(right), hw = W / 2 / cam.ppm, total = e.x1 - e.x0;
    const a = THREE.MathUtils.clamp((tx - hw - e.x0) / total, 0, 1), b = THREE.MathUtils.clamp((tx + hw - e.x0) / total, 0, 1);
    scrub.style.setProperty('--a', String(a));
    scrub.style.setProperty('--b', String(b));
    root.classList.toggle('can-pan', b - a < 0.999);
  };

  // ---------- render loop: on demand, and continuously while the live parts move (stage on screen, motion allowed)
  let raf = 0;
  let onScreen = true;
  const clock = new THREE.Clock();
  let animT = 0;
  const animOn = () => onScreen && !reduceMotion() && !document.hidden;
  const roombaVisible = () => (groups.find((g) => g.roomba)?.state.fade ?? 0) > 0.01;
  function requestRender() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame() {
    raf = 0;
    const dt = Math.min(clock.getDelta(), 0.1);
    if (animOn()) {
      animT += dt;
      anims.update(animT, dt, roombaVisible());
    }
    if (!cam.dir.equals(lastDir)) {
      updateSilhouettes(groups, cam.dir);
      lastDir = cam.dir.clone();
    }
    applyCam();
    applyColors();
    renderer.render(scene, camera);
    placeOverlays();
    scaleUpdate();
    scrubUpdate();
    if (animOn()) requestRender();
  }
  // a music player can drive the speakers: dispatch 'lab:beat' with { bpm, energy, playing, offset } where offset is
  // seconds since the last downbeat (see the music widget pre-project)
  const onBeat = (e: Event) => {
    const d = (e as CustomEvent<{ bpm?: number; energy?: number; playing?: boolean; offset?: number }>).detail ?? {};
    anims.setBeat({ bpm: d.bpm, energy: d.energy, playing: d.playing, ...(d.offset !== undefined ? { t0: animT - d.offset } : {}) }, animT);
    if (d.playing === false) anims.setBeat({ bpm: 72, energy: 0.55 }, animT);
    requestRender();
  };
  document.addEventListener('lab:beat', onBeat);

  // a still frame of every live part (and the state shown under reduced motion)
  anims.update(6.5, 0, false);

  // ---------- size and theme
  const resize = () => {
    const r = canvasWrap.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    renderer.domElement.style.width = `${W}px`;
    renderer.domElement.style.height = `${H}px`;
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    for (const m of lineMats) m.resolution.set(W, H);
    camTween?.kill();
    const c = selected ? stationCam(view, selected) : roomCam(view);
    Object.assign(cam, { dir: c.dir, target: c.target, ppm: c.ppm });
    fitPpm = roomCam(view).ppm;
    clampCam();
    requestRender();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvasWrap);
  const mo = new MutationObserver(() => { readColors(); requestRender(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; clock.getDelta(); requestRender(); });
  io.observe(root);
  const onVis = () => { clock.getDelta(); requestRender(); };
  document.addEventListener('visibilitychange', onVis);

  // ---------- view switch (front ⇄ iso); table, chairs, front strip and Roomba fade with it
  const setView = (v: View) => {
    if (v === view && !camTween) return;
    view = v;
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    root.dataset.view = v;
    scaleBar.classList.remove('is-drawing');
    void scaleBar.offsetWidth;
    scaleBar.classList.add('is-drawing');
    const fade = v === 'iso' ? 1 : 0;
    for (const g of groups) if (g.frontHide) gsap.to(g.state, { fade, duration: reduceMotion() ? 0 : 0.5, ease: 'productive', delay: v === 'iso' ? 0.2 : 0, onUpdate: requestRender });
    clock.getDelta();
    tweenTo(selected ? stationCam(v, selected) : roomCam(v), 0.7, () => { fitPpm = roomCam(view).ppm; requestRender(); });
  };
  viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view as View)));
  for (const g of groups) if (g.frontHide) g.state.fade = view === 'iso' ? 1 : 0;

  // ---------- hover, select, panel
  const announce = (t: string) => (live.textContent = t);
  const hover = (id: string | null) => {
    if (id === hovered) return;
    hovered = id;
    if (id && !selected) {
      const s = byId[id];
      tip.querySelector('[data-tip-title]')!.textContent = `${s.id} ${s.name}`;
      tip.querySelector('[data-tip-text]')!.textContent = `${s.objects} · click to open`;
      hint.textContent = `${s.id} ${s.name} · ${s.place.toLowerCase()} · click to open.`;
    } else if (!selected) hint.textContent = hintIdle;
    canvasWrap.style.cursor = id ? 'pointer' : '';
    magnet(id && !selected ? brackets : null);
    updateStates();
    document.dispatchEvent(new CustomEvent('lab:focus', { detail: { id: selected ?? id } }));
  };

  const magnet = (el: HTMLElement | null) => document.dispatchEvent(new CustomEvent('pointer:magnet', { detail: { el } }));

  const order = stations.map((s) => s.id);
  const fillPanel = (id: string) => {
    const s = byId[id];
    const i = order.indexOf(id);
    const prev = byId[order[(i - 1 + order.length) % order.length]], next = byId[order[(i + 1) % order.length]];
    panel.querySelector('[data-p-label]')!.textContent = `${s.id} · ${s.name.toUpperCase()}`;
    panel.querySelector('[data-p-title]')!.textContent = s.name;
    panel.querySelector('[data-p-text]')!.textContent = s.text ?? `${s.objects}.`;
    const list = panel.querySelector('[data-p-objects]')!;
    list.replaceChildren(
      ...s.objects.split(/[,;] /).map((o) => {
        const li = document.createElement('li');
        const a = document.createElement('span');
        a.textContent = o.charAt(0).toUpperCase() + o.slice(1);
        const b = document.createElement('span');
        b.className = 'mono t-label';
        b.textContent = s.place.toLowerCase();
        li.append(a, b);
        return li;
      }),
    );
    const pv = panel.querySelector<HTMLButtonElement>('[data-prev]')!, nx = panel.querySelector<HTMLButtonElement>('[data-next]')!;
    pv.textContent = `← ${prev.id} ${prev.name}`;
    nx.textContent = `${next.id} ${next.name} →`;
    pv.dataset.id = prev.id;
    nx.dataset.id = next.id;
  };

  const select = (id: string | null) => {
    selected = id;
    root.classList.toggle('is-selected', !!id);
    if (id) {
      fillPanel(id);
      panel.removeAttribute('inert');
      panel.setAttribute('aria-hidden', 'false');
      hint.textContent = 'Esc to close · ← → previous and next station · scroll to zoom';
      announce(`${byId[id].name} selected`);
      // mobile: the sheet covers the lower screen, so bring the stage to the top first
      if (mobile()) root.scrollIntoView({ block: 'start', behavior: 'instant' });
      tweenTo(stationCam(view, id));
    } else {
      panel.setAttribute('inert', '');
      panel.setAttribute('aria-hidden', 'true');
      hint.textContent = hintIdle;
      announce('Whole room');
      tweenTo(roomCam(view));
    }
    updateStates();
    magnet(null);
    document.dispatchEvent(new CustomEvent('lab:focus', { detail: { id: id ?? hovered } }));
  };
  panel.querySelector('[data-close]')!.addEventListener('click', () => select(null));
  panel.querySelectorAll<HTMLButtonElement>('[data-prev], [data-next]').forEach((b) => b.addEventListener('click', () => select(b.dataset.id ?? null)));

  // ---------- pointer: hover, click, drag to pan, wheel and pinch to zoom
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (cx: number, cy: number): string | null => {
    const r = canvasWrap.getBoundingClientRect();
    ndc.set(((cx - r.left) / W) * 2 - 1, -((cy - r.top) / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(pickables.filter((m) => (m.userData.group as LabGroup).root.visible), false);
    // architecture (roof, duct, mezzanine, floor) never blocks a station: the first station along the ray wins
    for (const h of hits) {
      const g = h.object.userData.group as LabGroup;
      if (g.stations.length) return g.stations[0];
    }
    // magnet: the closest station whose outline is within reach of the pointer
    const px = cx - r.left, py = cy - r.top;
    let best: string | null = null, bestD = MAGNET;
    for (const s of stations) {
      const q = screenRect(s.id);
      if (!q) continue;
      const dx = Math.max(q.x0 - px, 0, px - q.x1), dy = Math.max(q.y0 - py, 0, py - q.y1);
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = s.id; }
    }
    return best;
  };

  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = false, downX = 0, downY = 0, pinchD = 0;
  const panBy = (dx: number, dy: number) => {
    const { right, up } = basis(cam.dir);
    cam.target.addScaledVector(right, -dx / cam.ppm).addScaledVector(up, dy / cam.ppm);
    clampCam();
    requestRender();
  };
  const zoomAt = (k: number, cx: number, cy: number) => {
    const r = canvasWrap.getBoundingClientRect();
    const { right, up } = basis(cam.dir);
    const ox = cx - r.left - W / 2, oy = cy - r.top - H / 2;
    const ppm = THREE.MathUtils.clamp(cam.ppm * k, fitPpm * (mobile() && view === 'front' ? 1 : 0.999), fitPpm * 5);
    // keep the point under the pointer still
    cam.target.addScaledVector(right, ox / cam.ppm - ox / ppm).addScaledVector(up, -oy / cam.ppm + oy / ppm);
    cam.ppm = ppm;
    clampCam();
    requestRender();
  };

  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    camTween?.kill();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
    dragged = false;
    downX = e.clientX;
    downY = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchD = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') hover(pick(e.clientX, e.clientY));
      return;
    }
    if (pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD) zoomAt(d / pinchD, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinchD = d;
      dragged = true;
      return;
    }
    if (!dragged && Math.hypot(e.clientX - downX, e.clientY - downY) > 5) dragged = true;
    if (dragged && root.classList.contains('can-pan') || dragged && cam.ppm > fitPpm * 1.01) panBy(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX; p.y = e.clientY;
  });
  const up = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size) return;
    pinchD = 0;
    if (dragged) return;
    const id = pick(e.clientX, e.clientY);
    if (id) select(id);
    else if (selected) select(null);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover(null); });
  el.addEventListener('wheel', (e) => {
    if (!selected) return; // the page scrolls normally until a station is open
    e.preventDefault();
    camTween?.kill();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: false });

  // keyboard: Esc closes, arrows move between stations while one is open
  const onKey = (e: KeyboardEvent) => {
    if (!selected) return;
    if (e.key === 'Escape') select(null);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const i = order.indexOf(selected);
      select(order[(i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length]);
    } else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);

  // mobile sheet: drag down to dismiss
  const grab = panel.querySelector<HTMLElement>('[data-grab]');
  if (grab) {
    let y0 = 0, dy = 0;
    grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', (e) => { if (!grab.hasPointerCapture(e.pointerId)) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; });
    grab.addEventListener('pointerup', () => { panel.style.transform = ''; if (dy > 80) select(null); });
  }

  root.classList.add('is-ready');
  resize();
  // resize() already framed the front view; just draw the scale bar in, as a view switch would
  scaleBar.classList.add('is-drawing');

  return {
    hover,
    select,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      io.disconnect();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('lab:beat', onBeat);
      document.removeEventListener('visibilitychange', onVis);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
