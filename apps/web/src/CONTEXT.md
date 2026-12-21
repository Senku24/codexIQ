# CONTEXT: apps/web/src

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
All web UI source.

## Contents
| Path | Role |
|------|------|
| `middleware.ts` | `middleware`, `config` | Sign-in gate. Paths in `isPublicPath` (landing, `/login`, `/privacy`, SEO files, `/api/auth/*`, `/api/cron/*`) pass; others need a session (pages redirect to `/login?callbackUrl=`, `/api/*` returns 401). Sign-in not configured: passes locally, 503 on `VERCEL`. |
| `auth.config.ts` | `authConfig` | Edge-safe Auth.js config: GitHub provider (scope `read:user` only, no email), JWT sessions (7 days), `/login`, keeps only `githubId` and `login` on the session. |
| `auth.ts` | `handlers`, `auth`, `signIn`, `signOut` | `NextAuth(authConfig)`. Server only. |
| `app/` | App Router: root layout, home page, `login/`, `privacy/`, `api/auth`, `api/cron`, global CSS, error and not-found pages, SEO files (`robots.ts`, `sitemap.ts`, `opengraph-image.tsx`, `llms.txt/`), repo page. See `app/CONTEXT.md`. |
| `components/` | Panels for each workspace section, the architecture and folder maps, the dependency graph, and shared `ui/` primitives. See `components/CONTEXT.md`. |
| `lib/` | Typed API client, layer model, graph derivations, site constants, highlighting, SARIF review, formatting. See `lib/CONTEXT.md`. |

## Depends on
`lib/api.ts` for all data. `@xyflow/react` for the graph, `shiki` for code highlighting.

## Used by
`app/` pages render `components/`. Tests import `lib/review.ts`.

## Contracts
Components marked `"use client"` hold state and call the API from the browser. Pages in `app/` are server components by default.

## Last updated
2026-12-21: GitHub scope narrowed to `read:user`.
2026-12-21: v3. Added `auth.ts`, `auth.config.ts`; middleware is now the GitHub sign-in gate.
2026-12-20: added `middleware.ts` (basic auth) and `app/api/` (proxy to the API).
2026-12-19: redesign. Added visualisation components, shared primitives and SEO files.
