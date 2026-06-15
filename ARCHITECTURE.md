# Architecture Summary

## 1. Top-Level Folder Structure

```
capstone-blog/
├── app/              # Next.js App Router pages, layouts, and API routes
├── components/       # Shared React components (header, footer, MDX wrappers, etc.)
├── css/              # Global CSS: Tailwind config layer + Prism code highlighting
├── data/             # All content (MDX blog posts, authors) + site configuration
├── layouts/          # Page-level layout templates used by both posts and listing pages
├── public/           # Static assets: images, favicons, generated search.json, RSS feeds
├── scripts/          # Post-build Node scripts: RSS feed generation
├── .contentlayer/    # Generated output from Contentlayer (auto-created, do not edit)
├── contentlayer.config.ts  # Defines content schema and MDX plugin pipeline
├── next.config.js    # Next.js config: wraps Contentlayer, CSP headers, static export env vars
├── data/siteMetadata.js    # Single source of truth for all site-wide settings
└── tsconfig.json     # Path aliases: @/components, @/data, @/layouts, @/css
```

**`data/`** serves a dual role: it is both the Contentlayer content source directory (MDX files in `data/blog/` and `data/authors/`) and the home for static TypeScript config files (`siteMetadata.js`, `headerNavLinks.ts`, `projectsData.ts`).

**`public/`** is partly hand-managed (favicons, images) and partly build-generated (`public/search.json` written by Contentlayer on every successful build, `public/feed.xml` and per-tag RSS feeds written by `scripts/rss.mjs` during postbuild).

---

## 2. Content Pipeline: MDX → Rendered Page

The pipeline has three phases: **transform**, **index**, **render**.

### Phase 1 — Transform (Contentlayer, runs during `next build` / `next dev`)

`contentlayer.config.ts` defines two document types, `Blog` and `Authors`, both sourced from `data/`:

- `Blog` → `data/blog/**/*.mdx`
- `Authors` → `data/authors/**/*.mdx`

Each MDX file is processed through a remark/rehype plugin chain:

```
MDX source
  → remarkExtractFrontmatter (parses YAML frontmatter)
  → remarkGfm               (GitHub Flavored Markdown tables, strikethrough, etc.)
  → remarkCodeTitles         (adds filename title bars to code blocks)
  → remarkMath               ($$...$$  math syntax)
  → remarkImgToJsx           (converts <img> to next/image)
  → remarkAlert              (GitHub-style >[!NOTE] callout blocks)
  → rehypeSlug               (adds id attrs to headings)
  → rehypeAutolinkHeadings   (adds clickable link icon before each heading)
  → rehypeKatex              (renders math to HTML)
  → rehypeKatexNoTranslate   (prevents machine translation of math)
  → rehypeCitation           (resolves [@ref] citations from data/references-data.bib)
  → rehypePrismPlus          (server-side syntax highlighting with line numbers)
  → rehypePresetMinify       (minifies HTML output)
  → compiled JSX bundle (stored in .contentlayer/generated/)
```

Contentlayer also computes derived fields on every document:

- `readingTime` — word count → minutes estimate
- `slug` — derived from file path (strips leading segment)
- `path` — full flattened path (`blog/my-post`)
- `toc` — extracted heading tree for table of contents
- `structuredData` — JSON-LD `BlogPosting` schema object (Blog only)

### Phase 2 — Index (Contentlayer `onSuccess` hook)

After each successful build, two indexes are written:

1. **`app/tag-data.json`** — `{ "tag-slug": count }` map, used by listing pages and the tag sidebar. Draft posts are excluded in production.
2. **`public/search.json`** — full post metadata array used by the kbar command palette for client-side full-text search.

A third index, the **RSS feed**, is generated in the postbuild step (`scripts/rss.mjs`): one `public/feed.xml` for all posts, plus `public/tags/<tag>/feed.xml` per tag.

### Phase 3 — Render (Next.js App Router, RSC)

At request time, `app/blog/[...slug]/page.tsx` imports the pre-compiled `allBlogs` and `allAuthors` collections from `contentlayer/generated`. It:

1. Looks up the post by slug
2. Resolves `authorDetails` from `allAuthors`
3. Reads the `layout` frontmatter field to select a layout component (defaults to `PostLayout`)
4. Passes the compiled `post.body.code` to `<MDXLayoutRenderer>` from `pliny/mdx-components`
5. `MDXLayoutRenderer` hydrates the compiled JSX using the component map from `components/MDXComponents.tsx`

