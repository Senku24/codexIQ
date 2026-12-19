# CONTEXT: apps/web/src/app/repos

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Groups repo-scoped routes.

## Contents
| Path | Role |
|------|------|
| `[id]/` | Single dynamic segment `[id]`. See `[id]/CONTEXT.md`. |

## Depends on
`[id]/page.tsx`.

## Used by
Next.js router.

## Contracts
URL shape `/repos/:id` matches API `GET /repos/:id`.

## Last updated
2026-12-19: initial map.
