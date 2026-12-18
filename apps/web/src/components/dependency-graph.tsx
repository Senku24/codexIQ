"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { impact } from "@/lib/review";
import { api, type GraphData } from "@/lib/api";

type FileNode = GraphData["nodes"][number];
const degree = (f: FileNode) => (f.inDegree ?? 0) + (f.outDegree ?? 0);

function neighborhood(graph: GraphData, focus: FileNode, page: number) {
  const adjacent = new Map<string, number>();
  for (const e of graph.edges) {
    if (e.fromFileId === focus.id) adjacent.set(e.toFileId, 1);
    if (e.toFileId === focus.id) adjacent.set(e.fromFileId, -1);
  }
  const neighbors = graph.nodes.filter((f) => adjacent.has(f.id));
  const visible = neighbors.slice(page * 5, page * 5 + 5);
  const columns = [
    visible.filter((f) => adjacent.get(f.id) === -1),
    [focus],
    visible.filter((f) => adjacent.get(f.id) === 1),
  ];
  const nodes: Node[] = columns.flatMap((files, col) =>
    files.map((file, i) => ({
      id: file.id,
      position: { x: col * 315, y: 90 * (i - (files.length - 1) / 2) },
      targetPosition: Position.Left,
      sourcePosition: Position.Right,
      data: {
        label: (
          <div title={file.path} className="text-left">
            <div className="truncate font-mono text-sm font-semibold">
              {file.label}
            </div>
            <div dir="rtl" className="truncate text-xs text-slate-300">
              {file.path.split("/").slice(0, -1).join("/") || "root"}
            </div>
          </div>
        ),
      },
      style: {
        width: 210,
        background: col === 1 ? "#493397" : "#171931",
        color: "white",
        border: "1px solid " + (col === 1 ? "#b9a8ff" : "#42748a"),
        borderRadius: 10,
      },
    })),
  );
  const ids = new Set(nodes.map((n) => n.id));
  const edges = graph.edges
    .filter(
      (e) =>
        (e.fromFileId === focus.id || e.toFileId === focus.id) &&
        ids.has(e.fromFileId) &&
        ids.has(e.toFileId),
    )
    .map((e) => ({
      id: e.id,
      source: e.fromFileId,
      target: e.toFileId,
      markerEnd: { type: MarkerType.ArrowClosed, color: "#5dd6eb" },
      style: { stroke: "#5dd6eb", strokeWidth: 1.8 },
    }));
  return { nodes, edges, total: neighbors.length };
}

export function DependencyGraph({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [graph, setGraph] = useState<GraphData>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    api
      .getGraph(repoId)
      .then(({ graph: g }) => {
        if (!active) return;
        g.nodes.sort(
          (a, b) => degree(b) - degree(a) || a.path.localeCompare(b.path),
        );
        setGraph(g);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load the dependency map. Reopen this tab to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [repoId, ready]);
  const focus = graph?.nodes.find((f) => f.id === selected) ?? graph?.nodes[0];
  const affected = useMemo(
    () => (graph && focus ? impact(graph.edges, focus.id) : new Set<string>()),
    [graph, focus],
  );
  const view = useMemo(
    () => (graph && focus ? neighborhood(graph, focus, page) : null),
    [graph, focus, page],
  );
  function choose(id: string) {
    setSelected(id);
    setPage(0);
    setQuery("");
  }
  if (!ready) return <p>Graph available after indexing.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!graph) return <p>Loading graph…</p>;
  if (!focus || !view) return <p>No files indexed.</p>;
  const needle = query.trim().toLowerCase();
  const matches = graph.nodes.filter(
    (f) =>
      f.path.toLowerCase().includes(needle) ||
      f.components?.some((c) => c.name.toLowerCase().includes(needle)),
  );
  return (
    <section className="glass-strong rounded-2xl p-4 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Dependency map</h2>
        <span className="text-muted">
          {graph.nodes.length} files · {graph.edges.length} internal imports
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          className="rounded-lg border border-white/20 bg-black/20 p-3"
          placeholder="Find a file or component"
          aria-label="Find a file or component"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="min-w-0 rounded-lg bg-slate-900 p-3"
          aria-label="Focus file"
          value={query ? "" : focus.id}
          onChange={(e) => choose(e.target.value)}
        >
          {query && (
            <option disabled value="">
              {matches.length} matching files
            </option>
          )}
          {matches.map((f) => (
            <option key={f.id} value={f.id}>
              {f.path}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="break-all text-cyan-300 underline"
          onClick={() => onOpenFile(focus.path)}
        >
          {focus.path} · Open
        </button>
        {focus.components?.map((c) => (
          <button
            className="badge badge-violet"
            key={c.startLine + c.name}
            onClick={() => onOpenFile(focus.path, c.startLine)}
          >
            {c.name} · L{c.startLine}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-between text-xs text-muted">
        <span>
          {focus.inDegree} importers → selected file → {focus.outDegree}{" "}
          dependencies
        </span>
        {view.total > 5 && (
          <div className="space-x-3">
            <button disabled={!page} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              {page + 1} / {Math.ceil(view.total / 5)}
            </span>
            <button
              disabled={(page + 1) * 5 >= view.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
      {!view.total && (
        <p>
          No resolved internal links for this file. Import analysis covers
          JavaScript and TypeScript. Framework entry points may have no
          importers.
        </p>
      )}
      <div
        className="overflow-hidden rounded-xl border border-white/10"
        style={{ height: "min(60vh,510px)" }}
      >
        <ReactFlow
          key={focus.id + ":" + page}
          nodes={view.nodes}
          edges={view.edges}
          onNodeClick={(_, n) =>
            n.id === focus.id ? onOpenFile(focus.path) : choose(n.id)
          }
          fitView
          fitViewOptions={{ padding: 0.12, maxZoom: 1.15 }}
          minZoom={0.15}
          nodesDraggable={false}
          nodesConnectable={false}
          colorMode="dark"
        >
          <Background gap={20} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <p className="text-muted text-xs">
        Select a neighbor to follow its imports. Select the center file to read
        its source.
      </p>
      <details>
        <summary className="cursor-pointer text-cyan-300">
          Change impact · {affected.size} direct and indirect importers
        </summary>
        <p className="my-2 text-xs text-muted">
          These files have an import path to the selection. Check them before
          changing its public interface. Runtime usage may differ.
        </p>
        <div className="max-h-48 overflow-auto">
          {graph.nodes
            .filter((f) => affected.has(f.id))
            .map((f) => (
              <button
                key={f.id}
                className="block break-all py-1"
                onClick={() => choose(f.id)}
              >
                {f.path}
              </button>
            ))}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        {view.nodes
          .filter((n) => n.id !== focus.id)
          .map((n) => (
            <button
              key={n.id}
              className="rounded-lg bg-white/5 px-2 py-1 text-xs"
              onClick={() => choose(n.id)}
            >
              {graph.nodes.find((f) => f.id === n.id)?.path}
            </button>
          ))}
      </div>
    </section>
  );
}
