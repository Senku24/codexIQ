# CONTEXT: apps

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Container for the two npm workspaces (declared as `apps/*` in the root `package.json`).

## Contents
| Path | Role |
|------|------|
| `api/` | `@codexiq/api`: Express API, indexer, Prisma schema, RAG chat, analysis. See `api/CONTEXT.md`. |
| `web/` | `@codexiq/web`: Next.js 15 UI. See `web/CONTEXT.md`. |

## Depends on
Root `package.json` workspaces.

## Used by
Root scripts (`dev`, `build`, `db:generate`), Dockerfile, compose files, tests (which import from `apps/api/src` and `apps/web/src/lib`).

## Contracts
Each app keeps its own `package.json` and `tsconfig.json`. Shared code is not yet extracted; the test suite imports across apps.

## Last updated
2026-12-19: initial map.
