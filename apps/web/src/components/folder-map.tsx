"use client";

import { useMemo, useState } from "react";
import type { FileMeta } from "@/lib/api";
import { buildFolderTree, type FolderNode } from "@/lib/graph-model";
import { LAYERS, LAYER_ORDER, type Layer } from "@/lib/layers";
import { squarify } from "@/lib/treemap";
import { Empty } from "./ui/empty";

const MAP_HEIGHT = 360;

/**
 * Folder structure as a treemap. Each top-level folder is one tile, sized by file count and
 * coloured by its dominant layer. Tiles tile the box exactly, so they never overlap.
 */
export function FolderMap({
  files,
  ready,
  onOpenFile,
}: {
  files: FileMeta[];
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const tree = useMemo(() => buildFolderTree(files.map((f) => f.path), 1), [files]);
  const [selected, setSelected] = useState<string | null>(null);
  const [width, setWidth] = useState(1000);
  const rects = useMemo(
    () => squarify(tree.map((n) => n.fileCount), { x: 0, y: 0, w: width, h: MAP_HEIGHT }),
    [tree, width],
  );
  const usedLayers = LAYER_ORDER.filter((l) => tree.some((n) => n.layer === l));

  if (!ready) return <Empty title="The structure map opens when indexing finishes." />;
  if (files.length === 0) return <Empty title="No files indexed yet." />;

  const selectedNode = tree.find((n) => n.path === selected) ?? null;
  const selectedFiles = selectedNode
    ? files.filter((f) => f.path === selectedNode.path || f.path.startsWith(`${selectedNode.path}/`))
    : [];

  return (
    <div className="fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Each tile is a top-level folder. Area shows its file count. Select one to see its contents.</p>
        <ul className="flex flex-wrap gap-3 text-xs text-muted">
          {usedLayers.map((l) => (
            <li key={l} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: LAYERS[l].color }} />
              {LAYERS[l].label}
            </li>
          ))}
        </ul>
      </div>

      <div
        className="relative w-full overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)]"
        style={{ height: MAP_HEIGHT }}
        ref={(el) => {
          if (el && el.clientWidth && el.clientWidth !== width) setWidth(el.clientWidth);
        }}
      >
        {tree.map((node, i) => {
          const r = rects[i];
          if (!r || r.w === 0) return null;
          return (
            <FolderTile key={node.path} node={node} rect={r} active={selected === node.path} onSelect={setSelected} />
          );
        })}
      </div>

      {selectedNode && (
        <section aria-label={`Files in ${selectedNode.name}`} className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 text-sm">
            <span className="mono truncate text-ink-2">{selectedNode.path}</span>
            <span className="shrink-0 text-muted tabular-nums">{selectedFiles.length} files</span>
          </div>
          <ul className="max-h-80 divide-y divide-[var(--line)] overflow-auto">
            {selectedFiles.slice(0, 300).map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-[var(--surface-2)]"
                  onClick={() => onOpenFile(f.path)}
                >
                  <span className="mono min-w-0 truncate text-xs">{f.path}</span>
                  <span className="shrink-0 text-xs text-faint">
                    {f.symbolCount ? `${f.symbolCount} symbols` : f.language ?? ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function FolderTile({
  node,
  rect,
  active,
  onSelect,
}: {
  node: FolderNode;
  rect: { x: number; y: number; w: number; h: number };
  active: boolean;
  onSelect: (path: string) => void;
}) {
  const color = LAYERS[node.layer as Layer].color;
  const showLabel = rect.w > 110 && rect.h > 48;
  return (
    <button
      type="button"
      onClick={() => onSelect(node.path)}
      aria-pressed={active}
      title={`${node.path} · ${node.fileCount} files`}
      className="absolute box-border flex flex-col items-start justify-start overflow-hidden rounded-[6px] border p-2.5 text-left transition-colors hover:brightness-125"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        borderColor: active ? color : `${color}66`,
        background: `${color}${active ? "33" : "1f"}`,
      }}
    >
      {showLabel && (
        <>
          <span className="w-full truncate text-sm font-medium leading-tight text-ink">{node.name}</span>
          <span className="mt-0.5 text-xs leading-tight tabular-nums text-muted">{node.fileCount} files</span>
        </>
      )}
    </button>
  );
}
