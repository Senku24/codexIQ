"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toggle } from "@ui-sdk/react/toggle";
import { api, type GraphData } from "@/lib/api";
import { impact } from "@/lib/review";
import { LAYERS, LAYER_ORDER, layerOf, type Layer } from "@/lib/layers";
import type { GraphNode } from "@/lib/graph-model";
import { Badge } from "./ui/badge";
import { PanelSkeleton } from "./ui/skeleton";
import { Empty } from "./ui/empty";
import { ChevronIcon } from "./icons";

type GroupBy = "layer" | "folder";
type Sel = { kind: "group"; key: string } | { kind: "file"; id: string } | null;

// Layout constants. Node heights are computed here, so positions never depend on rendered size.
const NODE_W = 248;
const HEAD_H = 104; // collapsed card: title, count, expand button
const ROW_H = 26; // one file row in an expanded card
const VISIBLE_ROWS = 10; // rows visible before the file list scrolls
const MAX_RENDER = 300; // files rendered per expanded group
const COLUMN_GAP = 300;
const ROW_GAP = 28;
const MAX_FOLDER_GROUPS = 10;

type GroupInfo = { key: string; label: string; color: string; files: GraphNode[] };
const FOLDER_COLORS = ["#7aa7f7", "#e9b872", "#4fd1c5", "#c79bf2", "#f08ca0", "#d3c28f", "#8fa3b8", "#7fd3e8", "#e59f6c", "#b0b8a6", "#9aa392"];

function topFolder(path: string): string {
  return path.includes("/") ? path.split("/")[0] : "(root)";
}

function listHeight(count: number): number {
  return Math.min(count, VISIBLE_ROWS) * ROW_H + 8;
}

function nodeHeight(count: number, isOpen: boolean): number {
  return isOpen ? HEAD_H + 8 + listHeight(count) : HEAD_H;
}

type GroupData = {
  groupKey: string;
  label: string;
  color: string;
  count: number;
  expanded: boolean;
  selected: boolean;
  files: GraphNode[];
  height: number;
  listHeight: number;
  onToggle: (key: string) => void;
  onSelectFile: (id: string) => void;
};