```
contentlayer/generated  →  allBlogs / allAuthors  (typed TS objects)
         ↓
app/blog/[...slug]/page.tsx
         ↓
  selects Layout component (PostLayout | PostSimple | PostBanner)
         ↓
  <MDXLayoutRenderer code={post.body.code} components={...} toc={...} />
         ↓
  MDX component map (MDXComponents.tsx):
    Image  →  components/Image.tsx (wraps next/image)
    a      →  components/Link.tsx  (smart internal/external routing)
    pre    →  pliny/ui/Pre         (copy button + highlighted code block)
    table  →  components/TableWrapper.tsx
    TOCInline, BlogNewsletterForm  (from pliny)
```

---

## 3. Layout System

There are two categories of layouts: **post layouts** (for individual articles) and **list layouts** (for index and tag pages). All layouts live in `layouts/`.

### Post Layouts

Selected per-post via the `layout` frontmatter field. The dispatch map is defined in `app/blog/[...slug]/page.tsx`:

```ts
const layouts = { PostSimple, PostLayout, PostBanner }
const Layout = layouts[post.layout || 'PostLayout']
```

| Layout       | Structure                                                          | When to use                        |
| ------------ | ------------------------------------------------------------------ | ---------------------------------- |
| `PostLayout` | 4-column XL grid: author/tags sidebar (col 1) + content (cols 2–4) | Default; articles with author info |
| `PostSimple` | Single column, no author sidebar, no tags in footer                | Minimal articles                   |
| `PostBanner` | Full-bleed banner image above title, then single-column body       | Articles with a hero image         |

All three receive `content`, `next`, `prev` props; `PostLayout` additionally receives `authorDetails`.

### List Layouts

Used by blog index and tag pages. Both are `'use client'` components because they rely on `usePathname` for active-state highlighting.

| Layout               | Used by                                      | Difference                                                  |
| -------------------- | -------------------------------------------- | ----------------------------------------------------------- |
| `ListLayoutWithTags` | `/blog`, `/tags/[tag]` (current default)     | Left sidebar with tag counts; no search bar                 |
| `ListLayout`         | Available but not wired to any current route | Has a client-side search input (`useState`); no tag sidebar |

Pagination is handled inside both list layouts via an internal `Pagination` component that constructs `/page/N` URLs by stripping and re-appending the page segment from `usePathname`.

### Author Layout

`AuthorLayout` is used only by `/about`. It renders a 3-column XL grid: avatar + social icons (col 1) + MDX prose content (cols 2–3).

### Shell Layout

`app/layout.tsx` is the Next.js root layout. It wraps every page in:

```
<html>
  <ThemeProviders>        ← next-themes, sets class="dark" on <html>
    <Analytics />         ← pliny analytics (Umami, Plausible, etc.)
    <SectionContainer>   ← max-w-3xl / xl:max-w-5xl centering wrapper
      <SearchProvider>   ← kbar or Algolia command palette context
        <Header />
        <main>{children}</main>
      </SearchProvider>
      <Footer />
    </SectionContainer>
  </ThemeProviders>
</html>
```

`SectionContainer` (`components/SectionContainer.tsx`) is the only place where the site's max-width constraint lives (`max-w-3xl`, `xl:max-w-5xl`). Post layouts wrap themselves in a second `SectionContainer` — this is intentional for inner containment when `PostBanner` uses `Bleed` to break out of it.

---

## 4. Styling System

### Tailwind CSS v4

This project uses **Tailwind CSS v4** (not v3). The configuration is CSS-first: instead of a `tailwind.config.js`, all theme customisation lives in `css/tailwind.css` using `@theme {}` blocks.

```css
/* css/tailwind.css */
@import 'tailwindcss';
@plugin "@tailwindcss/forms";
@plugin '@tailwindcss/typography';
@source '../node_modules/pliny';        /* scans pliny for class names */
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: var(--font-space-grotesk), ...;
  --color-primary-50 … --color-primary-950: oklch(...);  /* rose/pink palette */
  --color-gray-50 … --color-gray-950: oklch(...);
  --line-height-11 … --line-height-14: ...;
  --z-60 … --z-80: ...;
}
```

The `dark` variant is class-based (`dark:` prefix works when `.dark` is present on `<html>`), toggled by `next-themes` via `ThemeProviders`.

**`@source '../node_modules/pliny'`** is required because Tailwind v4 only scans local source files by default; without this, utility classes used inside pliny components would be purged.

### PostCSS

`postcss.config.js` loads only `@tailwindcss/postcss` — the v4 PostCSS plugin that replaces both `tailwindcss` and `autoprefixer` from v3.

### Typography

Prose content (MDX body text) uses `@tailwindcss/typography` via the `prose` and `dark:prose-invert` classes. The `css/tailwind.css` utility layer adds overrides to the prose styles: primary-colored links, tighter heading weights, and indigo inline code.

