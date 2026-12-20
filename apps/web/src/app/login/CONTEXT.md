# CONTEXT: apps/web/src/app/login

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Sign-in page.

## Contents
| File | Role |
|------|------|
| `page.tsx` | Server component. Shows "Continue with GitHub" (a server action calling `signIn("github", { redirectTo })`). Already signed in: redirects to `callbackUrl`. `callbackUrl` passes through `safeCallback` (same-site paths only). Not configured: shows a notice. |

## Depends on
`src/auth.ts`, `lib/auth-env.ts`, `lib/viewer.ts`.

## Used by
`middleware.ts` (redirect target, `pages.signIn` in `auth.config.ts`).

## Last updated
2026-12-21: created for v3.
