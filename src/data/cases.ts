// Case studies behind the Work cards, grouped by company.
// Locked cases (IBM, Accenture) are NDA work: only the teaser below goes on the site. Every line in a locked case
// repeats what is already public on the About page; the rest of the case is never in the HTML (the blurred area is
// an empty skeleton), so it is shown in live interviews or, later, behind Cloudflare Access.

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
    title: 'IBM Creative: patterns and tools for enterprise CMS work',
    year: 'Current',
    type: 'Case Study',
    role: 'Senior Designer, IBM Creative',
    scope: ['Design systems', 'Layouts', 'Tooling', 'DesignOps'],
    lead: 'Enterprise content systems have hard limits. At IBM Creative I build reusable patterns, foundational layouts and tools that help teams work within those limits without losing design quality.',
    facts: [],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'Pages are assembled in a CMS from shared components. Designers need to know which pattern to use and how content fills a component without breaking it.',
        ],
      },
      {
        title: 'What I do',
        list: ['Design reusable patterns and foundational layouts.', 'Build small tools that take repetitive steps out of the process.', 'Write the guidance that helps other designers use them.'],
      },
    ],
    locked: true,
    lockedOutline: ['The libraries', 'Where a change belongs', 'Patterns and layouts', 'Tools', 'Teaching it'],
  },

  // ---------- Accenture (NDA)
  {
    slug: 'accenture-performance-design-system',
    company: 'accenture',
    title: 'Performance Design System for 14+ P&G brands',
    year: '2022 – 2024',
    type: 'Case Study',
    role: 'Visual Design Specialist, Accenture Song',
    scope: ['Design system', 'Accessibility', 'Email and banners', 'Figma plugins', 'WebGL'],
    lead: 'Performance marketing produces thousands of emails and banners. I helped build and scale an atomic, accessible design system so more than 14 Procter & Gamble brands could produce them faster and more consistently.',
    facts: [
      { figure: '14+', text: 'P&G brands on one system.' },
      { figure: '50%+', text: 'Email open rate.' },
      { figure: '13%', text: 'Click-to-open rate.' },
      { figure: '57 → 28%', text: 'Unsubscribe rate.' },
    ],
    sections: [
      {
        title: 'Context',
        paragraphs: [
          'Without a shared system, every campaign starts close to scratch and quality varies from brand to brand and market to market.',
        ],
      },
      {
        title: 'What I did',
        list: [
          'Designed atomic email and banner components to WCAG 2.2.',
          'Built WebGL and 3D banner formats.',
          'Prototyped Figma plugins to speed up production.',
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

export const casesFor = (company: CompanyId) => cases.filter((c) => c.company === company);
export const companyOf = (id: CompanyId) => companies.find((c) => c.id === id)!;
