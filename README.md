# kixel.me

Luke Curley's links page and personal blog, built with [Astro](https://astro.build), MDX, and Tailwind CSS, modeled after [moq.dev](https://moq.dev) and deployed to Cloudflare Workers.

## Structure

```
src/
  pages/
    index.astro              links homepage with the cursor-watching orange cat
    blog/
      index.astro            blog index (featured latest post + archive by year)
      <slug>.mdx             blog posts
    rss.xml.ts               RSS feed (/rss.xml)
    sitemap.xml.ts           XML sitemap (/sitemap.xml)
    llms.txt.ts              agent index (/llms.txt)
    og/[kind]/[slug].png.ts  generated 1200x675 Open Graph cards
    favicon.png.ts           rasterized Safari/iOS icon from public/avatar.svg
  layouts/
    global.astro             shared layout, metadata, JSON-LD, and article chrome
    global.css               dark slate + orange (#ed9934) theme and typography
  components/
    author.astro             @kixelated sign-off card (auto-rendered on posts)
    meme.astro               click-for-sound looping video clip
    motion-toggle.astro      pause/play control for animations
worker/
  index.ts                   Cloudflare Worker for Accept: text/markdown & 404s
public/
  avatar.svg                 the hand-drawn cat (body, eye-l, eye-r ids)
  avatar.gif                 animated profile picture made by avatar-gif.py
```

## Writing a post

Create `src/pages/blog/<slug>.mdx`:

```mdx
---
layout: "@/layouts/global.astro"
title: "Post Title"
description: "One-line summary for cards, RSS, and social previews."
date: 2026-12-30
# Optional:
# updated: 2027-01-05
# cover: "/blog/<slug>/cover.svg"
# coverFit: "contain" # or "cover" (default)
---

# Post Title

Write Markdown or import Astro components here.
```

- Every post automatically gets an article header, `@kixelated` sign-off card, RSS entry, sitemap entry, `llms.txt` entry, Markdown alternate (`/blog/<slug>.md` and `Accept: text/markdown`), JSON-LD `BlogPosting` metadata, and a generated `1200x675` OG card (`/og/blog/<slug>.png`).
- `cover` is optional; posts without one use the orange cat for their OG card and omit the thumbnail box on `/blog`.
- Prefix a filename with `_` (e.g. `src/pages/blog/_draft.mdx`) to keep a draft out of the build.

## Avatar art

Edit the art in `public/avatar.svg` and keep the `body`, `eye-l`, and `eye-r` ids, then run `bun run gif` to redraw `public/avatar.gif`.

## Develop & Deploy

```bash
bun install
just dev         # Astro dev server on http://localhost:8788
just ci          # Biome, TypeScript, unit tests, build, OG/link checks, Wrangler dry-run
just preview     # Build and preview through Wrangler locally
just deploy      # Build and deploy to kixel.me
```
