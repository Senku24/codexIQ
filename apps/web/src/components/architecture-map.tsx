"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type GraphData, type Overview, type RouteInfo } from "@/lib/api";
import { LAYERS, LAYER_ORDER, layerOf, type Layer } from "@/lib/layers";
import { entryFiles, hubFiles } from "@/lib/graph-model";
import { Stat } from "./ui/stat";
import { Empty } from "./ui/empty";
import { PanelSkeleton } from "./ui/skeleton";
import { Badge } from "./ui/badge";
import { LayerGraph, autoLayout, type LGEdge } from "./layer-graph";
import type { Panel } from "./repo-browser";

export function ArchitectureMap({
  repoId,
  ready,
  onOpenFile,
  onShowPanel,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
  onShowPanel?: (panel: Panel) => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hoverLayer, setHoverLayer] = useState<Layer | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    Promise.all([api.getOverview(repoId), api.getGraph(repoId), api.getRoutes(repoId)])
      .then(([o, g, r]) => {
        if (cancelled) return;
        setOverview(o.overview);
        setGraph(g.graph);
        setRoutes(r.routes);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the architecture");
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  const layers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of graph?.nodes ?? []) {
      const l = layerOf(n.path);
      counts.set(l, (counts.get(l) ?? 0) + 1);
    }
    const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
    return LAYER_ORDER.filter((l) => counts.has(l)).map((l) => ({
      layer: l,
      count: counts.get(l) ?? 0,
      share: (counts.get(l) ?? 0) / total,
    }));
  }, [graph]);

  // Real map: the most connected files in the four main layers and the imports between them.
  const map = useMemo(() => {
    if (!graph) return null;
    const MAIN: Layer[] = ["ui", "http", "core", "data"];
    const degree = (n: GraphData["nodes"][number]) => (n.inDegree ?? 0) + (n.outDegree ?? 0);
    const perLayer = new Map<Layer, number>();
    const picks: GraphData["nodes"] = [];
    for (const n of [...graph.nodes].sort((a, b) => degree(b) - degree(a))) {
      const l = layerOf(n.path);
      if (!MAIN.includes(l) || degree(n) === 0 || picks.length >= 12) continue;
      if ((perLayer.get(l) ?? 0) >= 4) continue;
      perLayer.set(l, (perLayer.get(l) ?? 0) + 1);
      picks.push(n);
    }
    const ids = new Set(picks.map((n) => n.id));
    const edges: LGEdge[] = [];
    const seen = new Set<string>();
    for (const e of graph.edges) {
      const key = `${e.fromFileId}>${e.toFileId}`;
      if (ids.has(e.fromFileId) && ids.has(e.toFileId) && e.fromFileId !== e.toFileId && !seen.has(key)) {
        seen.add(key);
        edges.push([e.fromFileId, e.toFileId]);
      }
    }
    if (picks.length < 3 || edges.length === 0) return null;
    const short = (v: string, max: number) => (v.length > max ? `${v.slice(0, max - 1)}…` : v);
    const placed = autoLayout(
      picks.map((n) => {
        const parts = n.path.split("/");
        const dir = parts.slice(0, -1).join("/");
        return {
          id: n.id,
          path: n.path,
          layer: layerOf(n.path),
          label: short(parts[parts.length - 1], 16),
          sub: dir ? (dir.length > 16 ? `…${dir.slice(-15)}` : dir) : "(root)",
        };
      }),
    );
    return { ...placed, edges };
  }, [graph]);

  if (!ready) return <Empty title="The architecture map opens when indexing finishes." />;
  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!overview || !graph) return <PanelSkeleton rows={6} />;

  const entries = entryFiles(graph).slice(0, 8);
  const hubs = hubFiles(graph, 8);
  const withComponents = graph.nodes
    .filter((n) => (n.components?.length ?? 0) > 0)
    .sort((a, b) => (b.components?.length ?? 0) - (a.components?.length ?? 0));
  const kinds = Object.entries(overview.symbolsByKind).sort((a, b) => b[1] - a[1]);

  return (
    <div className="fade-in space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Files" value={overview.fileCount.toLocaleString()} onClick={onShowPanel && (() => onShowPanel("browse"))} />
        <Stat label="Symbols" value={overview.symbolCount.toLocaleString()} hint={kinds.slice(0, 3).map(([k, n]) => `${n} ${k}`).join(" · ")} onClick={onShowPanel && (() => onShowPanel("browse"))} />
        <Stat label="Internal imports" value={overview.edgeCount.toLocaleString()} hint="Resolved file to file" onClick={onShowPanel && (() => onShowPanel("dependencies"))} />
        <Stat label="Routes" value={routes.length.toLocaleString()} hint="Express-style declarations" onClick={onShowPanel && (() => onShowPanel("endpoints"))} />
      </div>

      {map && (
        <section aria-labelledby="map-heading" className="card card-pad space-y-4">
          <div>
            <h2 id="map-heading" className="font-semibold">Map</h2>
            <p className="text-sm text-muted">
              The most connected files, one column per layer. Hover to trace imports, click to pin, then open the file.
            </p>
          </div>
          <LayerGraph
            nodes={map.nodes}
            edges={map.edges}
            height={map.height}
            ariaLabel="Dependency map of the most connected files. Select a file to trace its imports."
            onOpen={onOpenFile}
            footnote={`Top ${map.nodes.length} files by imports in and out. The Dependencies tab shows all ${graph.nodes.length}.`}
          />
        </section>
      )}

      <section aria-labelledby="layers-heading" className="card card-pad space-y-5">
        <div>
          <h2 id="layers-heading" className="font-semibold">Layers</h2>
          <p className="text-sm text-muted">
            Files grouped by where they sit in the codebase. Inferred from paths, so treat it as orientation.
          </p>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden onPointerLeave={() => setHoverLayer(null)}>
          {layers.map((l) => (
            <div
              key={l.layer}
              onPointerEnter={() => setHoverLayer(l.layer)}
              style={{
                width: `${l.share * 100}%`,
                background: LAYERS[l.layer].color,
                opacity: hoverLayer && hoverLayer !== l.layer ? 0.3 : 1,
                transition: "opacity 0.15s ease",
              }}
            />
          ))}
        </div>
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {layers.map((l) => (
            <li
              key={l.layer}
              className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-[var(--surface-2)]"
              style={{ opacity: hoverLayer && hoverLayer !== l.layer ? 0.45 : 1 }}
              onPointerEnter={() => setHoverLayer(l.layer)}
              onPointerLeave={() => setHoverLayer(null)}
            >
              <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: LAYERS[l.layer].color }} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{LAYERS[l.layer].label}</span>
                  <span className="tabular-nums text-muted">{l.count}</span>
                </p>
                <p className="text-xs text-faint">{LAYERS[l.layer].hint}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="entry-heading" className="card card-pad space-y-4">
          <div>
            <h2 id="entry-heading" className="font-semibold">Entry points</h2>
            <p className="text-sm text-muted">Files that start a chain of imports. Nothing imports them.</p>
          </div>
          <FileList files={entries.map((n) => ({ path: n.path, meta: `imports ${n.outDegree ?? 0}` }))} onOpen={onOpenFile} empty="No entry points found." />
        </section>
        <section aria-labelledby="hub-heading" className="card card-pad space-y-4">
          <div>
            <h2 id="hub-heading" className="font-semibold">Hub files</h2>
            <p className="text-sm text-muted">Imported most often. A change here reaches the most code.</p>
          </div>
          <FileList files={hubs.map((n) => ({ path: n.path, meta: `${n.inDegree ?? 0}`, share: (n.inDegree ?? 0) / Math.max(1, hubs[0]?.inDegree ?? 1) }))} onOpen={onOpenFile} empty="No shared modules found." />
        </section>
      </div>

      <section aria-labelledby="components-heading" className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] px-5 py-4">
          <div>
            <h2 id="components-heading" className="font-semibold">Components</h2>
            <p className="text-sm text-muted">React components declared in each file. Select one to open it at its line.</p>
          </div>
          <span className="text-xs text-muted tabular-nums">{withComponents.length} files</span>
        </div>
        {withComponents.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">No React components were detected.</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[var(--surface)] text-xs text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">File</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Components</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {withComponents.slice(0, 80).map((n) => (
                  <tr key={n.id}>
                    <td className="px-5 py-2.5 align-top">
                      <button type="button" className="mono text-xs text-ink-2 hover:text-ink" onClick={() => onOpenFile(n.path)}>
                        {n.path}
                      </button>
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {n.components?.map((c) => (
                          <button key={`${c.name}-${c.startLine}`} type="button" className="badge hover:text-ink" onClick={() => onOpenFile(n.path, c.startLine)}>
                            {c.name} <span className="text-faint">L{c.startLine}</span>
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function FileList({
  files,
  onOpen,
  empty,
}: {
  files: { path: string; meta: string; share?: number }[];
  onOpen: (path: string) => void;
  empty: string;
}) {
  if (files.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-[var(--line)]">
      {files.map((f) => (
        <li key={f.path} className="flex items-center justify-between gap-3 py-2">
          <button type="button" className="mono min-w-0 truncate text-left text-xs text-ink-2 hover:text-ink" onClick={() => onOpen(f.path)}>
            {f.path}
          </button>
          {f.share != null ? (
            <span className="flex shrink-0 items-center gap-3">
              <span className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
                <span className="bar-grow block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.max(6, f.share * 100)}%` }} />
              </span>
              <span className="w-20 text-right text-xs tabular-nums text-muted">{f.meta} importers</span>
            </span>
          ) : (
            <Badge>{f.meta}</Badge>
          )}
        </li>
      ))}
    </ul>
  );
}
