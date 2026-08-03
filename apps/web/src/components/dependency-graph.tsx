"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  MarkerType,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { api, type GraphData } from "@/lib/api";

function layoutNodes(
  graph: GraphData
): { nodes: Node[]; edges: Edge[] } {
  const n = graph.nodes.length;
  if (n === 0) return { nodes: [], edges: [] };

  // Circular layout with slight spiral for larger graphs
  const cx = 400;
  const cy = 300;
  const radius = Math.min(280, 80 + n * 14);

  const nodes: Node[] = graph.nodes.map((node, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    const r = radius + (i % 3) * 28;
    const inD = node.inDegree ?? 0;
    const outD = node.outDegree ?? 0;
    const hub = inD + outD >= 3;
    return {
      id: node.id,
      position: {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      },
      data: {
        label: node.label ?? node.path.split("/").pop() ?? node.path,
        path: node.path,
      },
      style: {
        background: hub
          ? "linear-gradient(135deg, rgba(124,58,237,0.85), rgba(8,145,178,0.7))"
          : "linear-gradient(145deg, rgba(30,30,55,0.95), rgba(18,18,40,0.9))",
        color: "#f4f4ff",
        border: hub
          ? "1px solid rgba(167,139,250,0.7)"
          : "1px solid rgba(255,255,255,0.12)",
        borderRadius: 12,
        padding: "8px 12px",
        fontSize: 11,
        fontFamily: "var(--font-jetbrains), monospace",
        boxShadow: hub
          ? "0 0 24px rgba(139,92,246,0.45)"
          : "0 8px 20px rgba(0,0,0,0.35)",
        minWidth: 80,
        textAlign: "center" as const,
      },
    };
  });

  const edges: Edge[] = graph.edges.map((e) => ({
    id: e.id,
    source: e.fromFileId,
    target: e.toFileId,
    animated: true,
    style: { stroke: "rgba(34,211,238,0.55)", strokeWidth: 1.5 },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: "rgba(34,211,238,0.8)",
      width: 16,
      height: 16,
    },
  }));

  return { nodes, edges };
}

export function DependencyGraph({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile?: (path: string) => void;
}) {
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api
      .getGraph(repoId)
      .then(({ graph: g }) => {
        if (cancelled) return;
        setGraph(g);
        const laid = layoutNodes(g);
        setNodes(laid.nodes);
        setEdges(laid.edges);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load graph");
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, ready, setNodes, setEdges]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const path = (node.data as { path?: string }).path;
      if (path) onOpenFile?.(path);
    },
    [onOpenFile]
  );

  const stats = useMemo(() => {
    if (!graph) return null;
    return { nodes: graph.nodes.length, edges: graph.edges.length };
  }, [graph]);

  if (!ready) {
    return <p className="text-sm text-muted">Graph unlocks when indexing finishes.</p>;
  }

  if (error) {
    return (
      <p className="text-sm text-rose-300" role="alert">
        {error}
      </p>
    );
  }

  if (!graph) {
    return <p className="pulse-soft text-sm text-muted">Loading graph…</p>;
  }

  if (graph.edges.length === 0) {
    return (
      <div className="glass rounded-2xl px-6 py-12 text-center">
        <p className="text-sm text-muted">
          No internal import edges yet. Relative JS/TS imports become graph links
          after parse.
        </p>
      </div>
    );
  }

  return (
    <div className="fade-up space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="badge badge-violet">{stats?.nodes} nodes</span>
        <span className="badge badge-cyan">{stats?.edges} edges</span>
        <span>Click a node to open the file · drag to pan · scroll to zoom</span>
      </div>
      <div className="glass-strong glow-ring h-[min(70vh,560px)] overflow-hidden rounded-2xl">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          colorMode="dark"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={18}
            size={1.2}
            color="rgba(139,92,246,0.25)"
          />
          <Controls
            className="!bg-[rgba(18,18,36,0.9)] !border-white/10 !shadow-lg"
            showInteractive={false}
          />
          <MiniMap
            className="!bg-[rgba(10,10,24,0.9)] !border-white/10"
            nodeColor={() => "#8b5cf6"}
            maskColor="rgba(5,5,15,0.7)"
          />
        </ReactFlow>
      </div>
    </div>
  );
}
