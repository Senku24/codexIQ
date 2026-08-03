"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { FileMeta } from "@/lib/api";

type TreeNode = {
  name: string;
  path: string;
  children?: TreeNode[];
  file?: FileMeta;
};

function buildTree(files: FileMeta[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files) {
    const parts = file.path.split("/");
    let level = root;
    let acc = "";
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      acc = acc ? `${acc}/${name}` : name;
      const isLeaf = i === parts.length - 1;
      let node = level.find((n) => n.name === name);
      if (!node) {
        node = { name, path: acc, children: isLeaf ? undefined : [] };
        if (isLeaf) node.file = file;
        else node.children = [];
        level.push(node);
      }
      if (!isLeaf) {
        if (!node.children) node.children = [];
        level = node.children;
      }
    }
  }

  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      const aDir = !!a.children;
      const bDir = !!b.children;
      if (aDir !== bDir) return aDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) if (n.children) sort(n.children);
  };
  sort(root);
  return root;
}

function TreeItem({
  node,
  depth,
  selectedPath,
  onSelect,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(depth < 2);
  const isDir = !!node.children;

  if (isDir) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm text-muted transition hover:bg-white/5 hover:text-primary"
          style={{ paddingLeft: 8 + depth * 12 }}
        >
          <span className="w-3 text-[10px] text-violet-400/80">
            {open ? "▼" : "▶"}
          </span>
          <span className="truncate">{node.name}</span>
        </button>
        {open &&
          node.children!.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))}
      </div>
    );
  }

  const selected = selectedPath === node.path;
  return (
    <button
      type="button"
      onClick={() => onSelect(node.path)}
      className={cn(
        "flex w-full truncate rounded-lg px-2 py-1.5 text-left text-sm transition",
        selected
          ? "bg-gradient-to-r from-violet-600/30 to-cyan-600/20 text-primary shadow-[inset_0_0_0_1px_rgba(139,92,246,0.3)]"
          : "text-muted hover:bg-white/5 hover:text-primary"
      )}
      style={{ paddingLeft: 8 + depth * 12 + 14 }}
      title={node.path}
    >
      {node.name}
    </button>
  );
}

export function FileTree({
  files,
  selectedPath,
  onSelect,
  className,
}: {
  files: FileMeta[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
  className?: string;
}) {
  const tree = useMemo(() => buildTree(files), [files]);

  if (files.length === 0) {
    return (
      <p className={cn("px-3 py-4 text-sm text-muted", className)}>
        No files indexed yet.
      </p>
    );
  }

  return (
    <div className={cn("overflow-auto py-2", className)}>
      {tree.map((node) => (
        <TreeItem
          key={node.path}
          node={node}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
