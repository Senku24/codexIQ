# CONTEXT: apps/web/src

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
All web UI source.

## Contents
| Path | Role |
|------|------|
| `middleware.ts` | `middleware`, `config` | Edge basic auth for every route except `_next/static` and `_next/image`. Reads `BASIC_AUTH_USER` and `BASIC_AUTH_PASSWORD`. Unset: passes locally, returns 503 when `VERCEL` is set. 401 with `WWW-Authenticate` otherwise. |
| `app/` | App Router: root layout, home page, global CSS, error and not-found pages, SEO files (`robots.ts`, `sitemap.ts`, `opengraph-image.tsx`, `llms.txt/`), repo page. See `app/CONTEXT.md`. |
| `components/` | Panels for each workspace section, the architecture and folder maps, the dependency graph, and shared `ui/` primitives. See `components/CONTEXT.md`. |
| `lib/` | Typed API client, layer model, graph derivations, site constants, highlighting, SARIF review, formatting. See `lib/CONTEXT.md`. |

## Depends on
`lib/api.ts` for all data. `@xyflow/react` for the graph, `shiki` for code highlighting.

## Used by
`app/` pages render `components/`. Tests import `lib/review.ts`.

## Contracts
Components marked `"use client"` hold state and call the API from the browser. Pages in `app/` are server components by default.

## Last updated
2026-12-20: added `middleware.ts` (basic auth) and `app/api/` (proxy to the API).
2026-12-19: redesign. Added visualisation components, shared primitives and SEO files.
