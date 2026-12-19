"use client";

import { memo, useEffect, useMemo, useState } from "react";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { api, type GraphData } from "@/lib/api";
import { LAYERS, LAYER_ORDER, layerOf, type Layer } from "@/lib/layers";
import { Empty } from "./ui/empty";
import { PanelSkeleton } from "./ui/skeleton";

type FlowData = {
  pages: { id: string; route: string; filePath: string; kind: "page" | "api" }[];
  links: { from: string; to: string; via: string }[];
};

const VIA_COLOR: Record<string, string> = {
  link: "#6ea8fe",
  navigate: "#9bde87",
  redirect: "#e9b872",
  nav: "#5fd0c0",
};

const COL = 280;
const ROW = 96;

type PageData = { route: string; file: string; kind: "page" | "api"; inbound: number; outbound: number };
type LayerData = { label: string; color: string; count: number; hint: string };

const PageCard = memo(function PageCard({ data }: NodeProps<Node<PageData, "page">>) {
  return (
    <div className="w-[220px] rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface-2)] px-3.5 py-2.5 text-left">
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <p className="mono truncate text-sm font-medium text-ink" title={data.route}>{data.route}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted" title={data.file}>{data.file}</p>
      <p className="mt-1 text-[11px] text-faint tabular-nums">{data.outbound} out · {data.inbound} in</p>
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />
    </div>
  );
});

const LayerCard = memo(function LayerCard({ data }: NodeProps<Node<LayerData, "layer">>) {
  return (
    <div className="w-[230px] rounded-[12px] border bg-[var(--surface-2)] px-4 py-3" style={{ borderColor: `${data.color}88` }}>
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: data.color }} aria-hidden />
        <p className="text-sm font-semibold">{data.label}</p>
      </div>
      <p className="mt-1 text-xs text-muted tabular-nums">{data.count} files</p>
      <p className="mt-0.5 text-[11px] text-faint">{data.hint}</p>
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />
    </div>
  );
});

const NODE_TYPES = { page: PageCard, layer: LayerCard };

