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
    parts.forEach((name, i) => {
      acc = acc ? `${acc}/${name}` : name;
      const isLeaf = i === parts.length - 1;
      let node = level.find((n) => n.name === name);
      if (!node) {
        node = { name, path: acc, children: isLeaf ? undefined : [] };
        if (isLeaf) node.file = file;
        level.push(node);
      }
      if (!isLeaf) level = node.children ?? [];
    });
  }
  const sort = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .sort((a, b) => Number(!!a.children) - Number(!!b.children) || a.name.localeCompare(b.name))
      .map((n) => (n.children ? { ...n, children: sort(n.children) } : n));
  return sort(root);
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
  return (
    <div className={className}>
      <ul role="tree" aria-label="Repository files" className="py-1.5 text-sm">
        {tree.map((node) => (
          <TreeItem key={node.path} node={node} depth={0} selectedPath={selectedPath} onSelect={onSelect} />
        ))}
      </ul>
    </div>
  );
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
  const [open, setOpen] = useState(depth < 1);
  const indent = { paddingLeft: `${0.5 + depth * 0.75}rem` };

  if (node.children) {
    return (
      <li role="none">
        <button
          type="button"
          role="treeitem"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-1.5 py-1 pr-3 text-left text-ink-2 hover:bg-[var(--surface-2)] hover:text-ink"
          style={indent}
        >
          <span aria-hidden className={cn("inline-block w-3 text-[10px] text-faint transition-transform", open && "rotate-90")}>
            ▸
          </span>
          <span className="truncate">{node.name}</span>
        </button>
        {open && (
          <ul role="group" className="m-0 list-none p-0">
            {node.children.map((child) => (
              <TreeItem key={child.path} node={child} depth={depth + 1} selectedPath={selectedPath} onSelect={onSelect} />
            ))}
          </ul>
        )}
      </li>
    );
  }

  const active = selectedPath === node.path;
  return (
    <li role="none">
      <button
        type="button"
        role="treeitem"
        aria-selected={active}
        onClick={() => onSelect(node.path)}
        className={cn(
          "flex w-full items-center gap-2 py-1 pr-3 text-left hover:bg-[var(--surface-2)]",
          active ? "bg-[var(--surface-3)] text-ink" : "text-muted hover:text-ink",
        )}
        style={{ ...indent, paddingLeft: `${0.5 + depth * 0.75 + 0.75}rem` }}
        title={node.file?.path}
      >
        <span className="mono truncate text-xs">{node.name}</span>
      </button>
    </li>
  );
}
