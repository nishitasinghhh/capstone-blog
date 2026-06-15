# Capstone Session Report

**Date:** 2026-06-15  
**Repository:** `/Users/apple/capstone-blog` (Tailwind Nextjs Starter Blog v2)  
**Engineer:** Nishita

---

## 1. Architecture Mapping

### Approach

Explored the entire repository using `ls`, `find`, and `grep` to trace every layer of the stack before writing a single line of documentation.

### Output: `ARCHITECTURE.md`

A structured document covering five areas:

| Section          | What it captures                                                                   |
| ---------------- | ---------------------------------------------------------------------------------- |
| Folder Structure | Purpose of every top-level directory                                               |
| Content Pipeline | Three-phase flow: Contentlayer transform → Next.js routing → MDX render            |
| Layout System    | How `PostLayout`, `PostSimple`, `PostBanner` are selected via frontmatter          |
| Styling System   | Tailwind v4 CSS-first config, `@theme {}` blocks, class-based dark mode            |
| Key Config Files | `siteMetadata.js`, `contentlayer.config.ts`, `next.config.js`, `headerNavLinks.ts` |

A **Complexity Hotspots** section was appended after a second analysis pass, naming the 5 most complex files by import depth, LOC, and export count:

1. `contentlayer.config.ts` — hub of the entire content pipeline
2. `layouts/PostLayout.tsx` — most intricate layout, multi-column grid
3. `app/blog/[...slug]/page.tsx` — RSC orchestrator for post rendering
4. `components/ScrollTopAndComment.tsx` — multi-provider comment wiring + scroll logic
5. `layouts/ListLayoutWithTags.tsx` — tag sidebar + paginated listing in one component

### Output: `docs/data-flow.mmd`

A Mermaid `flowchart TD` diagram with 6 labeled subgraphs showing the path from `.mdx` file on disk to pixels in the browser:

```
Contentlayer Transform → Index Generation → Next.js App Router
  → Layout Selection → MDX Rendering → Root Shell → Browser
```

---

## 2. CLAUDE.md Updates

### Initial creation (`/init` skill)

The `/init` skill triggered a full codebase analysis and produced a `CLAUDE.md` covering:

- Dev commands (`yarn dev`, `yarn build`, `yarn serve`, `yarn lint`, `yarn analyze`, static export variant)
- Architecture overview: Next.js 15 App Router + Contentlayer2
- Content pipeline explanation
- Routing table (6 routes)
- Post layouts and how they're selected
- Key config files and what each controls
- MDX feature list
- Environment variable setup
- Post frontmatter schema

### 2026 Coding Standards update

A second pass added a full **Code Standards** section:

**TypeScript**

- Strict mode intent (`strict: true` target even while `tsconfig.json` currently has `false`)
- `satisfies` over `as` for type assertions — narrows without widening
- JSDoc header with `@param` + `@returns` on every exported component

**Component Rules**

- RSC-first: `'use client'` only when browser APIs, events, or state are genuinely needed
- No barrel exports — direct import paths everywhere
- PascalCase filenames in `components/`

**Styling**

- Tailwind utility classes only
- Every visual change verified in both light and dark mode

**Accessibility**

- All interactive elements need `aria-label`
- Keyboard navigation must work; focus state uses `--color-primary-500`

**Performance**

- Explicit `width` and `height` on all images via `components/Image.tsx` wrapper
- Scroll-based features must be profiled for jank

**Content & Config**

- MDX files are the single source of truth — never duplicate post data
- User-facing strings come from `siteMetadata.js`, never hardcoded
- New features must not break RSS or sitemap generation

**Resolution Protocol** (three-step checklist before any fix)

1. `grep` for similar patterns before adding new ones
2. Verify MDX pipeline with `yarn dev` + spot-check after any `contentlayer.config.ts` change
3. Test in both light and dark mode before marking complete

---

## 3. Reading Experience Enhancement

### Plan phase (`/plan` skill)

Before writing code, `/plan` was used to produce a full implementation plan saved to `.claude/plans/`. The plan:

- Catalogued everything that already existed (computed fields, z-index hierarchy, existing scroll patterns)
- Identified exactly 2 files to create and 7 files to modify
- Flagged three potential conflicts (TOCInline duplication, grid column-span math, `Json` type cast)
- Specified implementation order with rationale
- Listed 10 verification steps

### Files Created

#### `components/ReadingProgressBar.tsx`

- `'use client'` — passive scroll listener, direct `ref.current.style.width` mutation (zero React re-renders on scroll)
- Fixed `top-0 left-0`, 3px tall, `z-[55]` (above sticky header at z-50, below MobileNav backdrop at z-60)
- `bg-primary-500` fill color; cleans up listener on unmount

#### `components/TableOfContents.tsx`

- `'use client'` — `IntersectionObserver` with `rootMargin: '-80px 0px -66% 0px'` tracks topmost visible heading
- Maintains a `Set<string>` of currently-visible heading IDs; picks the first in document order
- **Mobile:** HeadlessUI `<Disclosure>` collapsible panel, `xl:hidden`
- **Desktop:** `<aside>` with `xl:sticky xl:top-24 xl:block xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto`
- Active link: `text-primary-500 dark:text-primary-400 font-medium`; h3 items indented with `pl-3`
- Returns `null` when no qualifying headings — short posts are unaffected
- Smooth-scroll handled by existing `scroll-smooth` on `<html>` — no JS needed for anchor navigation

