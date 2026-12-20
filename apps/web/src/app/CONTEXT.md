# CONTEXT: apps/web/src/app

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Next.js App Router: shell, public pages, SEO and AEO files, error pages.

## Contents
| File | Export | Role |
|------|--------|------|
| `globals.css` | none | Design tokens and component classes. Near-black neutral base with a lime accent. See `docs/DESIGN.md`. Also holds the `--ui-*` mapping for ui-sdk, the film grain (`body::after`), `.card-interactive`, `.hero-field`, `.nav-pill`, `.nav-item` (workspace nav), `.bar-grow` and `.edge-flow`. Import order is `@ui-sdk/core/layer.css`, then Tailwind, then `@ui-sdk/core/web.css` in `layer(components)`. Our component classes sit in `@layer components`, so Tailwind utilities override them (this fixed squeezed header icon buttons). `@theme inline` maps colour utilities (`text-ink`, `text-muted`, `bg-surface-2`, `text-bad` ...) to the `:root` tokens. Also holds `.chip` and ui-sdk `SegmentedControl` styles. |
| `layout.tsx` | `metadata`, `viewport`, async `RootLayout` | Reads the viewer (`lib/viewer.ts`). Header shows the account menu and "Import a repo" when signed in, otherwise a `SignInButton` that goes straight to GitHub. Mounts Vercel `<Analytics />`. Footer states the 24 h retention and links `/privacy`. Site metadata (title template, canonical, Open Graph, robots). Body is a flex column (`min-height: 100dvh`) so the footer sits at the page bottom and the fixed action dock overlays it; the footer keeps its text clear of the dock. Skip link, sticky `h-16` header (brand mark, `.nav-pill` anchors to home sections, "Import a repo"), `max-w-[96rem]` container, footer with data-use note. |
| `page.tsx` | `metadata`, `HomePage` | Home: hero (import form with quota and retention note when signed in, a `SignInButton` (straight to GitHub, returns to `#import`) otherwise, plus interactive sample graph); repository cards show the auto-delete time; `#features` explorer, `#how` steps, `#repos` repository cards, `#faq` accordion. Emits JSON-LD (`SoftwareApplication`, `FAQPage`). |
| `not-found.tsx` | `NotFound` | 404 page. |
| `error.tsx` | `ErrorPage` (client) | Error boundary with retry. |
| `robots.ts` | `robots()` | Allows `/`, disallows `/repos/`. Points to the sitemap. |
| `sitemap.ts` | `sitemap()` | Lists the home page only. Workspaces are private. |
| `opengraph-image.tsx` | `OpengraphImage` | 1200×630 share image via `next/og`. Uses the brand mark. |
| `icon.svg` | none | Favicon and app icon (lime rounded square with a dark "C" arc and three nodes). Same geometry as `components/brand-mark.tsx`. |
| `apple-icon.tsx` | `AppleIcon` | 180×180 PNG for iOS home screen, via `next/og`. |
| `manifest.ts` | `manifest()` | Web app manifest (name, colours, icons). |
| `llms.txt/route.ts` | `GET` | Plain-text summary for AI assistants. See `llms.txt/CONTEXT.md`. |
| `login/page.tsx` | `LoginPage` | Fallback only (protected-page redirects, sign-in errors, not-configured notice). The buttons do not use it. "Continue with GitHub" server action; redirects when already signed in. `callbackUrl` is checked with `safeCallback`. |
| `privacy/page.tsx` | `PrivacyPage` | What is stored, for how long, AI disclosure, limits. |
| `api/auth/[...nextauth]/route.ts` | `GET`, `POST` | Auth.js handlers. |
| `api/cron/purge/route.ts` | `GET` | Daily retention purge. Needs `Authorization: Bearer $CRON_SECRET`; forwards to the API `POST /internal/purge` with the shared secret. |
| `api/[...path]/route.ts` | `GET`, `POST`, `DELETE`, `dynamic`, `maxDuration` | Proxy to the API. See `api/CONTEXT.md`. |
| `repos/[id]/` | see its CONTEXT.md | Repository workspace. |
| `repos/` | see its CONTEXT.md | Folder only. |

## Depends on
`lib/api.ts`, `lib/site.ts`, `lib/format.ts`, `components/`.

## Used by
Next.js routing. Crawlers read `robots.ts`, `sitemap.ts`, `opengraph-image.tsx` and `llms.txt`.

## Contracts
- `siteUrl()` must be set at web build time (`NEXT_PUBLIC_SITE_URL`, compose sets it from `DOMAIN`).
- Workspace pages carry `robots: noindex`. Do not remove that.

## Last updated
2026-12-21: header and hero sign-in buttons start the GitHub flow directly.
2026-12-21: v3. Added `login/`, `privacy/`, `api/auth`, `api/cron`; layout and home are viewer-aware.
2026-12-20: added the `api/` proxy route.
2026-12-19: redesign. Added SEO and AEO files, error pages, and JSON-LD on the home page.
2026-12-19: ui-sdk layering in `globals.css`, colour utilities mapped to tokens, and `.chip` and segmented-control styles added.
2026-12-19: added the app icon (`icon.svg`), `apple-icon.tsx` and `manifest.ts`. The mark replaces the text "C" in the header and OG image.
2026-12-19: new palette (lime accent on near-black), grain texture, landing page rebuilt with interactive sections, wider layout, new logo.
2026-12-19: footer pinned to the page bottom, lighter card surfaces, header 95% opaque.
