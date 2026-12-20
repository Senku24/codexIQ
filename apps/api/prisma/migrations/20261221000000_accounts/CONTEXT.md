# CONTEXT: apps/api/prisma/migrations/20261221000000_accounts

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
v3 accounts migration. Additive and forward-only: safe to apply to a database that holds v2 data.

## Contents
| Path | Role |
|------|------|
| `migration.sql` | Adds enum `ImportOutcome`; tables `users`, `import_events`, `usage_days`; columns `repos.owner_id` (nullable, FK to `users`, cascade) and `repos.expires_at`; unique `(owner_id, github_url)`; indexes on `owner_id`, `expires_at`, `(subject, created_at)`, `day`. |

## Contracts
- Repos created before this migration keep `owner_id` NULL. The API never serves them and the purge deletes them.
- `import_events` and `usage_days` have no foreign key. They are keyed by `subject`, a SHA-256 of the GitHub id, so deleting a repo or an account does not refund quota.

## Last updated
2026-12-21: created for v3.