export function FlowMap({
  repoId,
  ready,
  onOpenFile,
  onShowDependencies,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
  onShowDependencies: () => void;
}) {
  const [view, setView] = useState<"user" | "system">("user");
  const [flows, setFlows] = useState<FlowData | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    Promise.all([api.getFlows(repoId), api.getGraph(repoId)])
      .then(([f, g]) => {
        if (!active) return;
        setFlows(f);
        setGraph(g.graph);
        // Repos without Next.js pages have nothing to show in the page view, so open the layer view.
        if (!f.pages.some((p) => p.kind === "page")) setView("system");
      })
      .catch(() => active && setError("Could not load the flow. Reopen this tab to retry."));
    return () => {
      active = false;
    };
  }, [repoId, ready]);

  const userFlow = useMemo(() => {
    if (!flows) return null;
    const pages = flows.pages.filter((p) => p.kind === "page");
    const inbound = new Map<string, number>();
    const outbound = new Map<string, number>();
    for (const l of flows.links) {
      outbound.set(l.from, (outbound.get(l.from) ?? 0) + 1);
      inbound.set(l.to, (inbound.get(l.to) ?? 0) + 1);
    }
    // Columns: distance from the home page (or the first page), so the flow reads left to right.
    const root = pages.find((p) => p.route === "/") ?? pages[0];
    const column = new Map<string, number>();
    if (root) {
      column.set(root.id, 0);
      const queue = [root.id];
      for (let i = 0; i < queue.length; i++) {
        for (const l of flows.links) {
          if (l.from !== queue[i] || column.has(l.to)) continue;
          column.set(l.to, (column.get(queue[i]) ?? 0) + 1);
          queue.push(l.to);
        }
      }
    }
    const last = Math.max(0, ...column.values());
    const rows = new Map<number, number>();
    const nodes: Node[] = pages.map((p) => {
      const c = column.get(p.id) ?? last + 1;
      const r = rows.get(c) ?? 0;
      rows.set(c, r + 1);
      return {
        id: p.id,
        type: "page",
        position: { x: c * COL, y: r * ROW },
        data: { route: p.route, file: p.filePath, kind: p.kind, inbound: inbound.get(p.id) ?? 0, outbound: outbound.get(p.id) ?? 0 } satisfies PageData,
      };
    });
    const edges: Edge[] = flows.links
      .filter((l) => pages.some((p) => p.id === l.from) && pages.some((p) => p.id === l.to))
      .map((l, i) => ({
        id: `${l.from}->${l.to}-${i}`,
        source: l.from,
        target: l.to,
        label: l.via === "nav" ? "shared nav" : l.via,
        labelStyle: { fill: "#b9bdcc", fontSize: 11 },
        labelBgStyle: { fill: "#11130f", fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: { type: MarkerType.ArrowClosed, color: VIA_COLOR[l.via] ?? "#8d93a6", width: 14, height: 14 },
        style: { stroke: VIA_COLOR[l.via] ?? "#8d93a6", strokeWidth: 1.6 },
      }));
    return { nodes, edges, pageCount: pages.length, apiCount: flows.pages.length - pages.length };
  }, [flows]);

  const systemFlow = useMemo(() => {
    if (!graph) return null;
    const counts = new Map<Layer, number>();
    for (const n of graph.nodes) {
      const l = layerOf(n.path);
      counts.set(l, (counts.get(l) ?? 0) + 1);
    }
    // Fixed reading order: interface on the left, persistence on the right, the rest below.
    const place: Record<Layer, { x: number; y: number }> = {
      ui: { x: 0, y: 0 },
      http: { x: 1, y: 0 },
      core: { x: 2, y: 0 },
      data: { x: 3, y: 0 },
      config: { x: 1, y: 1 },
      tests: { x: 2, y: 1 },
      docs: { x: 3, y: 1 },
      other: { x: 0, y: 1 },
    };
    const layerById = new Map(graph.nodes.map((n) => [n.id, layerOf(n.path)]));
    const pairs = new Map<string, number>();
    for (const e of graph.edges) {
      const a = layerById.get(e.fromFileId) ?? "other";
      const b = layerById.get(e.toFileId) ?? "other";
      if (a === b) continue;
      const k = `${a}\u0001${b}`;
      pairs.set(k, (pairs.get(k) ?? 0) + 1);
    }
    const nodes: Node[] = LAYER_ORDER.filter((l) => counts.has(l)).map((l) => ({
      id: l,
      type: "layer",
      position: { x: place[l].x * 290, y: place[l].y * 170 },
      data: { label: LAYERS[l].label, color: LAYERS[l].color, count: counts.get(l) ?? 0, hint: LAYERS[l].hint } satisfies LayerData,
    }));
    const edges: Edge[] = [...pairs.entries()].map(([k, n]) => {
      const [a, b] = k.split("\u0001");
      return {
        id: k,
        source: a,
        target: b,
        label: `${n} ${n === 1 ? "import" : "imports"}`,
        labelStyle: { fill: "#b9bdcc", fontSize: 11 },
        labelBgStyle: { fill: "#11130f", fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(255,255,255,0.35)", width: 14, height: 14 },
        style: { stroke: "rgba(255,255,255,0.22)", strokeWidth: Math.min(1 + Math.log2(n + 1), 4) },
      };
    });
    return { nodes, edges };
  }, [graph]);

  if (!ready) return <Empty title="The user flow opens when indexing finishes." />;
  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!flows || !graph || !userFlow || !systemFlow) return <PanelSkeleton rows={5} />;

  const current = view === "user" ? userFlow : systemFlow;
  const empty = current.nodes.length === 0;

  return (
    <div className="fade-in space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          aria-label="Flow view"
          value={view}
          onValueChange={(next) => {
            if (next === "user" || next === "system") setView(next);
          }}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="user">Pages and navigation</SegmentedControlItem>
          <SegmentedControlItem value="system">Layers and imports</SegmentedControlItem>
        </SegmentedControl>
        <p className="text-xs text-muted tabular-nums">
          {view === "user"
            ? `${userFlow.pageCount} pages · ${userFlow.edges.length} links${userFlow.apiCount ? ` · ${userFlow.apiCount} API routes not shown` : ""}`
            : `${systemFlow.nodes.length} layers · ${systemFlow.edges.length} connections`}
        </p>
      </div>

      <p className="max-w-3xl text-sm text-muted">
        {view === "user"
          ? "Pages found in the app router, with links between them taken from the source (href, router.push, redirect). Links in a layout apply to every page. Read left to right from the home page."
          : "Every file grouped by layer. Arrows show how many imports cross from one layer to another. Select Dependencies for file-level detail."}
      </p>

      <div className="card h-[min(64vh,640px)] min-h-[360px] overflow-hidden">
        {empty ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">
            {view === "user"
              ? "No pages were found. This view reads Next.js app and pages folders."
              : "No files to map yet."}
          </div>
        ) : (
          <ReactFlow
            key={view}
            nodes={current.nodes}
            edges={current.edges}
            nodeTypes={NODE_TYPES}
            colorMode="dark"
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
            minZoom={0.2}
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_, node) => {
              if (view === "user") {
                const page = flows.pages.find((p) => p.id === node.id);
                if (page) onOpenFile(page.filePath);
              } else {
                onShowDependencies();
              }
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} color="rgba(255,255,255,0.05)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        )}
      </div>
    </div>
  );
}
