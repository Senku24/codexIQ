import type { GraphData } from "./api";
import { layerOf, type Layer } from "./layers";

export type GraphNode = GraphData["nodes"][number];
export type GraphEdge = GraphData["edges"][number];

export type FolderNode = {
  name: string;
  path: string;
  fileCount: number;
  layer: Layer;
  children: FolderNode[];
};

/** Folder tree down to `depth` levels. Root files sit under "(root)". */
export function buildFolderTree(paths: string[], depth = 2): FolderNode[] {
  type Acc = { name: string; path: string; fileCount: number; layers: Record<string, number>; children: Map<string, Acc> };
  const root = new Map<string, Acc>();

  for (const filePath of paths) {
    const parts = filePath.split("/");
    const layer = layerOf(filePath);
    let level = root;
    let acc = "";
    const dirs = parts.slice(0, -1).slice(0, depth);
    if (dirs.length === 0) dirs.push("(root)");
    for (const name of dirs) {
      acc = acc ? `${acc}/${name}` : name;
      let node = level.get(name);
      if (!node) {
        node = { name, path: acc, fileCount: 0, layers: {}, children: new Map() };
        level.set(name, node);
      }
      node.fileCount += 1;
      node.layers[layer] = (node.layers[layer] ?? 0) + 1;
      level = node.children;
    }
  }

  const toNode = (a: Acc): FolderNode => {
    const dominant = (Object.entries(a.layers).sort((x, y) => y[1] - x[1])[0]?.[0] ?? "other") as Layer;
    return {
      name: a.name,
      path: a.path,
      fileCount: a.fileCount,
      layer: dominant,
      children: [...a.children.values()].map(toNode).sort((x, y) => y.fileCount - x.fileCount),
    };
  };
  return [...root.values()].map(toNode).sort((x, y) => y.fileCount - x.fileCount);
}

/** Files nothing imports, but which import something: likely entry points. */
export function entryFiles(graph: GraphData): GraphNode[] {
  return graph.nodes
    .filter((n) => (n.inDegree ?? 0) === 0 && (n.outDegree ?? 0) > 0)
    .sort((a, b) => (b.outDegree ?? 0) - (a.outDegree ?? 0));
}

/** Most imported files: changing these affects the most code. */
export function hubFiles(graph: GraphData, limit = 8): GraphNode[] {
  return [...graph.nodes]
    .filter((n) => (n.inDegree ?? 0) > 0)
    .sort((a, b) => (b.inDegree ?? 0) - (a.inDegree ?? 0))
    .slice(0, limit);
}

/** Breadth-first dependency chain from a file, following outgoing imports. */
export function flowFrom(graph: GraphData, fileId: string, maxDepth = 2) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = outgoing.get(e.fromFileId) ?? [];
    list.push(e.toFileId);
    outgoing.set(e.fromFileId, list);
  }
  const seen = new Set([fileId]);
  const levels: GraphNode[][] = [];
  let frontier = [fileId];
  for (let d = 0; d < maxDepth; d++) {
    const next: GraphNode[] = [];
    for (const id of frontier) {
      for (const to of outgoing.get(id) ?? []) {
        if (seen.has(to)) continue;
        seen.add(to);
        const node = byId.get(to);
        if (node) next.push(node);
      }
    }
    if (next.length === 0) break;
    levels.push(next);
    frontier = next.map((n) => n.id);
  }
  return levels;
}

/** Layer distribution over a list of paths, in file counts. */
export function layerCounts(paths: string[]): Partial<Record<Layer, number>> {
  const out: Partial<Record<Layer, number>> = {};
  for (const p of paths) {
    const l = layerOf(p);
    out[l] = (out[l] ?? 0) + 1;
  }
  return out;
}
