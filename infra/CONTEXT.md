# CONTEXT: infra

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Gateway and database setup used by the one-host preview.

## Contents
| File | Role |
|------|------|
| `Caddyfile` | Caddy site for `{$DOMAIN}`. Basic auth for user `developer` with `{$PASSWORD_HASH}`. Security headers (nosniff, DENY framing, no-referrer, HSTS one year, Permissions-Policy) and the Server header removed. `/api/*` is proxied to `api:4000` with the Authorization header stripped. Everything else goes to `web:3000`. |
| `init-db.sql` | Runs on first Postgres start (mounted into compose): `CREATE EXTENSION IF NOT EXISTS vector`. |
| `vector-index.sql` | Optional. IVFFlat cosine index on `chunks.embedding` (lists = 100). Run by hand after the first successful embed. |

## Depends on
`compose.preview.yml`, `docker-compose.yml`, `apps/api/prisma/schema.prisma` (chunks table).

## Used by
Docker Compose service `gateway` (preview). `postgres` and `init-db.sql` apply only to local `docker-compose.yml`; the preview uses Neon.

## Contracts
Caddy must be the only published entry point. Do not weaken basic auth or header stripping.

## Last updated
2026-12-19: Neon is the preview database. 2026-12-19: Caddy adds HSTS, Permissions-Policy and removes Server.