const GroupCard = memo(function GroupCard({ data }: NodeProps<Node<GroupData, "module">>) {
  return (
    <div
      className={[
        "flex flex-col overflow-hidden rounded-[12px] border bg-[var(--surface-2)] shadow-[var(--shadow)]",
        data.selected ? "ring-1 ring-[var(--accent)]" : "",
      ].join(" ")}
      style={{ width: NODE_W, height: data.height, borderColor: `${data.color}88` }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <div className="px-3.5 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="dot" style={{ color: data.color }} aria-hidden />
            <span className="truncate text-sm font-semibold text-ink">{data.label}</span>
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted">{data.count}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted">{data.count === 1 ? "1 file" : `${data.count} files`}</p>
        <Button
          className="btn btn-ghost nodrag mt-2.5 h-7 w-full text-xs"
          aria-expanded={data.expanded}
          onClick={(e) => {
            e.stopPropagation();
            data.onToggle(data.groupKey);
          }}
        >
          {data.expanded ? "Collapse" : "Expand"}
        </Button>
      </div>
      {data.expanded && (
        <ul
          aria-label={`${data.label} files`}
          className="nowheel nodrag mt-2 overflow-y-auto border-t border-[var(--line)] py-1"
          style={{ height: data.listHeight }}
        >
          {data.files.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                title={f.path}
                onClick={(e) => {
                  e.stopPropagation();
                  data.onSelectFile(f.id);
                }}
                className="flex w-full items-center px-3.5 text-left hover:bg-[var(--surface-3)]"
                style={{ height: ROW_H }}
              >
                <span className="mono truncate text-xs text-ink-2">{f.path.split("/").pop()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />
    </div>
  );
});

// Not "group": that name is a built-in React Flow node type with its own padding and background.
const NODE_TYPES = { module: GroupCard };

export function DependencyGraph({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<GroupBy>("layer");
  const [query, setQuery] = useState("");
  const [enabled, setEnabled] = useState<Set<Layer>>(() => new Set(LAYER_ORDER));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [sel, setSel] = useState<Sel>(null);
  const rf = useRef<ReactFlowInstance | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    api
      .getGraph(repoId)
      .then(({ graph: g }) => active && setGraph(g))
      .catch(() => active && setError("Could not load the dependency graph. Reopen this tab to retry."));
    return () => {
      active = false;
    };
  }, [repoId, ready]);

  const model = useMemo(() => {
    if (!graph) return null;
    const needle = query.trim().toLowerCase();
    const files = graph.nodes.filter(
      (n) => enabled.has(layerOf(n.path)) && (!needle || n.path.toLowerCase().includes(needle)),
    );
    const byId = new Map(files.map((n) => [n.id, n]));

    const buckets = new Map<string, GraphNode[]>();
    for (const n of files) {
      const k = groupBy === "layer" ? layerOf(n.path) : topFolder(n.path);
      const list = buckets.get(k);
      if (list) list.push(n);
      else buckets.set(k, [n]);
    }
    let keys = [...buckets.keys()].sort((a, b) => buckets.get(b)!.length - buckets.get(a)!.length);
    if (groupBy === "folder" && keys.length > MAX_FOLDER_GROUPS) {
      const keep = keys.slice(0, MAX_FOLDER_GROUPS - 1);
      buckets.set(
        "(other folders)",
        keys.slice(MAX_FOLDER_GROUPS - 1).flatMap((k) => buckets.get(k)!),
      );
      keys = [...keep, "(other folders)"];
    }
    const groups = new Map<string, GroupInfo>();
    keys.forEach((k, i) => {
      const isLayer = groupBy === "layer";
      groups.set(k, {
        key: k,
        label: isLayer ? LAYERS[k as Layer].label : k,
        color: isLayer ? LAYERS[k as Layer].color : FOLDER_COLORS[i % FOLDER_COLORS.length],
        files: buckets.get(k)!,
      });
    });

    const groupOf = new Map<string, string>();
    for (const g of groups.values()) for (const f of g.files) groupOf.set(f.id, g.key);

    // Connections between groups, with import counts. Self-links and hidden files are dropped.
    const groupEdges = new Map<string, number>();
    for (const e of graph.edges) {
      const a = groupOf.get(e.fromFileId);
      const b = groupOf.get(e.toFileId);
      if (!a || !b || a === b) continue;
      const k = `${a}\u0001${b}`;
      groupEdges.set(k, (groupEdges.get(k) ?? 0) + 1);
    }

    // Columns: distance from groups that nothing else imports, so the flow reads left to right.
    const indeg = new Map<string, number>();
    const outs = new Map<string, string[]>();
    for (const k of groups.keys()) indeg.set(k, 0);
    for (const k of groupEdges.keys()) {
      const [a, b] = k.split("\u0001");
      indeg.set(b, (indeg.get(b) ?? 0) + 1);
      outs.set(a, [...(outs.get(a) ?? []), b]);
    }
    const column = new Map<string, number>();
    const queue = [...groups.keys()].filter((k) => !indeg.get(k));
    queue.forEach((k) => column.set(k, 0));
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      for (const to of outs.get(k) ?? []) {
        if (!column.has(to)) {
          column.set(to, (column.get(k) ?? 0) + 1);
          queue.push(to);
        }
      }
    }
    const last = Math.max(0, ...column.values());
    for (const k of groups.keys()) if (!column.has(k)) column.set(k, last + 1);

    return { files, byId, groups, groupOf, groupEdges, column };
  }, [graph, query, enabled, groupBy]);

  // Filtering by path expands the groups that hold matches, so results are visible.
  useEffect(() => {
    if (!model || !query.trim()) return;
    const hits = new Set<string>();
    for (const f of model.files) {
      const k = model.groupOf.get(f.id);
      if (k) hits.add(k);
    }
    setExpanded(hits);
  }, [query, model]);

  const toggleGroup = useCallback(
    (key: string) =>
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    [],
  );

  const selectFile = useCallback(
    (id: string) => setSel((prev) => (prev?.kind === "file" && prev.id === id ? null : { kind: "file", id })),
    [],
  );

  const toggleLayer = (layer: Layer, on: boolean) =>
    setEnabled((prev) => {
      const next = new Set(prev);
      if (on) next.add(layer);
      else next.delete(layer);
      return next;
    });

  const flow = useMemo(() => {
    if (!model || !graph) return { nodes: [] as Node[], edges: [] as Edge[] };

    const selGroup =
      sel?.kind === "group" ? sel.key : sel?.kind === "file" ? (model.groupOf.get(sel.id) ?? null) : null;

    // Cards stack per column using their real heights, so an expanded card pushes the next one down.
    const order = [...model.groups.keys()].sort((a, b) => (model.column.get(a) ?? 0) - (model.column.get(b) ?? 0));
    const yByColumn = new Map<number, number>();
    const nodes: Node[] = [];
    for (const key of order) {
      const g = model.groups.get(key)!;
      const isOpen = expanded.has(key);
      const col = model.column.get(key) ?? 0;
      const height = nodeHeight(g.files.length, isOpen);
      const y = yByColumn.get(col) ?? 0;
      yByColumn.set(col, y + height + ROW_GAP);
      nodes.push({
        id: `g:${key}`,
        type: "module",
        position: { x: col * COLUMN_GAP, y },
        width: NODE_W,
        height,
        data: {
          groupKey: key,
          label: g.label,
          color: g.color,
          count: g.files.length,
          expanded: isOpen,
          selected: selGroup === key,
          files: isOpen ? g.files.slice(0, MAX_RENDER) : [],
          height,
          listHeight: listHeight(g.files.length),
          onToggle: toggleGroup,
          onSelectFile: selectFile,
        } satisfies GroupData,
      });
    }

    const edges: Edge[] = [...model.groupEdges.entries()].map(([k, n]) => {
      const [a, b] = k.split("\u0001");
      const hot = selGroup !== null && (a === selGroup || b === selGroup);
      return {
        id: k,
        source: `g:${a}`,
        target: `g:${b}`,
        label: n === 1 ? "1 import" : `${n} imports`,
        labelStyle: { fill: "#b9bdcc", fontSize: 11 },
        labelBgStyle: { fill: "#11130f", fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: hot ? "#59c837" : "rgba(255,255,255,0.3)",
          width: 14,
          height: 14,
        },
        style: {
          stroke: hot ? "#59c837" : "rgba(255,255,255,0.18)",
          strokeWidth: Math.min(1 + n * 0.5, 4),
        },
      };
    });
    return { nodes, edges };
  }, [model, graph, expanded, sel, toggleGroup, selectFile]);

  // Refit the view when cards grow or shrink, or the grouping changes, so nothing ends up off screen.
  const layoutKey = `${groupBy}|${[...expanded].sort().join(",")}|${flow.nodes.length}`;
  useEffect(() => {
    const t = setTimeout(() => rf.current?.fitView({ padding: 0.2, maxZoom: 1, duration: 250 }), 60);
    return () => clearTimeout(t);
  }, [layoutKey]);

  if (!ready) return <Empty title="The dependency graph opens when indexing finishes." />;
  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!graph || !model) return <PanelSkeleton rows={5} />;
  if (graph.nodes.length === 0) return <Empty title="No files to map yet." />;

  const selectedGroup = sel?.kind === "group" ? model.groups.get(sel.key) ?? null : null;
  const selectedFile = sel?.kind === "file" ? model.byId.get(sel.id) ?? null : null;
  const allKeys = [...model.groups.keys()];

  return (
    <div className="fade-in space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            aria-label="Group by"
            value={groupBy}
            onValueChange={(next) => {
              if (!next) return;
              setGroupBy(next as GroupBy);
              setExpanded(new Set());
              setSel(null);
            }}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="layer">By layer</SegmentedControlItem>
            <SegmentedControlItem value="folder">By folder</SegmentedControlItem>
          </SegmentedControl>
          <Button className="btn btn-ghost h-8 text-xs" onClick={() => setExpanded(new Set(allKeys))}>
            Expand all
          </Button>
          <Button className="btn btn-ghost h-8 text-xs" onClick={() => setExpanded(new Set())}>
            Collapse all
          </Button>
        </div>
          <div className="flex items-center">
            <Field className="w-64">
            <FieldLabel className="sr-only">Filter files by path</FieldLabel>
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by path"
              className="field h-9"
            />
          </Field>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Layers">
            {LAYER_ORDER.map((layer) => (
              <Toggle
                key={layer}
                className="chip"
                pressed={enabled.has(layer)}
                onPressedChange={(on) => toggleLayer(layer, on)}
              >
                <span className="dot" style={{ color: LAYERS[layer].color }} aria-hidden />
                {LAYERS[layer].label}
              </Toggle>
            ))}
          </div>
      </div>

      <p className="text-xs text-muted tabular-nums">
        {model.groups.size} groups · {model.files.length} files · {flow.edges.length} connections. Arrows point from the importing group to the imported group. Expand a group to list its files.
      </p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="card h-[min(66vh,680px)] min-h-[380px] overflow-hidden">
          {flow.nodes.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted">No files match the filter.</div>
          ) : (
            <ReactFlow
              nodes={flow.nodes}
              edges={flow.edges}
              nodeTypes={NODE_TYPES}
              colorMode="dark"
              fitView
              fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
              onInit={(inst) => {
                rf.current = inst;
              }}
              minZoom={0.2}
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_, node) =>
                setSel((prev) =>
                  prev?.kind === "group" && `g:${prev.key}` === node.id ? null : { kind: "group", key: node.id.slice(2) },
                )
              }
              onPaneClick={() => setSel(null)}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={24} color="rgba(255,255,255,0.05)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          )}
        </div>

        <aside aria-label="Selection" className="card card-pad min-h-[16rem] space-y-4 self-start text-sm">
          {selectedGroup && (
            <GroupDetails
              group={selectedGroup}
              graph={graph}
              groupOf={model.groupOf}
              expanded={expanded.has(selectedGroup.key)}
              onToggle={() => toggleGroup(selectedGroup.key)}
              onOpenFile={onOpenFile}
              onSelectFile={selectFile}
            />
          )}
          {selectedFile && (
            <FileDetails
              node={selectedFile}
              graph={graph}
              onOpenFile={onOpenFile}
              onSelect={selectFile}
            />
          )}
          {!sel && (
            <div className="space-y-2 text-muted">
              <p className="font-medium text-ink">Select a group or file</p>
              <p>Select a group for its connections. Expand it to list its files, then select a file for its imports.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className="space-y-2">
      <CollapsibleTrigger className="flex w-full items-center justify-between text-xs font-medium text-muted hover:text-ink">
        {title}
        <ChevronIcon className="chevron" />
      </CollapsibleTrigger>
      <CollapsiblePanel>{children}</CollapsiblePanel>
    </Collapsible>
  );
}

function GroupDetails({
  group,
  graph,
  groupOf,
  expanded,
  onToggle,
  onOpenFile,
  onSelectFile,
}: {
  group: GroupInfo;
  graph: GraphData;
  groupOf: Map<string, string>;
  expanded: boolean;
  onToggle: () => void;
  onOpenFile: (path: string, line?: number) => void;
  onSelectFile: (id: string) => void;
}) {
  const inbound = new Map<string, number>();
  const outbound = new Map<string, number>();
  for (const e of graph.edges) {
    const a = groupOf.get(e.fromFileId);
    const b = groupOf.get(e.toFileId);
    if (!a || !b || a === b) continue;
    if (b === group.key) inbound.set(a, (inbound.get(a) ?? 0) + 1);
    if (a === group.key) outbound.set(b, (outbound.get(b) ?? 0) + 1);
  }
  const top = [...group.files].sort((x, y) => (y.inDegree ?? 0) - (x.inDegree ?? 0)).slice(0, 8);
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="dot" style={{ color: group.color }} aria-hidden />
          <p className="font-semibold">{group.label}</p>
        </div>
        <p className="text-xs text-muted tabular-nums">{group.files.length} files</p>
        <Button className="btn btn-ghost w-full" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? "Collapse group" : "Expand group"}
        </Button>
      </div>
      <Section title={`Used by (${inbound.size})`}>
        <ConnectionList map={inbound} />
      </Section>
      <Section title={`Uses (${outbound.size})`}>
        <ConnectionList map={outbound} />
      </Section>
      {top.length > 0 && (
        <Section title="Most imported files">
          <ul className="space-y-0.5">
            {top.map((f) => (
              <li key={f.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className="mono min-w-0 flex-1 truncate rounded-md px-2 py-1 text-left text-xs text-ink-2 hover:bg-[var(--surface-2)] hover:text-ink"
                  onClick={() => onSelectFile(f.id)}
                >
                  {f.path}
                </button>
                <span className="shrink-0 text-xs tabular-nums text-faint">{f.inDegree ?? 0}</span>
                <Button className="btn btn-quiet h-7 px-2 text-xs" onClick={() => onOpenFile(f.path)}>
                  Open
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function ConnectionList({ map }: { map: Map<string, number> }) {
  if (map.size === 0) return <p className="text-xs text-faint">None</p>;
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <ul className="space-y-1">
      {rows.map(([k, n]) => (
        <li key={k} className="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-xs text-ink-2">
          <span className="truncate">{LAYERS[k as Layer]?.label ?? k}</span>
          <span className="shrink-0 tabular-nums text-muted">
            {n} {n === 1 ? "import" : "imports"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function FileDetails({
  node,
  graph,
  onOpenFile,
  onSelect,
}: {
  node: GraphNode;
  graph: GraphData;
  onOpenFile: (path: string, line?: number) => void;
  onSelect: (id: string) => void;
}) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const incoming = graph.edges.filter((e) => e.toFileId === node.id).map((e) => byId.get(e.fromFileId)).filter(Boolean) as GraphNode[];
  const outgoing = graph.edges.filter((e) => e.fromFileId === node.id).map((e) => byId.get(e.toFileId)).filter(Boolean) as GraphNode[];
  const affected = impact(graph.edges, node.id).size;
  const layer = layerOf(node.path);
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Badge tone="accent">{LAYERS[layer].label}</Badge>
        <p className="mono break-all text-xs text-ink-2">{node.path}</p>
        <Button className="btn btn-ghost w-full" onClick={() => onOpenFile(node.path)}>
          Open source
        </Button>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="card px-2 py-2"><dt className="text-[11px] text-muted">Imported by</dt><dd className="tabular-nums">{incoming.length}</dd></div>
        <div className="card px-2 py-2"><dt className="text-[11px] text-muted">Imports</dt><dd className="tabular-nums">{outgoing.length}</dd></div>
        <div className="card px-2 py-2"><dt className="text-[11px] text-muted">Affected</dt><dd className="tabular-nums">{affected}</dd></div>
      </dl>
      <p className="text-xs text-faint">Affected counts every file with an import path to this one. Runtime use can differ.</p>
      {node.components && node.components.length > 0 && (
        <Section title="Components">
          <div className="flex flex-wrap gap-1.5">
            {node.components.map((c) => (
              <button key={`${c.name}-${c.startLine}`} type="button" className="badge hover:text-ink" onClick={() => onOpenFile(node.path, c.startLine)}>
                {c.name} <span className="text-faint">L{c.startLine}</span>
              </button>
            ))}
          </div>
        </Section>
      )}
      {incoming.length > 0 && (
        <Section title={`Imported by (${incoming.length})`}>
          <FileLinks files={incoming} onSelect={onSelect} />
        </Section>
      )}
      {outgoing.length > 0 && (
        <Section title={`Imports (${outgoing.length})`}>
          <FileLinks files={outgoing} onSelect={onSelect} />
        </Section>
      )}
    </div>
  );
}

function FileLinks({ files, onSelect }: { files: GraphNode[]; onSelect: (id: string) => void }) {
  return (
    <ul className="max-h-48 space-y-0.5 overflow-auto">
      {files.slice(0, 40).map((f) => (
        <li key={f.id}>
          <button type="button" className="mono block w-full truncate rounded-md px-2 py-1 text-left text-xs text-ink-2 hover:bg-[var(--surface-2)] hover:text-ink" onClick={() => onSelect(f.id)}>
            {f.path}
          </button>
        </li>
      ))}
    </ul>
  );
}
