# CONTEXT: .github/workflows

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Continuous validation of the preview.

## Contents
| File | Role |
|------|------|
| `check.yml` | Workflow "Validate preview", on push and pull_request. Job `web-api` on ubuntu-latest, 20 min timeout. Starts a `pgvector/pgvector:pg16` service, runs `npm ci`, `npm run db:generate`, `prisma migrate deploy`, `npm test`, `npm run build`, then `docker compose -f compose.preview.yml config --quiet` with dummy DATABASE_URL, DIRECT_URL, DOMAIN and PASSWORD_HASH. The job env sets DIRECT_URL for the local test database. |

## Depends on
`package.json`, `apps/api/prisma/`, `compose.preview.yml`, `tests/`.

## Used by
GitHub. Nothing in the repo imports it.

## Contracts
Permissions: `contents: read` only. Node 22. Database user in CI is `postgres` with a throwaway password; keep it that way.

## Last updated
2026-12-19: initial map.
