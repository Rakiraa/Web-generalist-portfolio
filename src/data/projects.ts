// All work: one line per project. Every word of a line is a filter, and its months draw it on the calendar of weeks.
// A project that is also a case study has the same name here and in src/data/featured.ts.
import type { Status } from './featured';

export type DisciplineId = 'ux' | 'ds' | 'cd' | 'vd' | 'tools' | 'ops';
export const disciplines: Record<DisciplineId, string> = {
  ux: 'User Experience',
  ds: 'Design Systems',
  cd: 'Creative Direction',
  vd: 'Visual Design',
  tools: 'Tools',
  ops: 'DesignOps',
};

export type WorkType = 'Case study' | 'Showcase' | 'Proof of concept' | 'Documentation';
/** year and month */
export type Month = [number, number];

export type Project = {
  title: string;
  /** who it was made for */
  who: string;
  type: WorkType;
  status: Status;
  d: DisciplineId[];
  from: Month;
  /** the last month. Without it, the project goes on today */
  to?: Month;
  /** the case page, when there is one: /work/<page>/ */
  page?: string;
};

const M: Status = 'Meeting only';
const P: Status = 'Public';

// The months come from the role each project belongs to (About page), so many of them are approximate.
export const projects: Project[] = [
  { title: 'Think Leadership', who: 'IBM', type: 'Case study', status: M, d: ['ux', 'ds', 'vd', 'ops'], from: [2026, 1], page: 'ibm-creative-patterns' },
  { title: 'Apostrophe Tool', who: 'IBM', type: 'Showcase', status: M, d: ['ux', 'tools'], from: [2026, 1] },
  { title: '3D Animated Leadspaces Toolkit', who: 'IBM', type: 'Showcase', status: M, d: ['ux', 'tools'], from: [2026, 1] },
  { title: 'Cost of a Data Breach', who: 'IBM', type: 'Showcase', status: M, d: ['ux', 'cd', 'vd'], from: [2026, 1] },
  { title: 'A clear path to conversion', who: 'IBM', type: 'Case study', status: M, d: ['ux', 'ds', 'vd'], from: [2024, 10], to: [2026, 1], page: 'ibm-innovation-squad' },
  { title: 'Layout Modernization Carbon for AEM', who: 'IBM', type: 'Proof of concept', status: M, d: ['ux', 'ds', 'vd'], from: [2024, 10], to: [2026, 1] },
  { title: 'Future Home Page', who: 'IBM', type: 'Proof of concept', status: M, d: ['ux', 'vd'], from: [2024, 10], to: [2026, 1] },
  { title: 'Illustrations & Visuals 01', who: 'IBM', type: 'Showcase', status: P, d: ['vd'], from: [2024, 4], to: [2026, 1] },
  { title: 'IBM.com on mobile', who: 'IBM', type: 'Case study', status: M, d: ['ux', 'ds', 'vd'], from: [2024, 10], to: [2026, 1], page: 'ibm-mobile-components' },
  { title: 'Product Finder', who: 'IBM', type: 'Showcase', status: M, d: ['ux', 'vd'], from: [2024, 4], to: [2024, 11] },
  { title: 'New comers onboarding', who: 'IBM', type: 'Documentation', status: M, d: ['vd', 'ops'], from: [2024, 4], to: [2024, 11] },
  { title: 'One system, twelve brands', who: 'Accenture', type: 'Case study', status: M, d: ['ds', 'vd', 'tools'], from: [2022, 5], to: [2024, 1], page: 'accenture-performance-design-system' },
  { title: 'A 3D kitchen builder in Unreal Engine 5', who: 'Walcraft Cabinetry', type: 'Case study', status: P, d: ['ux', 'vd'], from: [2022, 12], to: [2023, 8], page: 'walcraft-kitchen-builder' },
  { title: '3D Landing Page', who: 'Roche Viewicz', type: 'Proof of concept', status: P, d: ['ux', 'vd'], from: [2022, 5], to: [2024, 1] },
  { title: 'Ad Banners', who: 'Save the Children', type: 'Showcase', status: P, d: ['vd'], from: [2022, 5], to: [2024, 1] },
  { title: 'Subscription Manager App', who: 'Accenture', type: 'Case study', status: P, d: ['ux'], from: [2022, 1], to: [2022, 12] },
  { title: '3D Art', who: 'Mobile Game', type: 'Showcase', status: P, d: ['vd'], from: [2021, 1], to: [2021, 5] },
  { title: 'Batch Industrial CGI Rendering', who: 'UNICOBA', type: 'Showcase', status: P, d: ['vd'], from: [2018, 12], to: [2019, 12] },
  { title: 'CGI & AR/VR for Furniture E-comm', who: 'Accenture', type: 'Showcase', status: P, d: ['vd'], from: [2020, 8], to: [2022, 5] },
];

// Roles, with the months of the About page. The calendar marks their weeks a little stronger than the empty ones.
export const roles: { from: Month; to?: Month }[] = [
  { from: [2016, 8], to: [2017, 10] },
  { from: [2018, 4], to: [2018, 12] },
  { from: [2018, 12], to: [2019, 12] },
  { from: [2019, 12], to: [2024, 1] },
  { from: [2022, 12], to: [2023, 8] },
  { from: [2024, 4] },
];
