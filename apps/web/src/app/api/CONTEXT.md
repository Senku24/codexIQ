# CONTEXT: apps/web/src/app/api

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Same-origin proxy so browsers never call the API host. Used on Vercel, where there is no Caddy gateway.

## Contents
| File | Export | Role |
|------|--------|------|
| `[...path]/route.ts` | `GET`, `POST`, `DELETE`, `dynamic = "force-dynamic"`, `maxDuration = 60` | Forwards `/api/<path>?<query>` to `INTERNAL_API_URL/<path>`. Sends `x-codexiq-token` from `API_SHARED_SECRET`. When sign-in is configured it re-checks the session (401 without one) and sets `x-codexiq-user-id` and `x-codexiq-user-login` from it. Forwards only `content-type` and the body; identity headers from the browser are never copied. Does not forward `Origin` (the API rejects origins other than `WEB_ORIGIN`). 55 s upstream timeout, 504 on failure, 502 if `INTERNAL_API_URL` is unset. Returns `content-type`, `no-store` and the rate-limit headers. |

## Depends on
`INTERNAL_API_URL`, `API_SHARED_SECRET` (server env). `src/middleware.ts` runs first and enforces sign-in; `src/auth.ts` verifies the session.

## Used by
The browser, through `NEXT_PUBLIC_API_URL=/api` in `lib/api.ts`.

## Contracts
- Keep the secret server-side. Never log or return it.
- The method list must match the verbs the API uses under `/repos`.
- Path segments are re-encoded; the API rejects NUL bytes.

## Last updated
2026-12-21: proxy sends the verified user identity to the API. Cron purge and Auth.js routes live beside it (see `app/CONTEXT.md`).
2026-12-20: created for the Vercel plus Render deployment.
