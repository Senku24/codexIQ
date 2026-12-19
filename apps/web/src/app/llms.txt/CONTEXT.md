# CONTEXT: apps/web/src/app/llms.txt

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Serves `/llms.txt`, a plain-text summary for AI assistants and answer engines.

## Contents
| File | Export | Role |
|------|--------|------|
| `route.ts` | `GET()` | Returns `text/plain` built from `lib/site.ts` (name, description, base URL). Cached for one hour. |

## Depends on
`lib/site.ts`.

## Used by
Crawlers and AI assistants. Linked from nothing in the UI.

## Contracts
- Facts in the body must match the product. Update when scope changes (for example, new languages or a GitHub App).

## Last updated
2026-12-19: created for AEO.
