"use client";

import { LayerGraph, type LGEdge, type LGNode } from "./layer-graph";

/**
 * Sample graph for the home page and the indexing screen. Illustrative data, labelled as such.
 */

const COL_X = [6, 178, 350, 522];

const NODES: LGNode[] = [
  { id: "page", label: "app/page.tsx", layer: "ui", x: COL_X[0], y: 26 },
  { id: "chat-ui", label: "ChatPanel.tsx", layer: "ui", x: COL_X[0], y: 138 },
  { id: "graph-ui", label: "GraphView.tsx", layer: "ui", x: COL_X[0], y: 250 },
  { id: "r-repos", label: "routes/repos.ts", layer: "http", x: COL_X[1], y: 82 },
  { id: "r-chat", label: "routes/chat.ts", layer: "http", x: COL_X[1], y: 194 },
  { id: "hybrid", label: "search/hybrid.ts", layer: "core", x: COL_X[2], y: 26 },
  { id: "rag", label: "chat/rag.ts", layer: "core", x: COL_X[2], y: 138 },
  { id: "pipeline", label: "indexer/parse.ts", layer: "core", x: COL_X[2], y: 250 },
  { id: "db", label: "lib/db.ts", layer: "data", x: COL_X[3], y: 82 },
  { id: "schema", label: "schema.prisma", layer: "data", x: COL_X[3], y: 194 },
];

const EDGES: LGEdge[] = [
  ["page", "r-repos"],
  ["chat-ui", "r-chat"],
  ["graph-ui", "r-repos"],
  ["r-repos", "hybrid"],
  ["r-repos", "pipeline"],
  ["r-chat", "rag"],
  ["rag", "hybrid"],
  ["hybrid", "db"],
  ["pipeline", "db"],
  ["rag", "db"],
  ["db", "schema"],
];

export function LandingHeroGraph({
  footnote = "Sample graph. Yours is built from the real imports in the repository you import.",
}: {
  footnote?: string;
}) {
  return (
    <LayerGraph
      nodes={NODES}
      edges={EDGES}
      height={322}
      ariaLabel="Example dependency graph. Select a file to trace its imports."
      footnote={footnote}
    />
  );
}