### Code Highlighting

`css/prism.css` provides all syntax token colors (Night Owl theme) and structural classes (`code-line`, `highlight-line`, `line-number`, `remark-code-title`). It is imported directly in `app/blog/[...slug]/page.tsx`, not in the root layout — so it only loads on post pages.

### Font

`Space Grotesk` is loaded via `next/font/google` in `app/layout.tsx` and injected as `--font-space-grotesk` CSS variable, referenced by `--font-sans` in the theme.

### Theme Switching

`components/ThemeSwitch.tsx` — a `'use client'` HeadlessUI `Menu` — calls `setTheme` from `useTheme()` (next-themes). The three options are Light / Dark / System. The `ThemeProvider` in `app/theme-providers.tsx` sets `attribute="class"`, so theme is stored in `localStorage` and applied as a class on `<html>`.

### Class Ordering

`prettier-plugin-tailwindcss` (configured in `prettier.config.js`) sorts Tailwind classes on every save/commit via the husky pre-commit hook (`lint-staged` → `prettier --write`).

---

## 5. Key Config Files

### `data/siteMetadata.js`

The single source of truth for all site-wide runtime configuration. Imported by components, layouts, app pages, and scripts alike.

| Key                                             | Controls                                           |
| ----------------------------------------------- | -------------------------------------------------- |
| `title`, `author`, `headerTitle`, `description` | Page titles, footer, SEO                           |
| `siteUrl`, `siteRepo`                           | Canonical URLs, GitHub "Edit on GitHub" links      |
| `theme`                                         | Default theme: `'system'` \| `'dark'` \| `'light'` |
| `stickyNav`                                     | Whether the header sticks to the top               |
| `analytics`                                     | Provider config (Umami, Plausible, GA, etc.)       |
| `comments`                                      | Provider + config (Giscus, Utterances, Disqus)     |
| `newsletter`                                    | Provider (Buttondown, Mailchimp, etc.)             |
| `search`                                        | Provider (`kbar` or `algolia`) + config            |
| Social links                                    | `github`, `twitter`, `linkedin`, `bluesky`, etc.   |

### `contentlayer.config.ts`

Defines content types, frontmatter fields, computed fields, and the full remark/rehype plugin chain. Changes here affect how all MDX is processed — adding a plugin, a new field type, or a new document type all happen here.

### `next.config.js`

- Wraps the config with `withContentlayer` (Contentlayer integration) and `withBundleAnalyzer`
- Defines Content Security Policy headers (must be updated when adding third-party scripts or analytics domains)
- Controls `output: 'export'` (static export mode), `basePath`, and `unoptimized` image mode via environment variables
- SVG files are handled by `@svgr/webpack`, making them importable as React components (used for `data/logo.svg`)

### `tsconfig.json`

Defines path aliases that must be consistent throughout the codebase:

| Alias                    | Resolves to               |
| ------------------------ | ------------------------- |
| `@/components/*`         | `components/*`            |
| `@/data/*`               | `data/*`                  |
| `@/layouts/*`            | `layouts/*`               |
| `@/css/*`                | `css/*`                   |
| `contentlayer/generated` | `.contentlayer/generated` |

### `eslint.config.mjs`

Flat config format (ESLint 9). Extends TypeScript ESLint, jsx-a11y, Prettier, Next.js core web vitals. Notable relaxed rules: `@typescript-eslint/no-unused-vars` off, `react/no-unescaped-entities` off.

### `.env.example`

Documents all required environment variables. Key groups:

- **Comments**: `NEXT_PUBLIC_GISCUS_*`, `NEXT_PUBLIC_UTTERANCES_REPO`, `NEXT_PUBLIC_DISQUS_SHORTNAME`
- **Newsletter**: `BUTTONDOWN_API_KEY`, `MAILCHIMP_*`, `CONVERTKIT_*`, `KLAVIYO_*`, `BEEHIIV_*`
- **Analytics**: `NEXT_UMAMI_ID`

### `package.json` — `lint-staged`

On every commit, lint-staged runs:

- `yarn eslint --fix` on `*.{js,jsx,ts,tsx}`
- `yarn prettier --write` on `*.{js,jsx,ts,tsx,json,css,md,mdx}`

### `.github/workflows/pages.yml`

CI/CD for GitHub Pages deployment. On push to `main`, runs `yarn build` with `EXPORT=1 UNOPTIMIZED=1` and `BASE_PATH` set from the pages configuration, then uploads the `out/` directory.

---

## Complexity Hotspots

The five files with the highest combined import depth, line count, and exported-symbol density — these are the places where changes carry the most risk and where understanding the full picture matters most.

---

