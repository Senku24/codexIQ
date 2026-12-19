# CONTEXT: apps/web

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Next.js 15 (App Router) UI for CodexIQ: import repos, watch indexing, browse code, explore graph and APIs, search, chat, review SARIF reports, dead code and docs.

## Contents
| Path | Role |
|------|------|
| `package.json` | `@codexiq/web`. Scripts: `dev` (`next dev -p 3000`), `build`, `start`. React 19, Tailwind v4, Shiki, `@xyflow/react`, `@ui-sdk/react` and `@ui-sdk/core` (headless components; styles in `app/globals.css`), clsx and related. |
| `next.config.ts` | `reactStrictMode`, `poweredByHeader: false`, no browser source maps, `outputFileTracingRoot` set to the repo root. |
| `postcss.config.mjs` | Tailwind v4 PostCSS plugin. |
| `tsconfig.json`, `next-env.d.ts` | TypeScript config. `@/*` maps to `src/*`. |
| `.env.local` | Local `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL`. Must sit here, in `apps/web/`, not in `src/`. Untracked. Read variable names only. |
| `src/` | Application source. See `src/CONTEXT.md`. |

## Depends on
API at `NEXT_PUBLIC_API_URL` (browser) or `INTERNAL_API_URL` (server rendering). Default `http://127.0.0.1:4000`.

## Used by
Caddy gateway (`infra/Caddyfile`) serves it at `/`. Dockerfile `web` target runs `next start -p 3000`.

## Contracts
- Browser calls `/api` on the same origin in preview. Server components call `INTERNAL_API_URL`.
- Response types in `src/lib/api.ts` must match the API routes in `apps/api/src/routes/repos.ts`.

## Last updated
2026-12-19: added `@ui-sdk/react` and `@ui-sdk/core` for menus, toggles, segmented controls, tooltips and collapsibles.
2026-12-19: redesign. Build-time `NEXT_PUBLIC_SITE_URL` for SEO. `.env.local` location stated.