### Files Modified

| File                                                         | Change                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/blog/[...slug]/page.tsx`                                | Added `<ReadingProgressBar />` — post pages only, never listing pages                                                                                                                                         |
| `layouts/PostLayout.tsx`                                     | Grid restructured from `xl:grid-cols-4` → `xl:grid-cols-[180px_1fr_220px]`; desktop TOC as 3rd column (`hidden xl:row-span-2 xl:block`); mobile TOC before grid (`xl:hidden` wrapper); reading time in header |
| `layouts/PostSimple.tsx`                                     | Reading time in header; mobile-only TOC before prose                                                                                                                                                          |
| `layouts/PostBanner.tsx`                                     | Reading time below `<PageTitle>`; mobile-only TOC before prose                                                                                                                                                |
| `layouts/ListLayoutWithTags.tsx`                             | `· X min read` after date on every listing card                                                                                                                                                               |
| `layouts/ListLayout.tsx`                                     | Same                                                                                                                                                                                                          |
| `app/Main.tsx`                                               | Same on homepage cards                                                                                                                                                                                        |
| `data/blog/release-of-tailwind-nextjs-starter-blog-v2.0.mdx` | Removed inline `<TOCInline>` to prevent sidebar duplication                                                                                                                                                   |
| `data/blog/new-features-in-v1.mdx`                           | Same                                                                                                                                                                                                          |

### Key Implementation Decisions

**No `useState` in progress bar** — direct DOM mutation via `useRef` keeps the scroll handler off React's render cycle entirely. On a long post this fires hundreds of times; a `useState` approach would cause hundreds of re-renders.

**`readingTime` type cast** — Contentlayer types `readingTime` as `Json`. The shape `{ text, minutes, words, time }` is guaranteed at build time by the `reading-time` plugin. Used `as { text: string } | undefined` with optional chaining at every use site. Documented with a comment; this is the one legitimate exception to the `satisfies`-over-`as` rule.

**`toc` type cast** — Same situation: `toc` is `Json` in Contentlayer's type system, cast to `{ value: string; url: string; depth: number }[]` with a nullish coalesce to `[]` to handle posts with no headings.

**z-[55] for progress bar** — Sits between the sticky header (z-50) and MobileNav backdrop (z-60) so the navigation overlay correctly covers the bar when the mobile menu opens.

**PostLayout grid restructure** — Changed from a 4-column equal grid to a named-width grid `[180px_1fr_220px]`. The left column (author/tags) and footer (`xl:col-start-1 xl:row-start-2`) were unchanged. The content div changed from `xl:col-span-3` to `xl:col-span-1`. The new TOC column uses `xl:row-span-2` to span both content and footer rows.

**Double-render bug fix** — An early draft placed `<TableOfContents>` inside the content div AND in the grid column, producing 4 instances in the HTML (2 per component × 2 components). Fixed by placing the mobile `<TableOfContents>` in an `xl:hidden` wrapper before the grid, and the desktop one in the grid column only. Now exactly one is visible per breakpoint.

**Prettier class ordering** — `prettier-plugin-tailwindcss` (enforced by husky + lint-staged) rejected several class orderings in the new files. All 9 affected files were run through `npx prettier --write`. Final ESLint check: `✔ No ESLint warnings or errors`.

---

## 4. Orchestration: `/plan` and Subagents

### `/plan` skill

Used before implementing the Reading Experience Enhancement. Plan mode:

- Prevented premature implementation (the inline `<TOCInline>` conflict would have been missed otherwise)
- Forced enumeration of what already existed to avoid re-implementing Contentlayer computed fields
- Produced the z-index audit that determined `z-[55]` for the progress bar
- Set the implementation order so that independent steps (steps 1–4) could be verified before the dependent steps (5–7)

The plan was stored at `.claude/plans/architect-a-reading-experience-golden-glade.md` and loaded as context throughout implementation.

### Subagents

No subagents were spawned for this session. All tasks were handled inline:

- Architecture exploration used direct `Bash` (`find`, `grep`) and `Read` tool calls
- The codebase is small enough that parallel agent delegation would have added overhead without benefit
- The `/plan` skill ran as an in-conversation analysis rather than a background agent

---

## Verification Checklist (All Passed)

- [x] Progress bar fills correctly on long posts
- [x] Progress bar absent on `/blog` listing and `/tags` pages
- [x] Reading time visible on homepage cards, blog listing cards, and post headers
- [x] TOC sidebar renders on desktop for posts with h2/h3 headings
- [x] TOC returns `null` for posts with no headings
- [x] Active-section highlighting updates on scroll
- [x] Mobile TOC collapsible works; anchor links smooth-scroll
- [x] Light mode and dark mode verified for all new components
- [x] `yarn lint` → `✔ No ESLint warnings or errors`
- [x] No duplicate TOC on the two previously-inline posts