### 1. `contentlayer.config.ts` — 187 lines · 20 imports · 3 exports

The single most import-heavy file in the project, pulling from 19 distinct packages spanning contentlayer2, six rehype packages, five remark packages, `hast-util-from-html-isomorphic`, `github-slugger`, `prettier`, `reading-time`, and `pliny`. It owns the entire content transformation pipeline: schema definitions for both `Blog` and `Authors` document types, the ordered remark→rehype plugin chain, all computed field resolvers (`readingTime`, `slug`, `toc`, `structuredData`), and the `onSuccess` hook that writes `tag-data.json` and `search.json` as side effects after every build. Any change to frontmatter fields, added MDX features, or new content types must go through this file, and errors here silently break the entire build.

---

### 2. `app/blog/[...slug]/page.tsx` — 120 lines · 14 imports · 3 exports

The architectural hub between Contentlayer's output and the Next.js rendering layer, responsible for three distinct concerns in one file: `generateStaticParams` (pre-renders every post route at build time from `allBlogs`), `generateMetadata` (constructs OpenGraph, Twitter card, and canonical URL metadata per post), and the `Page` Server Component (slug lookup, author resolution, prev/next extraction, JSON-LD injection, and layout dispatch). The layout dispatch is a runtime map lookup (`layouts[post.layout || 'PostLayout']`) meaning adding a new layout requires updating this file. The two CSS side-effect imports (`prism.css`, `katex.css`) also live here so they only load on post pages, not globally.

---

### 3. `app/layout.tsx` — 111 lines · 12 imports · 2 exports

The root Next.js layout is the provider-nesting hub for the entire site, coordinating concerns that span every page: three CSS side-effect imports (Tailwind, Algolia search styles, alert styles), Google Font loading via `next/font`, the `ThemeProviders` wrapper (dark mode), `pliny` Analytics and `SearchProvider` (kbar), and the `Header`/`Footer` shell. It also defines the `metadata` export object that sets site-wide OpenGraph defaults, Twitter card configuration, robots directives, and the RSS alternate link — all fields that flow from `data/siteMetadata.js`. Changing the provider nesting order or adding a new global provider requires editing this file and understanding hydration boundaries, since `ThemeProviders` is `'use client'` while everything around it is a Server Component.

---

### 4. `layouts/ListLayoutWithTags.tsx` — 169 lines · 9 imports · 1 export (+ internal `Pagination`)

The most stateful layout in the codebase and the only one that reads runtime data from a generated JSON file at module scope (`import tagData from 'app/tag-data.json'`). It is a `'use client'` component because it uses `usePathname` in two places: to determine active tag highlighting in the sidebar (compares decoded URL segment against slugified tag keys) and inside the internal `Pagination` component to compute prev/next page URLs by surgically stripping and re-appending `/page/N` segments with regex. The dual-display logic — `initialDisplayPosts` for the first page versus the full `posts` array for tag-filtered views — means the same component is shared across `/blog`, `/tags/[tag]`, and their paginated variants with subtly different data shapes.

---

### 5. `layouts/PostLayout.tsx` — 168 lines · 11 imports · 1 export

The default post layout and the one used by most articles, it is the most compositionally complex layout: a 4-column XL CSS grid that places author details and social links in the left sidebar (column 1), renders MDX prose content in a 3-column span, and puts tags + previous/next navigation in the footer column below the sidebar. It imports from 10 different `@/components` and `@/data` paths, constructs both a "Discuss on Twitter" URL (encodes the post's canonical URL into a Twitter search query) and an "Edit on GitHub" URL (maps `filePath` back to the source repo), and conditionally renders the lazy-loaded `<Comments>` component gated behind `siteMetadata.comments`. The grid's responsive collapse behavior across mobile/tablet/XL breakpoints is encoded entirely in Tailwind class strings, making visual changes hard to trace without running the UI.

---

## Data Flow Diagram

```
data/blog/*.mdx
data/authors/*.mdx
        │
        ▼
contentlayer.config.ts
  (remark + rehype pipeline)
        │
        ├──► .contentlayer/generated/
        │      allBlogs[], allAuthors[]  (typed TS)
        │
        ├──► app/tag-data.json          (tag counts for sidebar + static params)
        │
        └──► public/search.json         (kbar full-text index)
                │
                ▼
          scripts/rss.mjs (postbuild)
                │
                └──► public/feed.xml
                     public/tags/<tag>/feed.xml

app/blog/[...slug]/page.tsx
  imports allBlogs from contentlayer/generated
  ↓
  selects Layout (PostLayout | PostSimple | PostBanner)
  ↓
  <MDXLayoutRenderer code={post.body.code} components={MDXComponents} />
  ↓
  rendered HTML response
```
