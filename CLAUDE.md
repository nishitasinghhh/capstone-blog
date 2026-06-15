# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
yarn dev          # Start development server (http://localhost:3000)
yarn build        # Build for production (runs Next.js build + postbuild script)
yarn serve        # Start production server
yarn lint         # Run ESLint with auto-fix
yarn analyze      # Build with bundle analyzer enabled
```

The `build` command runs `next build` followed by `scripts/postbuild.mjs`, which generates the RSS feed. Content (Contentlayer) is processed as part of the build pipeline via `next-contentlayer2`.

For static export (GitHub Pages / S3):

```bash
EXPORT=1 UNOPTIMIZED=1 yarn build
```

## Architecture

This is a **Next.js 15 App Router** blog built on the [Tailwind Nextjs Starter Blog](https://github.com/timlrx/tailwind-nextjs-starter-blog) template (v2). Content management uses **Contentlayer2** which transforms MDX files into typed TypeScript objects at build time.

### Content Pipeline

- `contentlayer.config.ts` — defines the `Blog` and `Authors` document types, registers remark/rehype plugins, and runs `onSuccess` hooks to generate `app/tag-data.json` and `public/search.json` after each build
- `data/blog/**/*.mdx` — blog posts (Contentlayer source)
- `data/authors/**/*.mdx` — author profiles
- Contentlayer generates typed exports (`allBlogs`, `allAuthors`) importable from `contentlayer/generated`

### Routing

| Route               | Source                                  |
| ------------------- | --------------------------------------- |
| `/`                 | `app/page.tsx` → renders `app/Main.tsx` |
| `/blog/[...slug]`   | `app/blog/[...slug]/page.tsx`           |
| `/blog/page/[page]` | Paginated blog list                     |
| `/tags/[tag]`       | `app/tags/[tag]/page.tsx`               |
| `/about`            | `app/about/page.tsx`                    |
| `/projects`         | `app/projects/page.tsx`                 |
| `api/newsletter`    | `app/api/newsletter/route.ts`           |

### Post Layouts

Three layouts in `layouts/` are selected per-post via the frontmatter `layout` field (defaults to `PostLayout`):

- `PostLayout` — two-column with author/meta sidebar
- `PostSimple` — minimal single-column
- `PostBanner` — features a banner image

### Key Configuration Files

- `data/siteMetadata.js` — single source of truth for site title, URLs, analytics provider, comments (Giscus/Utterances/Disqus), newsletter provider, and search (kbar or Algolia)
- `data/headerNavLinks.ts` — navigation links rendered in the header
- `data/projectsData.ts` — projects listed on `/projects`
- `next.config.js` — wraps config with `withContentlayer` and `withBundleAnalyzer`; defines CSP headers; supports `EXPORT`, `BASE_PATH`, and `UNOPTIMIZED` env vars

### Styling

Tailwind CSS v4 via `@tailwindcss/postcss`. Global styles in `css/tailwind.css`. Code block styles in `css/prism.css`. `prettier-plugin-tailwindcss` sorts class names on commit via husky + lint-staged.

### MDX Features

Posts support: GitHub Flavored Markdown, math (KaTeX), citations (`data/references-data.bib`), syntax highlighting (Prism), GitHub-style alerts, auto-linked headings, and image optimization. Custom MDX components are registered in `components/MDXComponents.tsx`.

### Search

kbar (default) reads from `public/search.json` generated at build time. Algolia is available as an alternative via `siteMetadata.js`.

### Environment Variables

Copy `.env.example` to `.env.local`. Required for comments (Giscus: `NEXT_PUBLIC_GISCUS_*`), newsletter (e.g. `BUTTONDOWN_API_KEY`), and analytics (`NEXT_UMAMI_ID`). See `.env.example` for the full list.

### Post Frontmatter

```
title: (required)
date: (required, YYYY-MM-DD)
tags: []
draft: true/false   # drafts are excluded in production builds
summary:
images: []
authors: []         # matches filenames in data/authors/; defaults to 'default'
layout:             # PostLayout | PostSimple | PostBanner
canonicalUrl:
```

## Code Standards

### TypeScript

- All components must be functional with TypeScript strict mode enabled (`strict: true` — note: currently `false` in `tsconfig.json`, so new files should be written as if it were on)
- Use `satisfies` over `as` for type assertions — `satisfies` narrows without widening, catching mismatches at the point of assignment
- Every exported component needs a JSDoc header with `@param` and `@returns`

### Component Rules

- All new components go in `components/` with PascalCase filenames
- Default to React Server Components; only add `'use client'` when the component genuinely requires browser APIs, event handlers, or React state/effects
- No barrel exports (`index.ts` re-exports) — use direct import paths everywhere (e.g. `import Tag from '@/components/Tag'`, not `import { Tag } from '@/components'`)

### Styling

- Tailwind utility classes only; avoid new custom CSS unless no utility equivalent exists (the existing `css/prism.css` and `css/tailwind.css` are the only exceptions in this repo)
- Every visual change must be verified in both light and dark mode — the dark variant is class-based (`.dark` on `<html>`); use `dark:` prefix utilities

### Accessibility

- All interactive elements (`button`, `a`, custom controls) need `aria-label` attributes
- Keyboard navigation must work: focus states use `outline-color: var(--color-primary-500)` already set in `css/tailwind.css`

### Performance

- All images need explicit `width` and `height` to prevent layout shifts — use the `components/Image.tsx` wrapper (extends `next/image`) rather than raw `<img>`
- Scroll-based features must be profiled for jank before merging

### Content & Config

- MDX files in `data/blog/` are the single source of truth for blog posts — never duplicate post data elsewhere
- Never hardcode user-facing strings; read them from `data/siteMetadata.js`
- New features must not break RSS or sitemap generation — both are driven by `allBlogs` from Contentlayer; adding new frontmatter fields requires updating `contentlayer.config.ts` schema

## Resolution Protocol

Before applying any fix:

1. **grep for similar patterns first** — e.g. `grep -r "usePathname" components/` before adding another `usePathname` usage, to understand the existing conventions
2. **MDX pipeline changes require post verification** — if `contentlayer.config.ts` or any remark/rehype plugin is modified, confirm that existing posts in `data/blog/` still render by running `yarn dev` and spot-checking
3. **Visual changes require dual-mode check** — test in both light and dark mode before marking complete
