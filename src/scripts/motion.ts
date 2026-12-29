// Shared motion: GSAP setup, progressive reveal, content-only page swaps, and the custom pointer.
// Everything respects prefers-reduced-motion.
import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { Flip } from 'gsap/Flip';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mountCursor } from './cursor';

gsap.registerPlugin(CustomEase, Flip, ScrollTrigger);
// Carbon motion curves
CustomEase.create('expressive', '0.4, 0.14, 0.3, 1');
CustomEase.create('productive', '0.2, 0, 0.38, 0.9');
CustomEase.create('exit', '0.2, 0, 1, 0.9');

export { gsap, Flip, ScrollTrigger };
export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- progressive reveal: elements marked [data-reveal] rise in as they enter the viewport
const watched = new WeakSet<HTMLElement>(); // each element gets one trigger only
let mainTriggers: ScrollTrigger[] = []; // the ones inside <main> end with their page

export function reveal(scope: ParentNode) {
  const els = [...scope.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])')].filter((el) => !watched.has(el));
  if (!els.length) return;
  if (reduceMotion()) {
    els.forEach((el) => (el.dataset.revealed = ''));
    return;
  }
  els.forEach((el) => watched.add(el));
  const triggers = ScrollTrigger.batch(els, {
    start: 'top 96%',
    once: true,
    onEnter: (batch) => {
      batch.forEach((el) => ((el as HTMLElement).dataset.revealed = ''));
      gsap.fromTo(batch, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expressive', stagger: 0.06, overwrite: true, clearProps: 'transform' });
    },
  });
  mainTriggers.push(...triggers.filter((t) => t.trigger?.closest('main')));
}

// ---------- content-only navigation: the top (header, hero, intro, switcher) stays; only <main> changes
let barGap = 0; // distance from the viewport top down to the switcher before the swap (0 once scrolled past it)
let barAway = false; // the switcher was above the window before the swap
let taken = false; // the blue area of a case takes care of both pages (work/door.js, work/turn.js), and nothing here moves
const isTaken = () => !!document.querySelector('.door, .is-asked');
let traveling = false; // the browser's back and forward buttons return to the place the visitor left
export const isTraveling = () => traveling;
// the head of a case closes into its place in Work, also after a plain link. So that page is there at once
export const isReturning = () => traveling || (taken && location.pathname === '/');

function leaveMain(alsoFades: (Element | null)[]): Promise<void> {
  const els = document.querySelectorAll('main [data-reveal]');
  if (reduceMotion() || !els.length || isTaken()) return Promise.resolve();
  const others = alsoFades.filter(Boolean);
  return new Promise((resolve) => {
    gsap.to(others, { opacity: 0, duration: 0.24, ease: 'exit' });
    gsap.to(els, { autoAlpha: 0, y: -12, duration: 0.24, ease: 'exit', stagger: 0.015, overwrite: true, onComplete: () => resolve() });
  });
}

document.addEventListener('astro:before-preparation', (event) => {
  const e = event as Event & { loader: () => Promise<void>; navigationType: string; to: URL };
  traveling = e.navigationType === 'traverse';
  const bar = document.querySelector<HTMLElement>('.cs-bar');
  // keep the switcher where it is on screen (or at the top once scrolled past it), so the new content starts
  // right under it.
  barGap = bar ? bar.offsetTop - Math.min(window.scrollY, bar.offsetTop) : 0;
  barAway = !!bar && bar.getBoundingClientRect().bottom <= 0;
  // the switcher goes too, when the visitor returns to a place further down than it
  const head = document.querySelector('[data-head]');
  const past = traveling && !!bar && (history.state?.scrollY ?? 0) >= bar.offsetTop + bar.offsetHeight;
  const load = e.loader;
  e.loader = async () => {
    await Promise.all([load(), leaveMain([head, past ? bar : null])]);
  };
});

document.addEventListener('astro:before-swap', (event) => {
  // the swap replaces the <html> attributes, so the new page needs the class that gates the reveal styles from the start
  const { newDocument, to } = event as Event & { newDocument: Document; to: URL };
  newDocument.documentElement.classList.add('js');
  taken = isTaken();
  // a page the visitor comes back to is as they left it: nothing rises in again
  if (traveling || (taken && to.pathname === '/')) newDocument.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => (el.dataset.revealed = ''));
  mainTriggers.forEach((t) => t.kill());
  mainTriggers = [];
});

const comeIn = (el: Element | null) => {
  if (el && !reduceMotion()) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'productive', overwrite: true, clearProps: 'opacity' });
};
document.addEventListener('astro:after-swap', () => {
  if (taken) return;
  const bar = document.querySelector<HTMLElement>('.cs-bar');
  if (barAway) comeIn(bar);
  else gsap.set(bar, { clearProps: 'opacity' });
  if (traveling) {
    comeIn(document.querySelector('main'));
    return;
  }
  window.scrollTo({ top: bar ? Math.max(0, bar.offsetTop - barGap) : 0, left: 0, behavior: 'instant' });
  comeIn(document.querySelector('[data-head]'));
});

document.addEventListener('astro:page-load', () => {
  // the first page, and after a swap whatever the new one brought. The last page may still stand beside the body
  reveal(document.body);
  ScrollTrigger.refresh();
});

// "← Work" on a case page returns to the place in Work the visitor left, like the browser's back button.
// Somebody who came straight to the case page follows the plain link.
let workAt: number | null = null; // where Work stands in the history of this visit
document.addEventListener('astro:page-load', () => {
  if (location.pathname === '/') workAt = history.state?.index ?? null;
});
document.addEventListener(
  'click',
  (e) => {
    if (!(e.target as Element | null)?.closest('.case__back') || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const steps = workAt === null ? 0 : (history.state?.index ?? 0) - workAt;
    if (steps < 1) return;
    e.preventDefault();
    history.go(-steps);
  },
  { capture: true }, // before the router reads the link
);

// ---------- pointer (mouse and trackpad only), see cursor.ts
mountCursor();
