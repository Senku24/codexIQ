# CONTEXT: apps/web/src/app/privacy

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Public page stating what is stored, for how long and what is sent to AI providers.

## Contents
| File | Role |
|------|------|
| `page.tsx` | Static copy: account data (GitHub id and username only), imported repositories (deleted 24 h after indexing, or sooner by the user), AI disclosure, limits. |

## Contracts
Keep it in step with `docs/DEPLOY.md` and `RETENTION_HOURS`. If retention or stored fields change, change this text in the same change.

## Last updated
2026-12-21: created for v3.
