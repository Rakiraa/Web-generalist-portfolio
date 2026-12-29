// Case studies behind the Work cards, grouped by company.
// Locked cases (IBM, Accenture) are NDA work: only the teaser below goes on the site. Every line in a locked case
// repeats what is already public on the About page; the rest of the case is never in the HTML (the blurred area is
// an empty skeleton), so it is shown in live interviews or, later, behind Cloudflare Access.

import { places } from './featured';

export type Fact = { figure: string; text: string };
export type Section = { title: string; paragraphs?: string[]; list?: string[] };

export type CaseStudy = {
  slug: string;
  company: CompanyId;
  title: string;
  year: string;
  type: 'Case Study' | 'Showcase' | 'Proof of concept' | 'In progress';
  role: string;
  scope: string[];
  lead: string;
  facts: Fact[];
  /** public sections (teaser for locked cases, the whole story for open ones) */
  sections: Section[];
  locked: boolean;
  /** section names shown, blurred, under the lock: structure only, never content */
  lockedOutline?: string[];
  /** cover image or poster for the modal and case page; falls back to the shared Work image */
  cover?: ImageMetadata;
  /** index of the fact shown large in the company modal (default 0) */
  keyFact?: number;
};

export type CompanyId = 'ibm' | 'accenture' | 'walcraft' | 'espm';
export type Company = { id: CompanyId; name: string; card: string; blurb: string };

export const companies: Company[] = [
  { id: 'ibm', name: 'IBM', card: 'IBM - International Business Machines', blurb: 'IBM.com and IBM Creative, 2024 to today.' },
  { id: 'accenture', name: 'Accenture', card: 'Accenture Interactive', blurb: 'Accenture Song, 2019 to 2024.' },
  { id: 'walcraft', name: 'Walcraft', card: 'Walcraft', blurb: 'Walcraft Cabinetry, 2022 to 2023.' },
  { id: 'espm', name: 'ESPM', card: 'ESPM', blurb: 'Master in Branding, in progress.' },
];

