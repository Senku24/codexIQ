"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type GraphData, type RouteInfo } from "@/lib/api";
import { flowFrom, type GraphNode } from "@/lib/graph-model";
import { Badge } from "./ui/badge";
import { Empty } from "./ui/empty";
import { PanelSkeleton } from "./ui/skeleton";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "USE", "ALL"] as const;
const METHOD_TONE: Record<string, "good" | "accent" | "warn" | "bad" | "neutral"> = {
  GET: "good",
  POST: "accent",
  PUT: "warn",
  PATCH: "warn",
  DELETE: "bad",
};

export function ApiExplorer({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [routes, setRoutes] = useState<RouteInfo[] | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    Promise.all([api.getRoutes(repoId), api.getGraph(repoId)])
      .then(([r, g]) => {
        if (cancelled) return;
        setRoutes(r.routes);
        setGraph(g.graph);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load endpoints");
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  const methods = useMemo(() => {
    const seen = new Set((routes ?? []).map((r) => r.method));
    return ["all", ...METHODS.filter((m) => seen.has(m)), ...[...seen].filter((m) => !METHODS.includes(m as never))];
  }, [routes]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (routes ?? []).filter((r) => {
      if (method !== "all" && r.method !== method) return false;
      if (!needle) return true;
      return (
        r.path.toLowerCase().includes(needle) ||
        r.filePath.toLowerCase().includes(needle) ||
        r.middleware.some((m) => m.toLowerCase().includes(needle))
      );
    });
  }, [routes, method, query]);

  if (!ready) return <Empty title="Endpoints open when indexing finishes." />;
  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!routes || !graph) return <PanelSkeleton rows={5} />;
  if (routes.length === 0) {
    return (
      <Empty title="No Express-style routes were found.">
        Routes are detected from calls such as app.get(...) and router.post(...) in JavaScript and TypeScript.
      </Empty>
    );
  }

  return (
    <div className="fade-in space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="HTTP method">
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => setMethod(m)}
              className={method === m ? "badge tone-accent" : "badge hover:text-ink"}
            >
              {m === "all" ? "All" : m}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="endpoint-filter">Filter endpoints</label>
        <input
          id="endpoint-filter"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by path, file or middleware"
          className="field md:max-w-sm"
        />
      </div>

      <p className="text-xs text-muted tabular-nums">
        {filtered.length} of {routes.length} endpoints. Expand one to see the files its handler depends on.
      </p>

      <ul className="space-y-3">
        {filtered.map((r, i) => (
          <EndpointCard key={r.id} route={r} graph={graph} onOpenFile={onOpenFile} initialOpen={i === 0} />
        ))}
        {filtered.length === 0 && <Empty title="No endpoints match this filter." />}
      </ul>
    </div>
  );
}

function EndpointCard({
  route,
  graph,
  onOpenFile,
  initialOpen = false,
}: {
  initialOpen?: boolean;
  route: RouteInfo;
  graph: GraphData;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const handler: GraphNode | undefined = graph.nodes.find((n) => n.path === route.filePath);
  const levels = useMemo(() => (open && handler ? flowFrom(graph, handler.id, 2) : []), [open, handler, graph]);
  const reachable = levels.reduce((sum, l) => sum + l.length, 0);

  return (
    <li className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Badge tone={METHOD_TONE[route.method] ?? "neutral"} className="w-16 justify-center">
          {route.method}
        </Badge>
        <code className="mono min-w-0 flex-1 break-all bg-transparent p-0 text-sm text-ink">{route.path}</code>
        <button
          type="button"
          className="mono text-xs text-muted hover:text-ink"
          onClick={() => onOpenFile(route.filePath, route.line)}
        >
          {route.filePath}:{route.line}
        </button>
        <button
          type="button"
          aria-expanded={open}
          className="btn btn-ghost h-8 text-xs"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide flow" : "Show flow"}
        </button>
      </div>

      {route.middleware.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] px-4 py-2.5 text-xs text-muted">
          <span>Middleware</span>
          {route.middleware.map((m, i) => (
            <span key={`${m}-${i}`} className="flex items-center gap-1.5">
              <span className="mono text-ink-2">{m}</span>
              <span aria-hidden className="text-faint">→</span>
            </span>
          ))}
          <span className="mono text-ink-2">handler</span>
        </div>
      )}

      {open && (
        <div className="border-t border-[var(--line)] px-4 py-4">
          {!handler ? (
            <p className="text-sm text-muted">This file is not in the import graph, so its dependencies are unknown.</p>
          ) : levels.length === 0 ? (
            <p className="text-sm text-muted">The handler file has no resolved internal imports.</p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                {reachable} files reachable within two imports. Left to right is the order of dependency.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <FlowPill path={handler.path} strong onOpen={() => onOpenFile(handler.path)} />
                {levels.map((level, i) => (
                  <span key={i} className="flex flex-wrap items-center gap-2">
                    <span aria-hidden className="text-faint">→</span>
                    {level.slice(0, 6).map((n) => (
                      <FlowPill key={n.id} path={n.path} onOpen={() => onOpenFile(n.path)} />
                    ))}
                    {level.length > 6 && <span className="text-faint">+{level.length - 6} more</span>}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function FlowPill({ path, onOpen, strong }: { path: string; onOpen: () => void; strong?: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`mono max-w-[16rem] truncate rounded-md border px-2 py-1 hover:text-ink ${
        strong ? "border-[rgb(var(--accent-rgb)_/_0.4)] bg-[rgb(var(--accent-rgb)_/_0.12)] text-ink" : "border-[var(--line)] bg-[var(--surface-2)] text-ink-2"
      }`}
      title={path}
    >
      {path}
    </button>
  );
}
