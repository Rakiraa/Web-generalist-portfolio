// The three words of the header that open the case studies. Each case study stands under one word only.
import { places } from './featured';

const cases = Object.fromEntries(places.flatMap((p) => p.cases.map((c) => [c.slug, { ...c, place: p }])));
export const topics = [
  { id: 'brand', word: 'brand expression', after: ',', cases: ['accenture-performance-design-system'] },
  { id: 'craft', word: 'craft', after: ' &', cases: ['walcraft-kitchen-builder', 'ibm-innovation-squad'] },
  { id: 'systems', word: 'design systems', after: '.', cases: ['ibm-creative-patterns', 'ibm-mobile-components'] },
].map((t) => ({ ...t, cases: t.cases.map((s) => cases[s]) }));
