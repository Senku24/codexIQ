# CONTEXT: apps/web/src/app/api/cron

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Scheduled jobs called by Vercel Cron (`apps/web/vercel.json`).

## Contents
| Path | Role |
|------|------|
| `purge/route.ts` | `GET`. Needs `Authorization: Bearer $CRON_SECRET` (503 if the secret is unset, 401 if wrong). Forwards to `INTERNAL_API_URL/internal/purge` with `x-codexiq-token`; this also wakes a sleeping Render instance. Returns `{ ok, removed }`. Public in `middleware.ts` (it has its own secret). |

## Last updated
2026-12-21: created for v3.
