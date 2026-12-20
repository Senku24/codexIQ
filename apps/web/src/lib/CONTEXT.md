# CONTEXT: apps/web/src/lib

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Client and server helpers: API client, types, graph model, layer rules, formatting, highlighting, SARIF review, site constants.

## Contents
| File | Export | Role |
|------|--------|------|
| `api.ts` | `api`, types `Repo` (with `expiresAt`), `Me`, `ApiError`, `Job`, `FileMeta`, `FileDetail`, `SymbolInfo`, `Overview`, `GraphData`, `DeadCodeResult`, `RouteInfo`, `SearchHit`, `SearchResult`, `Citation`, `ChatMessage`, `ChatResponse` | Typed fetch wrapper. `API_URL` is `INTERNAL_API_URL` on the server, `NEXT_PUBLIC_API_URL` in the browser. `cache: "no-store"`. On the server it adds `x-codexiq-token` from `API_SHARED_SECRET` when set. |
| `layers.ts` | `LAYERS`, `LAYER_ORDER`, `layerOf(path)`, type `Layer` | Path-based architectural layer heuristic and colours. Colours avoid the lime accent (UI is lilac, tests and config are muted greens-greys). Orientation only. |
| `graph-model.ts` | `buildFolderTree`, `entryFiles`, `hubFiles`, `flowFrom`, `layerCounts`, types `GraphNode`, `GraphEdge`, `FolderNode` | Derived views over `GraphData` and file paths. No I/O. |
| `site.ts` | `SITE_NAME`, `SITE_DESCRIPTION`, `siteUrl()` | Public constants. `siteUrl()` reads `NEXT_PUBLIC_SITE_URL` (inlined at build), else `https://$VERCEL_PROJECT_PRODUCTION_URL`, else `http://localhost:3000`. |
| `review.ts` | `readReport`, `impact`, type `Finding` | SARIF 2.1.0 parser. Reverse traversal for change impact, cycle safe. |
| `highlight.ts` | `highlightCode(code, language)` | Shiki with `github-dark-default`. |
| `auth-env.ts` | `authConfigured`, `isPublicPath`, `safeCallback` | Edge-safe: is sign-in configured, which paths are public, and a safe post-login redirect. |
| `viewer.ts` | `getViewer`, `identityHeaders` | Server only. Current viewer (signed-in user, local dev, or none) and the identity headers server components pass to `api.listRepos(h)`, `api.getRepo(id, h)`, `api.getMe(h)`. |
| `format.ts` | `formatDateTime`, `formatCount`, `timeLeftLabel`, `clockTime` | Locale-stable formatting for SSR and hydration. |
| `cn.ts` | `cn(...)` | clsx plus tailwind-merge. |

| `treemap.ts` | `squarify(values, box)`, type `Rect` | Squarified treemap layout (Bruls et al.). Rectangles tile the box exactly. Used by `folder-map.tsx`. |

## Depends on
`shiki`, `clsx`, `tailwind-merge`. Types only from `api.ts` in `graph-model.ts`.

## Used by
Components under `components/` and pages under `app/`.

## Contracts
- `LAYERS` colours are data encodings. Do not reuse them for decoration.
- `layerOf` is a heuristic. Say so wherever its output is shown.

## Last updated
2026-12-21: v3. Added `auth-env.ts`, `viewer.ts`; `api.ts` gained `getMe`, `deleteMe`, `ApiError`.
2026-12-20: `api.ts` sends the shared secret server-side; `site.ts` falls back to the Vercel production URL.
2026-12-19: added `layers.ts`, `graph-model.ts`, `site.ts`.
2026-12-19: `api.ts` adds `getFlows(id)` and `warmRepo(id)` (fire-and-forget prefetch of the read-only endpoints). Added `treemap.ts`.
2026-12-19: layer colours adjusted for the lime accent.
