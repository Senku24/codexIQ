# CONTEXT: docs

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Human-facing planning and operations documents.

## Contents
| File | Role |
|------|------|
| `MVP-SCOPE.md` | Scope cut from the PRD, what is deferred, milestones M0 to M5, caps, and the platform roadmap (web now, VS Code and Cursor extensions next). |
| `ASSESSMENT.md` | Engineering review: findings, preview behaviour, known limits, release priorities P0 to P2, pilot plan. |
| `DEPLOY.md` | Runbook: local checkout, one-host preview with Caddy and basic auth, AI provider setup and disclosure, backups, upgrades, and the Vercel plus Render deployment (variables, steps, operations). |
| `V3-PLAN.md` | Plan for v3 (implemented on branch `v3`): GitHub sign-in, per-user ownership, one import per day, 24 h auto-delete with user notice, AI-key protection, rollout steps and verification. |
| `DESIGN.md` | Design system decision and rules (dark palette, one accent, no glow or gradient). Read before any UI change. |

## Depends on
Describes `apps/`, `infra/`, `compose.preview.yml`, `docker-compose.yml`.

## Used by
Linked from README.md and AGENTS.md.

## Contracts
When behaviour changes, update the matching doc in the same change. `DEPLOY.md` must list every env var that sends data to a provider.

## Last updated
2026-12-21: DEPLOY.md covers sign-in, per-user limits, retention and AI-key protection.
2026-12-21: V3-PLAN.md added (plan only, no code change).
2026-12-20: DEPLOY.md gained the Vercel and Render section.
2026-12-19: DESIGN.md added. DEPLOY.md gained readiness, rate limit and env notes.
