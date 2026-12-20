# CONTEXT: apps/web/src/app/api/auth

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Auth.js endpoints for GitHub sign-in.

## Contents
| Path | Role |
|------|------|
| `[...nextauth]/route.ts` | Exports `GET` and `POST` from `handlers` in `src/auth.ts` (sign-in redirect, OAuth callback `/api/auth/callback/github`, session, sign-out). Public in `middleware.ts`. |

## Depends on
`AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`.

## Last updated
2026-12-21: created for v3.
