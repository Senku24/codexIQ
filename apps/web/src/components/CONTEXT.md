# CONTEXT: apps/web/src/components

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Every UI widget. The workspace (`repo-browser.tsx`) switches between panels. Visual language is in `docs/DESIGN.md`.

## Contents
| File | Export | Role |
|------|--------|------|
| `delete-repo-button.tsx` | `DeleteRepoButton({repoId, disabled?, compact?})` | Client. Two-step delete. Calls `api.deleteRepo`, then routes home (compact mode, an icon button on the home repo cards, refreshes in place). Disabled while indexing. |
| `layer-graph.tsx` | `LayerGraph({nodes, edges, height, ariaLabel, footnote?, onOpen?})`, `autoLayout(nodes)`, `NODE_W`, `NODE_H`, types `LGNode`, `LGEdge` | Client. Reusable interactive layered graph (SVG). Hover or focus traces imports and importers; click pins; layer `Toggle` chips dim layers; same-column edges are straight links, backward edges leave from the left side. With `onOpen`, a pinned node shows an "Open file" button. `autoLayout` places nodes one column per layer (ui, http, core, data) and returns the viewBox height. Marker ids use `useId`, so several graphs can share a page. |
| `landing-hero-graph.tsx` | `LandingHeroGraph({footnote?})` | Client. The sample graph (10 files, 11 edges, hand-placed) built on `LayerGraph`. Used in the home hero and on the indexing screen. Sample data only, labelled as such. |
| `landing-explorer.tsx` | `LandingExplorer()` | Client. ui-sdk vertical `Tabs` with six sample views: Architecture, Folder structure, Change impact, Endpoint flows, Cited chat, Review aids. Each is interactive and labelled "Sample output". |
| `landing-steps.tsx` | `LandingSteps()` | Client. ui-sdk `Tabs` for the four import steps (Clone, Parse, Index, Explore). |
| `landing-faq.tsx` | `LandingFaq({items})` | Client. ui-sdk `Accordion`. `page.tsx` passes the same array to the FAQPage JSON-LD. |
| `expiry-notice.tsx` | `ExpiryNotice({expiresAt})` | Client banner on the repo page: "deleted automatically in 17 h 40 m" (updates every 30 s). |
| `sign-in-button.tsx` | `SignInButton({children, className?, redirectTo?})` | Server component. A form with a server action that calls `signIn("github")`, so one click goes straight to GitHub. Used by the header and the landing hero. Sign-in not configured: renders a link to `/login` instead. |
| `user-menu.tsx` | `UserMenu({login})` | Server component. Header menu (`<details>`): avatar, sign out, `DeleteAccountButton`. |
| `delete-account-button.tsx` | `DeleteAccountButton()` | Client two-step "Delete all my data" (`DELETE /me`, then sign out). |
| `import-form.tsx` | `ImportForm({quota?, retentionHours?})` | Client hero pill form (`.hero-field`). Example chips fill the URL. Calls `api.importRepo(url)`, then routes to `/repos/:id`. Shows API errors inline. |
| `job-progress.tsx` | `JobProgress({repoId, initialRepo, onStatus})` | Props `{repoId, initialRepo, onStatus}`. Polls repo and job every 2 s until a terminal status is seen (whatever the status at page load) and calls `onStatus` after every poll. In progress it shows a five-node pipeline (Clone, Walk files, Parse, Index, Ready; done nodes are filled, the active connector flows), the phase title and text, a large percentage, a progress bar and elapsed time. Failed shows the reason and an "Import it again" link. Ready shows a summary strip with the commit link. |
| `repo-browser.tsx` | `RepoBrowser({repo})`, type `Panel` | Workspace shell. Header band: back link to `/#repos`, repo name, status badge, GitHub link. Left nav (icons from `icons.tsx`): Understand (Architecture, User flow, Structure, Dependencies, Endpoints), Source (Browse files, README draft). Ask and Check live in `action-dock.tsx`. Panel id is kept in the URL hash. While status is pending or indexing it shows the indexing screen (pipeline card, a "Ready when indexing finishes" list and the sample `LandingHeroGraph`) instead of the workspace; failed shows only the failure card; the nav and panels mount only when ready. Each panel gets a title and one-line description from `NAV`. Calls `warmRepo` once ready. Only one floating window is active at a time; the others are parked as dock chips. Windows mount on first open and stay mounted. |
| `flow-map.tsx` | `FlowMap({repoId, ready, onOpenFile, onShowDependencies})` | User flow tab. Two views switched by ui-sdk `SegmentedControl` (starts on layers and imports when the repo has no Next.js pages): pages and navigation (from `/flows`), and layers and imports (from `/graph`, aggregated per layer). Read-only graph with fixed columns. Clicking a page opens its file. |
| `action-dock.tsx` | `ActionDock({disabled, onOpen, minimized, onRestore})`, type `OverlayId` | Bottom-right Ask and Check buttons, each a ui-sdk `Menu` with controlled `open`. Hover opens; a click pins the menu open. Items: Chat, Search; Reports, Dead code. Minimized windows show as restore chips to the left of the buttons. Closes on Escape, outside click, or an item pick. |
| `floating-window.tsx` | `FloatingWindow({title, open, onMinimize, onClose, children})`, const `DOCK_RESERVE` (176 px) | Draggable, resizable window. Drag the header; drag any edge or corner to resize (min 320×240). Clamped to the viewport and kept clear of the dock strip at the bottom. Header Minimize and Close buttons have ui-sdk `Tooltip`s. Escape minimizes. Children stay mounted while hidden (`display: none`). Replaces `side-overlay.tsx`, which was removed. |
| `icons.tsx` | `ChatIcon`, `SearchIcon`, `ShieldIcon`, `TrashIcon`, `MinimizeIcon`, `CloseIcon`, `ExpandIcon`, `ChevronIcon`, `LayersIcon`, `RouteIcon`, `GridIcon`, `GraphIcon`, `PlugIcon`, `FolderIcon`, `FileTextIcon`, `ArrowLeftIcon`, `ExternalIcon` | Stroked 18px icons for the dock, windows, workspace nav and header. Decorative (`aria-hidden`). |
| `brand-mark.tsx` | `BrandMark({size, className})` | The CodexIQ mark (lime tile, dark "C" arc with three nodes), same geometry as `app/icon.svg`. Used in the header and footer. |
| `architecture-map.tsx` | `ArchitectureMap({repoId, ready, onOpenFile})` | Props `{repoId, ready, onOpenFile, onShowPanel?}`. Stat cards (clickable when `onShowPanel` is given: files and symbols open Browse, imports open Dependencies, routes open Endpoints), a real `LayerGraph` map of the 12 most connected files in the ui, http, core and data layers (max 4 per layer; hidden when fewer than 3 files or no edges between them), layer distribution bar with hover highlight shared between bar and rows, entry points, hub files with importer bars, and components per file. Uses `getOverview`, `getGraph`, `getRoutes`. |
| `folder-map.tsx` | `FolderMap({files, ready, onOpenFile})` | Squarified treemap of top-level folders (`lib/treemap.ts`). Tiles never overlap. Area is file count, colour is dominant layer. Selecting a folder lists its files. Built from `files` only. |
| `dependency-graph.tsx` | `DependencyGraph({repoId, ready, onOpenFile})` | React Flow view (custom node type `module`; do not name it `group`, which is a built-in type with its own styling) with one node per group (by layer, or by top-level folder, max 10). Expanding a group grows its own card to show a scrollable file list (max 300 rendered), so nodes never overlap. Positions stack per column using real heights. Edges connect groups and carry import counts. Controls: ui-sdk `SegmentedControl` (group by), `Toggle` chips (layers), `Input` filter, `Button` (expand and collapse). Side panel sections use ui-sdk `Collapsible`. Selecting a group shows its connections and most-imported files. Selecting a file shows importers, imports and affected count via `impact()`. |
| `api-explorer.tsx` | `ApiExplorer({repoId, ready, onOpenFile})` | Endpoint cards with method filter and search. The first card starts expanded. Each card expands to a two-level flow from the handler file through its imports (`flowFrom`). |
| `repo-chat.tsx` | `RepoChat({repoId, ready, onOpenFile})` | Chat with cited answers. Calls `api.chat`, `api.listChats`. Citation chips open the file at that line. Shows "Retrieval only" when no LLM key is set. |
| `repo-search.tsx` | `RepoSearch({repoId, onOpenFile})` | Search form. Calls `api.search`. Shows the mode and provider. |
| `file-tree.tsx` | `FileTree({files, selectedPath, onSelect, className})` | Keyboard-operable tree (`role="tree"`). Folders collapse; top level opens by default. |
| `code-viewer.tsx` | `CodeViewer({line, content, language, path, className})` | Shiki output (`lib/highlight.ts`). Scrolls to and highlights the requested line. |
| `review.tsx` | `Review({files, onOpenFile})` | Loads a SARIF file in the browser (5 MB limit), matches findings to indexed files, lists large files (10+ symbols). Nothing is uploaded. |
| `dead-code-panel.tsx` | `DeadCodePanel({repoId, ready, onOpenFile})` | Stats and candidate lists (files, exports) with reason and confidence. Labelled as candidates. |
| `docs-panel.tsx` | `DocsPanel({repoId, ready})` | Generates the README draft. Optional AI polish (sends the draft to the chat provider). Copy and download. |
| `ui/` | see `ui/CONTEXT.md` | Shared primitives. |

