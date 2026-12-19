# Design system

Decision date: 2026-12-19. Recorded so later sessions do not re-ask.

## Choice

- The product keeps its own dark palette. Tokens live in `apps/web/src/app/globals.css` (`:root`).
- Base is near-black with a green tint: `--bg #0a0b09`, `--surface #161912`, `--surface-2 #1c2016`, `--surface-3 #262b1f`, hairlines `rgba(255,255,255,.11)` and `.18`, ink `#eef1ea`. Cards are opaque; the lighter surface keeps them from reading as see-through against the grain.
- One accent: lime (`--accent #59c837`, `--accent-ink #9bde87` for text, `--accent-fg #0c1c08` on solid fills). Layer colours are data encodings, not decoration and avoid the accent hue.
- ui-sdk reads our tokens through the `--ui-*` mapping in `:root`.
- Logo: lime tile with a dark "C" arc and three nodes (`components/brand-mark.tsx`, `app/icon.svg`).
- Good, warn and bad colours appear only on status values.
- Rules come from the kshv-taste guidance. Summary below.

## Rules in force

- Plain base background. No gradient, grid, dots, orbs or glow behind content. One exception, requested by the product owner: a film grain (`body::after`, fixed, `pointer-events: none`, opacity 0.12). It adds texture only, no tint. Keep it under 0.15 or text turns muddy.
- No coloured glow or halo on cards or controls. Emphasis uses a hairline ring or one coloured element.
- No eyebrow labels, icon tiles, accent left borders, "Learn more" links or emoji-style icons.
- Colour only on status, one accent and layer encodings. Body text is neutral ink.
- One primary button per view (`.btn-primary`). Other actions are `.btn-ghost` or `.btn-quiet`.
- Numbers that change should use `tabular-nums`. Digit animation is not built yet.
- Motion is short and eased (`--ease-out`). Reduced motion turns it off.
- Copy is outcome first, sentence case, no exclamation marks, no em dashes.
- Empty, loading, error and disabled states must exist for each panel.

## Classes

| Class | Use |
|-------|-----|
| `.card`, `.card-interactive` | Surface. The interactive one turns its border accent on hover and focus within. |
| `.hero-field` | Pill input container with accent border on focus within. |
| `.nav-pill` | Top bar anchor links. |
| `.nav-item` | Workspace sidebar item with icon. Current item gets `aria-current`. |
| `.chip` | Toggle chip (ui-sdk `Toggle`). |
| `.bar-grow`, `.edge-flow` | Landing motion helpers. Reduced motion disables them. |

## Components

| Path | Use |
|------|-----|
| `components/ui/badge.tsx` | Status and tone labels |
| `components/ui/stat.tsx` | Number card |
| `components/ui/empty.tsx` | Empty state |
| `components/ui/skeleton.tsx` | Loading placeholders |

## Visualisation

- Layers (`lib/layers.ts`): HTTP, UI, core, data, tests, docs, config, other. Inferred from paths.
- Maps: architecture (`architecture-map.tsx`), folder structure (`folder-map.tsx`), dependency graph (`dependency-graph.tsx`), endpoint flows (`api-explorer.tsx`).
- All views use existing API endpoints. No new tables.

## Open items

- Digit roll on changing counters.
- Keyboard map navigation in the dependency graph beyond React Flow defaults.
- Dark-only. A light theme is not planned.