export const cases: CaseStudy[] = [
  // ---------- IBM (NDA)
  {
    slug: 'ibm-mobile-components',
    company: 'ibm',
    title: 'IBM.com on mobile: components that hold up on a small screen',
    year: '2024 – 2025',
    type: 'Case Study',
    role: 'Visual design and interaction lead, IBM.com Design-Led Innovation squad',
    scope: ['Audit', 'Prototyping', 'Component design', 'Usability testing', 'Handoff'],
    lead: 'IBM.com is built on Carbon components that were designed desktop first. Our squad audited the live site on mobile, fixed what was quick to fix, then rebuilt the components that mattered most and tested them with users.',
    keyFact: 2,
    facts: [
      { figure: '27', text: 'Mobile prototypes.' },
      { figure: '90+', text: 'Carbon component variations.' },
      { figure: '+14%', text: 'Mobile visits, squad result.' },
      { figure: '−3.5 pt', text: 'Bounce rate, squad result.' },
    ],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'The page components were drawn for a wide screen first and adapted to phones later. On a small screen that meant tap targets that were too small and key messages that were not front and center.',
          'I was the only visual design lead in a squad of UX designers, a researcher, a creative technologist, a creative director and a UX manager.',
        ],
      },
      {
        title: 'What I did',
        list: [
          'Analyzed mobile breakpoint problems tied to Carbon tokens and components.',
          'Designed new layouts and 20 new micro-interaction components.',
          'Built the prototypes used in user tests and took notes in the sessions.',
          'Handed the designs off to the AEM development team.',
        ],
      },
    ],
    locked: true,
    lockedOutline: ['The audit', 'Quick wins', 'Rebuilding the components', 'What users told us', 'Handoff and results'],
  },
  {
    slug: 'ibm-innovation-squad',
    company: 'ibm',
    title: 'A clear path to conversion: from\u00a0the front door to the product page',
    year: '2024 – 2025',
    type: 'Case Study',
    role: 'Visual design and interaction lead, IBM.com Design-Led Innovation squad',
    scope: ['Home page concepts', 'Editorial visual system', 'AEM components', 'User testing'],
    lead: 'Our squad followed the path through IBM.com, from the home page to the product page, and turned what we learned into design principles and a set of reusable components.',
    facts: [],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'IBM.com is a page system built by many teams in AEM on Carbon for IBM.com. One change in a component reaches every page that uses it, but most fixes happened one page at a time.',
          'The home page showed only news, product pages gave every choice equal weight, and buying meant leaving the page.',
        ],
      },
      {
        title: 'What I did',
        list: [
          'Co-led the home page discovery.',
          'Set the visual guidelines for Think articles.',
          'Designed shared components: accordions, logo tabs, a tab container and a hotspot viewer.',
        ],
      },
      {
        title: 'Who did what',
        paragraphs: ['I led the visual design and co-led the home page discovery. The squad’s researcher ran the studies, and its creative technologist wrote the code.'],
      },
    ],
    locked: true,
    lockedOutline: ['The front door', 'The product page', 'Shared components', 'What users told us', 'Design principles'],
  },
  {
    slug: 'ibm-launch-visuals',
    company: 'ibm',
    title: 'Launch visuals for Granite 3.0 and an AI campaign',
    year: '2024 – 2025',
    type: 'Showcase',
    role: 'Visual designer, IBM.com',
    scope: ['Key visuals', 'Illustration', 'Leadspaces', 'Motion'],
    lead: 'Launch moments for IBM’s AI products need visuals that read as IBM and still feel new. I designed the launch visuals for Granite 3.0 and for a Tier 1 AI campaign.',
    facts: [
      { figure: '10,000', text: 'Granite 3.0 downloads in the first 24 hours.' },
      { figure: '96%', text: 'Engagement on the Tier 1 AI campaign.' },
    ],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'A model release or a campaign lives on many surfaces at once: leadspaces, social cards, charts and product pages. Each one is made by a different team, on a different ticket, so the visual language has to be clear enough to survive that.',
        ],
      },
      {
        title: 'What I did',
        list: ['Designed the launch visuals.', 'Kept the work inside the IBM Design Language and Carbon.'],
      },
    ],
    locked: true,
    lockedOutline: ['The brief', 'Visual direction', 'Across surfaces', 'Results'],
  },
  {
    slug: 'ibm-creative-patterns',
    company: 'ibm',
    title: 'Think Leadership: how a C-suite hub grew into a design system',
    year: '2026',
    type: 'Case Study',
    role: 'Senior Designer, IBM Creative',
    scope: ['UX design', 'Information architecture', 'Page templates', 'DesignOps'],
    lead: 'IBM needed one destination for C-suite thought leadership. The hub launched in May 2026 and kept growing. Each time it outgrew our process, I turned the problem into a reusable part: a template, a spec, a pattern, and finally a library other designers can pick up.',
    facts: [],
    sections: [
      { title: 'The problem', paragraphs: ['Executive content had no single home, and pages were hard to build in AEM, IBM’s web platform, the way they were drawn.'] },
      { title: 'What I did', paragraphs: ['Built two page shells, the blocks that fit them, the specs inside each block and the guidance to use them.'] },
      { title: 'My role', paragraphs: ['I led UX across every touchpoint and the project’s DesignOps. I helped on creative, which others led.'] },
      {
        title: 'A year in seven problems',
        paragraphs: [
          'The hub was never one launch. Each stage solved a problem and exposed the next one, so the system grew in the order the work needed it.',
          'Two rules shaped every template that followed. Forms can only live on full-width pages, and the solution needs its own page after the form.',
        ],
      },
    ],
    locked: true,
    lockedOutline: ['The libraries', 'Where a change belongs', 'Patterns and layouts', 'Tools', 'Teaching it'],
  },

  // ---------- Accenture (NDA)
  {
    slug: 'accenture-performance-design-system',
    company: 'accenture',
    title: 'One system, twelve brands: performance marketing for a global CPG client',
    year: '2022 – 2023',
    type: 'Case Study',
    role: 'Visual Design Specialist, Accenture Song',
    scope: ['Design system', 'Accessibility', 'Email and banners', 'Figma plugins', 'WebGL'],
    lead: 'The client’s brands were made by separate studios, channel by channel. I built a Figma library for each brand on one shared core, so one team could ship CRM emails, ads and hotsites faster. Then I prototyped a Figma plugin for the repetitive parts.',
    facts: [
      { figure: '12', text: 'Brand libraries on one shared core.' },
      { figure: '50%+', text: 'Email open rate.' },
      { figure: '57 → 28%', text: 'Unsubscribe rate.' },
    ],
    sections: [
      { title: 'The problem', paragraphs: ['The client worked with separate studios for each channel and brand. Every email started from zero, production was slow, and the emails read as heavy blocks.'] },
      { title: 'What I did', paragraphs: ['Audited each brand, built a Figma library per brand on one shared core, designed mobile-first CRM and ad modules, and prototyped a plugin that resizes ads.'] },
      { title: 'My role', paragraphs: ['I built all 12 brand libraries, designed the email and ad modules, and prototyped the plugin. CRM strategy, copy and account management were the team’s work.'] },
      {
        title: 'Crowded media, little attention',
        paragraphs: [
          'Performance marketing lives in a crowded feed. Brands have to be more relevant, faster and more efficient to stay in touch with their customers, and every email or ad competes with thousands of others.',
          'At Accenture Song we answered with a performance design system: a method that keeps production effort flat as the number of digital experiences grows, instead of the usual curve where each new piece costs as much as the first.',
        ],
      },
    ],
    locked: true,
    lockedOutline: ['One system, many brands', 'Atoms to templates', 'Accessibility', 'Production tooling', 'Results'],
  },
  {
    slug: 'accenture-cgi-pipeline',
    company: 'accenture',
    title: 'UX for a CGI production pipeline',
    year: '2019 – 2020',
    type: 'Case Study',
    role: 'Design Intern, Accenture Song',
    scope: ['Service design', 'Workflow mapping', 'Platform UX'],
    lead: 'A CGI studio renders product images for retail at scale. I mapped how the work moved through the team and proposed a shared material library and a faster retouch request flow.',
    facts: [{ figure: '2', text: 'Process changes proposed: a material library and a retouch flow.' }],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'Product rendering at scale repeats the same steps many times a day. Small delays, such as searching for a texture or waiting for a retouch, add up across a whole catalog.',
        ],
      },
      {
        title: 'What I did',
        list: ['Mapped the production journey step by step.', 'Designed a shared material library inside the team’s platform.', 'Redesigned the retouch request flow.'],
      },
    ],
    locked: true,
    lockedOutline: ['The pipeline', 'Where time was lost', 'Material library', 'Retouch flow', 'Next steps'],
  },

  // ---------- Walcraft (public)
  {
    slug: 'walcraft-kitchen-builder',
    company: 'walcraft',
    title: 'A 3D kitchen builder in Unreal Engine 5',
    year: '2022 – 2023',
    type: 'Case Study',
    role: 'Product Designer, Walcraft Cabinetry',
    scope: ['UX', 'UI', 'Prototyping', 'Handoff to a game engine'],
    lead: 'Walcraft wanted desktop software where users design a kitchen in real-time 3D. I designed the UX and UI, from journey maps to Figma prototypes, and a handover shaped by what the engine can and cannot do.',
    facts: [
      { figure: '2', text: 'Areas: Access (login, home) and the Working Area.' },
      { figure: '8 px', text: 'Grid, kept even where the engine does not use pixels.' },
    ],
    sections: [
      {
        title: 'The product',
        paragraphs: [
          'A desktop kitchen builder built in Unreal Engine 5. It replicates and improves the tasks users already do in an established competitor, mapped first in a journey map and a user-story map.',
          'The product has two areas: Access, for login and the home screen, and the Working Area, where the kitchen is built.',
        ],
      },
      {
        title: 'Designing for a game engine',
        paragraphs: [
          'Unreal takes only JPG and PNG images, with no SVG or vectors, and it does not lay out in pixels. So assets were exported from Figma and the layouts were adapted directly in the engine. I kept an 8 px grid anyway, so the files stayed consistent and easy to hand over.',
        ],
      },
      {
        title: 'Testing in two places',
        paragraphs: [
          'Complex interactions, such as placing and editing cabinets in 3D, were tested in the Unreal prototype. Figma prototypes covered the final visual design, the layout and small interactions focused on accessibility.',
        ],
      },
      {
        title: 'What the handover left open',
        list: [
          'The item catalog menu was called “visually polluted” in a test, but that test ran on an Unreal build without the final design, so it needed a re-test.',
          'Menus still to finish: moodboard, handles, moldings, countertops, faucets and backsplashes.',
          'The project menu needed a full redesign, with folders to group projects.',
          'The properties panel, with 3D actions like opening cabinet doors, needed remapping and tests.',
        ],
      },
      {
        title: 'What I would do next',
        paragraphs: ['Re-test the catalog with the final design, validate the new home screen and study the moldings flow before building it.'],
      },
    ],
    locked: false,
  },

  // ---------- ESPM (public, in progress)
  {
    slug: 'espm-brand-to-design-language',
    company: 'espm',
    title: 'From brand experience to a design language',
    year: 'In progress',
    type: 'In progress',
    role: 'Master in Branding, ESPM',
    scope: ['Brand strategy', 'Brand experience', 'Design language', 'Design system'],
    lead: 'My master’s work at ESPM, used on myself: a brand experience study that becomes a design language and then a design system. This site will be its first application.',
    facts: [{ figure: '1', text: 'Brand, from strategy to tokens.' }],
    sections: [
      {
        title: 'The idea',
        paragraphs: [
          'Brand strategy decides what a system should express; a design system decides how it is built. This project connects the two in one line of work: brand experience research, a design language with its own principles, and tokens and components that carry it.',
          'The working title is Quiet Brutalism. The full case is being written and will be published here.',
        ],
      },
    ],
    locked: false,
  },
];

// Only the cases of the Work page, in its order. The other pages keep their addresses, but nothing leads to them.
const shown = places.flatMap((p) => p.cases.map((f) => cases.find((c) => c.slug === f.slug)!));
export const casesFor = (company: CompanyId) => shown.filter((c) => c.company === company);
export const companyOf = (id: CompanyId) => companies.find((c) => c.id === id)!;