## Depends on
`lib/api.ts`, `lib/cn.ts`, `lib/highlight.ts`, `lib/review.ts`, `lib/format.ts`, `lib/layers.ts`, `lib/graph-model.ts`, `lib/treemap.ts`, `@xyflow/react`, `shiki`, `next/navigation`, `@ui-sdk/react` (`accordion`, `button`, `collapsible`, `field`, `input`, `menu`, `segmented-control`, `tabs`, `toggle`, `tooltip`), `next/link`.

## Used by
`app/page.tsx` (ImportForm, LandingHeroGraph, LandingExplorer, LandingSteps, LandingFaq), `app/repos/[id]/page.tsx` (RepoBrowser), `repo-browser.tsx` (all panels).

## Contracts
- Prop names follow `lib/api.ts` types. A change there must be applied here.
- `onOpenFile(path, line?)` is the only way a panel asks the browser to open a file.
- Copy that names env vars must match `.env.example`.

## Last updated
2026-12-21: added `sign-in-button.tsx` (direct GitHub redirect, no intermediate page).
2026-12-21: v3. Added `expiry-notice`, `user-menu`, `delete-account-button`; `ImportForm` shows quota and retention.
2026-12-19: rewrite. Removed `repo-overview.tsx` (replaced by `architecture-map.tsx`). Added the visualisation views and `ui/`.
2026-12-19: ui-sdk setup. Added `@ui-sdk/react` and `@ui-sdk/core`. The dock uses ui-sdk `Menu`. The dependency graph and flow view use ui-sdk controls. Replaced `side-overlay.tsx` with `floating-window.tsx` (draggable and resizable, one active at a time). Rebuilt the dependency graph so one node per group expands in place, which fixes overlapping cards.
2026-12-19: rebuilt the dependency graph as grouped, expandable cards. Replaced the folder map with a non-overlapping treemap. Added the User flow tab, the bottom-right action dock and side overlays (Ask and Check moved out of the sidebar), icons and the brand mark.
2026-12-19: palette and landing redesign. Removed `hero-diagram.tsx`. Added the four `landing-*` components, workspace header band and icon nav, new brand mark. The dependency graph refits when cards expand and its toolbar is two rows. Dock pills no longer use `aria-label` on a button whose only element child is an svg (ui-sdk sized them as icon-only squares).
2026-12-19: workspace and indexing redesign. Added `layer-graph.tsx` (shared by the home hero, the indexing screen and the architecture map). `JobProgress` is now a visual pipeline and reports status through `onStatus`. `RepoBrowser` shows an indexing screen until ready. Cards use lighter surfaces (see `docs/DESIGN.md`). `Stat` can be a button.
2026-12-20: added `DeleteRepoButton`.
