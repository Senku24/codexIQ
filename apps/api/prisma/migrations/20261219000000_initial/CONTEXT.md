# CONTEXT: apps/api/prisma/migrations/20261219000000_initial

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Creates the full initial schema on an empty database.

## Contents
| Path | Role |
|------|------|
| `migration.sql` | About 170 lines. Creates tables `repos`, `jobs`, `files`, `symbols`, `edges`, `routes`, `chunks`, `chats`, `messages`, with enums, foreign keys and indexes. |

## Depends on
Postgres with the vector extension (created by `infra/init-db.sql`).

## Used by
`prisma migrate deploy`.

## Contracts
Never edit after it has been applied anywhere. Create a new migration for changes.

## Last updated
2026-12-19: initial map.
