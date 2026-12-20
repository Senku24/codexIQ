# CONTEXT: apps/api/prisma

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Prisma schema for Postgres with the pgvector extension.

## Contents
| Path | Role |
|------|------|
| `schema.prisma` | Generator `prisma-client-js` (preview feature `postgresqlExtensions`). Datasource `postgresql` from `DATABASE_URL`, extension `vector`. Enums: `RepoStatus` (pending, indexing, ready, failed), `JobPhase` (cloning, walking, parsing, embedding, done, failed), `SymbolKind`, `ImportOutcome` (started, succeeded, failed). Models: `User` (GitHub id and login), `ImportEvent` (import quota ledger, keyed by hashed GitHub id), `UsageDay` (AI calls per user per UTC day), `Repo` (now with nullable `ownerId` and `expiresAt`), `Job`, `File`, `Symbol`, `Edge`, `Route`, `Chunk` (1024-dim embedding), `Chat`, `Message`. |
| `migrations/` | Ordered SQL migrations. See `migrations/CONTEXT.md`. |

## Depends on
Postgres with the vector extension.

## Used by
`apps/api/src/lib/prisma.ts` (client), every module that queries data, `infra/vector-index.sql` (index on `chunks`), Dockerfile (`db:generate`), CI.

## Contracts
- Schema changes need a new migration folder. Do not edit applied migrations.
- Table and column names are snake_case through `@map`. Keep them stable: raw SQL in `hybrid.ts` depends on them.
- Chunk embedding dimension is fixed at 1024 (`EMBEDDING_DIMS`).

## Last updated
2026-12-21: added User, ImportEvent, UsageDay, Repo.ownerId and Repo.expiresAt (v3).
2026-12-19: initial map.
