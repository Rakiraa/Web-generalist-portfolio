// The case studies of the featured block, in reading order. A place is one part of the block: IBM has the left half, the
// others share the right half. The name is the one of the case page, and the list of all projects uses the same one.
export type Status = 'Meeting only' | 'Public';

export type FeaturedCase = {
  /** the page: /work/<slug>/ */
  slug: string;
  name: string;
  /** one line about it, for people who hear the page and for search */
  line: string;
  years: string;
  /** which line drawing shows what the work changed (src/scripts/work/drawings.js) */
  drawing: 'think' | 'mobile' | 'path' | 'twelve' | 'kitchen';
  /** column, row and width in the block, which has 4 columns and 2 rows. On a phone the right half stands under the left one */
  at: [number, number, number];
};

export type Place = {
  name: string;
  status: Status;
  cases: FeaturedCase[];
};

export const statusIcon: Record<Status, string> = { 'Meeting only': 'locked', Public: 'view' };

export const places: Place[] = [
  {
    name: 'IBM',
    status: 'Meeting only',
    cases: [
      { slug: 'ibm-creative-patterns', name: 'Think Leadership', line: 'How a C-suite hub grew into a design system', years: '2026', drawing: 'think', at: [0, 0, 2] },
      { slug: 'ibm-mobile-components', name: 'IBM.com on mobile', line: 'Fixing the system, not the page', years: '2024 to 2025', drawing: 'mobile', at: [0, 1, 1] },
      { slug: 'ibm-innovation-squad', name: 'A clear path to conversion', line: 'From the front door to the product page', years: '2024 to 2025', drawing: 'path', at: [1, 1, 1] },
    ],
  },
  {
    name: 'Accenture Song',
    status: 'Meeting only',
    cases: [{ slug: 'accenture-performance-design-system', name: 'One system, twelve brands', line: 'A Figma library for each brand, on one shared core', years: '2022 to 2023', drawing: 'twelve', at: [2, 0, 2] }],
  },
  {
    name: 'Walcraft',
    status: 'Public',
    cases: [{ slug: 'walcraft-kitchen-builder', name: 'A 3D kitchen builder in Unreal Engine 5', line: 'UX and UI to plan a kitchen in real-time 3D', years: '2022 to 2023', drawing: 'kitchen', at: [2, 1, 2] }],
  },
];
