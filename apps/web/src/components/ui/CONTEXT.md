# CONTEXT: apps/web/src/components/ui

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Small presentational primitives shared by all panels. Styles come from classes in `app/globals.css`.

## Contents
| File | Export | Role |
|------|--------|------|
| `badge.tsx` | `Badge({tone, children, className, title})`, `statusTone(status)`, type `Tone` | Pill label. Tones: neutral, accent, good, warn, bad. `statusTone` maps repo status to a tone. |
| `stat.tsx` | `Stat({label, value, hint, onClick?})` | Card with a label, a large tabular number and an optional hint line. With `onClick` it renders as a `card-interactive` button. |
| `empty.tsx` | `Empty({title, children})` | Dashed box for empty states. |
| `skeleton.tsx` | `Skeleton({className})`, `PanelSkeleton({rows})` | Loading placeholders with `role="status"` on the panel variant. |

## Depends on
`lib/cn.ts` (badge only), `app/globals.css` classes `.badge`, `.tone-*`, `.card`, `.skeleton`.

## Used by
Every component under `apps/web/src/components/`.

## Contracts
- Keep props optional where a caller may omit them.
- Do not add colour beyond the tone set. See `docs/DESIGN.md`.

## Last updated
2026-12-19: created with the design system rewrite.
2026-12-19: `Stat` accepts `onClick`.
