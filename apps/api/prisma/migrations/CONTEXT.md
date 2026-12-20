# CONTEXT: apps/api/prisma/migrations

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Versioned database migrations applied with `prisma migrate deploy`.

## Contents
| Path | Role |
|------|------|
| `migration_lock.toml` | Locks provider to `postgresql`. Do not edit by hand. |
| `20261219000000_initial/` | Initial schema. See its `CONTEXT.md`. |
| `20261221000000_accounts/` | v3: users, ownership, quota ledger, usage counters, retention column. See its `CONTEXT.md`. |

## Depends on
`apps/api/prisma/schema.prisma`.

## Used by
Docker `api` command, CI step `prisma migrate deploy`, `npm run db:migrate`.

## Contracts
Migrations are append-only. New folder per change, named `YYYYMMDDHHMMSS_name`. The initial migration assumes an empty database (see docs/DEPLOY.md).

## Last updated
2026-12-21: added the accounts migration.
2026-12-19: initial map.
