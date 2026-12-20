# CONTEXT: apps/web

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Next.js 15 (App Router) UI for CodexIQ: import repos, watch indexing, browse code, explore graph and APIs, search, chat, review SARIF reports, dead code and docs.

## Contents
| Path | Role |
|------|------|
| `package.json` | `@codexiq/web`. Scripts: `dev` (`next dev -p 3000`), `build`, `start`. React 19, Tailwind v4, `next-auth` 5.0.0-beta.32 (pinned), `@vercel/analytics`, Shiki, `@xyflow/react`, `@ui-sdk/react` and `@ui-sdk/core` (headless components; styles in `app/globals.css`), clsx and related. |
| `next.config.ts` | `reactStrictMode`, `poweredByHeader: false`, no browser source maps, `outputFileTracingRoot` set to the repo root, security headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`) on every path. |
| `vercel.json` | Vercel build config: Next.js framework, install from the repo root (`cd ../.. && npm ci`) because the lockfile is at the root. Project Root Directory is `apps/web`. |
| `postcss.config.mjs` | Tailwind v4 PostCSS plugin. |
| `tsconfig.json`, `next-env.d.ts` | TypeScript config. `@/*` maps to `src/*`. |
| `.env.local` | Local `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL`. Must sit here, in `apps/web/`, not in `src/`. Untracked. Read variable names only. |
| `src/` | Application source. See `src/CONTEXT.md`. |

## Depends on
API at `NEXT_PUBLIC_API_URL` (browser) or `INTERNAL_API_URL` (server rendering). Default `http://127.0.0.1:4000`.

## Used by
Caddy gateway (`infra/Caddyfile`) serves it at `/` in the one-host preview. Vercel hosts it in the Vercel plus Render deployment. Dockerfile `web` target runs `next start -p 3000`.

## Contracts
- Browser calls `/api` on the same origin. In the one-host preview Caddy routes it to the API; on Vercel `src/app/api/[...path]/route.ts` proxies it. Server components call `INTERNAL_API_URL`.
- `API_SHARED_SECRET` (server only) is sent as `x-codexiq-token` by the proxy and by `lib/api.ts` during server rendering. Never prefix it with `NEXT_PUBLIC_`.
- `src/middleware.ts` enforces GitHub sign-in (Auth.js; `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`). Not configured: open locally, 503 when `VERCEL` is set. The `/api` proxy forwards the verified GitHub id and login to the API; server components get them from `lib/viewer.ts`.
- `vercel.json` defines a daily cron on `/api/cron/purge` (needs `CRON_SECRET`).
- `<Analytics />` (Vercel Web Analytics) is mounted in the root layout; it only reports on Vercel.
- Response types in `src/lib/api.ts` must match the API routes in `apps/api/src/routes/repos.ts`.

## Last updated
2026-12-21: v3. GitHub sign-in replaces basic auth; cron purge; Vercel Web Analytics.
2026-12-20: Vercel deployment. Added `vercel.json`, security headers, `src/middleware.ts`, `src/app/api/` proxy.
2026-12-19: added `@ui-sdk/react` and `@ui-sdk/core` for menus, toggles, segmented controls, tooltips and collapsibles.
2026-12-19: redesign. Build-time `NEXT_PUBLIC_SITE_URL` for SEO. `.env.local` location stated.
