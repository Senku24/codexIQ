# CONTEXT: apps/web/src/app/repos/[id]

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Repository workspace page.

## Contents
| File | Export | Role |
|------|--------|------|
| `page.tsx` | `generateMetadata`, `RepoPage` | Loads the repo with `api.getRepo` (404 on failure). Metadata is `noindex`. Renders `RepoBrowser` full width; the back link and repo header live inside `RepoBrowser`. |

## Depends on
`lib/api.ts`, `components/repo-browser.tsx`.

## Used by
Next.js routing. Linked from the home page repository list.

## Contracts
- The page is private. It must stay `noindex` and is disallowed in `robots.ts`.

## Last updated
2026-12-19: redesign. Removed the gradient title and the old nav link.
2026-12-19: back link and header moved into `RepoBrowser`.
