# CONTEXT: .github

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
GitHub configuration for this repository. Holds CI only.

## Contents
| Path | Role |
|------|------|
| `workflows/` | GitHub Actions workflows. See `workflows/CONTEXT.md`. |

## Depends on
Nothing in the app code. Workflow runs `npm ci`, Prisma, tests, build, and compose config checks.

## Used by
GitHub Actions on every push and pull request.

## Contracts
Workflows must stay green on `main`. Do not add secrets to workflow files.

## Last updated
2026-12-19: initial map; iOS folder removed from repo.
