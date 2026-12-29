# Rafael Akira — portfolio

Personal portfolio built from the Figma file *Portfolio 2026 – Initial Studio* (section “Ready to deploy V1 — Clean”).
Static site: **Astro** + **Carbon Design System tokens** + **IBM Plex**, hosted free on **Cloudflare Workers (static assets)**.

## What is in V1

- **Work** (`/`): intro, content switcher, and all the projects. In the intro, three words (**brand expression, craft, design
  systems**) open the five case studies in their own line; with less room the cases open under the word. **All work** is one
  line per project under a calendar of weeks, with six disciplines. Both fold into one line that stays on top. Every word and
  every week is a filter. Everything is plain links and text without JavaScript.
- **Case pages** (`/work/…`): each one opens with a blue head, the name of the case and its line drawing. From the Work page
  the blue area of the case grows until it is that head. The Back button and “← Work” close it into its place again.
  Three pages keep their addresses, but nothing on the site leads to them: `ibm-launch-visuals`, `accenture-cgi-pipeline` and
  `espm-brand-to-design-language`.
- **About** (`/about`): profile, experience, expertise, academics, recognitions, clients.
- **Hero widget**: the clock field. Every clock is drawn on a canvas and turns clockwise between scenes:
  idle (10:10) → current weather → wind → São Paulo time, then loops (3 s holds after 2.2 s sweeps).
  Hover leaves a Blue 60 trail, click or Enter/Space jumps to the next scene. Live data from
  [Open-Meteo](https://open-meteo.com) (no key) and `Intl` for the São Paulo time.
- **Memo** (`/memo`): the articles page. It has no articles yet, so it shows an empty state (copy in `src/data/memo.ts`).
- **Themes**: Gray 100 by default, White when the visitor’s system prefers light. Colors come only from Carbon tokens
  (`src/styles/carbon.scss`).

## Layout rules (from the Figma specs card)

| | Grid | Hero widget |
|---|---|---|
| ≥ 1056 px | 16 columns, 32 px gutter, 40 px margin (max 1584) | full field, 66 × 20 clocks, height = width × 482 / 1584 |
| < 1056 px | stacked rows and About sections | compact field, 33 × 11 clocks, clock pitch ≤ 24 px |
| < 672 px | 4 columns, 32 px gutter, 16 px margin | 402 × 137 on a 402 px phone |

## Develop

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs ./dist
npm run preview
```

## Deploy (Cloudflare, free)

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, pick this repo.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy` (uses `wrangler.jsonc`, which serves `./dist`)
2. **Custom domain**: Worker → Settings → Domains & Routes → Add → Custom domain. The root domain must use
   Cloudflare nameservers (add the domain to Cloudflare and change the nameservers at your registrar; the registration
   itself can stay where it is).
3. Set `site` in `astro.config.mjs` to the domain (used for canonical URLs).

Manual deploy from your machine: `npx wrangler login` once, then `npm run deploy`.

## Content still to confirm

- Footer availability line: “[confirm wording]”.
- Months of many projects in `src/data/projects.ts`: they come from the dates of each role.
- Recognitions: two years marked “[Year — to confirm]”.
- About → Clients repeats the Expertise lists (placeholder in the design).
- Portrait: placeholder box until a photo is added.
- Links without URLs render as plain text: Behance, Résumé (PDF), Bluesky, Threads, Mastodon, Cosmos, Instagram
  (`src/data/site.ts`).

## Roadmap

- Memo articles: the article template and one text file per article.
- One page per project (a row in `src/data/projects.ts` becomes a link when it has a `page`).
- Real `npx rafael-akira-md` package (published to npm; it can fetch a profile file from this site).
- AI-readable profile (`/llms.txt`, `/profile.md`, JSON-LD).
- Content, design and micro-interaction adjustments.

## Structure

```
src/
  components/        Header, Hero (clock field), Intro, ContentSwitcher, AllWork, Tag, PageHeader, Footer
  data/              site.ts, featured.ts, topics.ts, projects.ts, cases.ts, about.ts — all copy lives here
  scripts/clockfield field.js (scene generator, shared with the Figma storyboard), engine.js (canvas + motion)
  scripts/work       words.js (the words of the intro), all.js and weeks.js (All work), drawings.js (the five line drawings), head.js (the blue
                     head of a case page), kit.js (clock, easing, canvas, colors from the Carbon tokens)
                     The ways between the pages: door.js (a project grows into its page, and closes again on the way back),
                     turn.js (from one case to the next), case.js (the list at the end of a case, and which way it is),
                     layer.js (what they share)
  styles/            carbon.scss (Gray 100 / White tokens), global.scss
  pages/             index.astro (Work), about.astro, 404.astro
```
