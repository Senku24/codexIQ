"use client";

import { useId, useMemo, useState } from "react";
import { Toggle } from "@ui-sdk/react/toggle";
import { LAYERS, type Layer } from "@/lib/layers";

/**
 * Interactive layered graph. Used with sample data on the home page and the indexing screen,
 * and with real hub files on the architecture panel.
 * Hover or focus a file to trace its imports. Click to pin. Layer chips dim a whole layer.
 */

export type LGNode = {
  id: string;
  label: string;
  /** Second line inside the node. Defaults to the layer name. */
  sub?: string;
  layer: Layer;
  x: number;
  y: number;
  /** Repository path. Enables "Open file" when the graph is given `onOpen`. */
  path?: string;
};

export type LGEdge = [from: string, to: string];

export const NODE_W = 150;
export const NODE_H = 46;
const VIEW_W = 678;
const COLUMN_ORDER: Layer[] = ["ui", "http", "core", "data"];
const ROW_GAP = 84;

/** Place nodes in one column per layer, spread evenly down each column. */
export function autoLayout<T extends Omit<LGNode, "x" | "y">>(nodes: T[]): { nodes: (T & { x: number; y: number })[]; height: number } {
  const cols = COLUMN_ORDER.filter((l) => nodes.some((n) => n.layer === l));
  const rows = Math.max(1, ...cols.map((l) => nodes.filter((n) => n.layer === l).length));
  const height = rows * ROW_GAP + 14;
  const span = VIEW_W - 12 - NODE_W;
  const placed = cols.flatMap((layer, c) => {
    const inCol = nodes.filter((n) => n.layer === layer);
    const step = (height - 14) / inCol.length;
    const x = cols.length === 1 ? (VIEW_W - NODE_W) / 2 : 6 + (span * c) / (cols.length - 1);
    return inCol.map((n, i) => ({ ...n, x, y: 7 + step * (i + 0.5) - NODE_H / 2 }));
  });
  return { nodes: placed, height };
}

function edgePath(from: LGNode, to: LGNode) {
  if (Math.abs(from.x - to.x) < 1) {
    // Same column: a straight vertical link between the facing edges.
    const cx = from.x + NODE_W / 2;
    return to.y > from.y
      ? `M${cx} ${from.y + NODE_H} L${cx} ${to.y}`
      : `M${cx} ${from.y} L${cx} ${to.y + NODE_H}`;
  }
  const forward = to.x > from.x;
  const x1 = forward ? from.x + NODE_W : from.x;
  const x2 = forward ? to.x : to.x + NODE_W;
  const y1 = from.y + NODE_H / 2;
  const y2 = to.y + NODE_H / 2;
  const dx = (x2 - x1) / 2;
  return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
}

export function LayerGraph({
  nodes,
  edges,
  height,
  ariaLabel,
  footnote,
  onOpen,
}: {
  nodes: LGNode[];
  edges: LGEdge[];
  height: number;
  ariaLabel: string;
  footnote?: string;
  onOpen?: (path: string) => void;
}) {
  const markerId = useId();
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [off, setOff] = useState<Set<Layer>>(() => new Set());

  const active = pinned ?? hover;
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const legend = useMemo(() => COLUMN_ORDER.filter((l) => nodes.some((n) => n.layer === l)), [nodes]);

  const links = useMemo(() => {
    const out = new Map<string, string[]>();
    const inn = new Map<string, string[]>();
    for (const [a, b] of edges) {
      out.set(a, [...(out.get(a) ?? []), b]);
      inn.set(b, [...(inn.get(b) ?? []), a]);
    }
    return { out, inn };
  }, [edges]);

  const related = useMemo(() => {
    if (!active) return null;
    return new Set([active, ...(links.out.get(active) ?? []), ...(links.inn.get(active) ?? [])]);
  }, [active, links]);

  const node = active ? byId.get(active) : null;
  const imports = node ? (links.out.get(node.id) ?? []).length : 0;
  const usedBy = node ? (links.inn.get(node.id) ?? []).length : 0;
  const togglePin = (id: string) => setPinned((p) => (p === id ? null : id));

  return (
    <div className="flex h-full flex-col gap-4">
      <div role="group" aria-label="Layers" className="flex flex-wrap gap-1.5">
        {legend.map((layer) => (
          <Toggle
            key={layer}
            className="chip"
            pressed={!off.has(layer)}
            onPressedChange={(on) =>
              setOff((prev) => {
                const next = new Set(prev);
                if (on) next.delete(layer);
                else next.add(layer);
                return next;
              })
            }
          >
            <span className="dot" style={{ color: LAYERS[layer].color }} aria-hidden />
            {LAYERS[layer].label}
          </Toggle>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${height}`}
        role="group"
        aria-label={ariaLabel}
        className="mx-auto h-auto w-full max-w-[820px]"
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 1 L9 5 L0 9 Z" fill="currentColor" />
          </marker>
        </defs>

        {edges.map(([a, b]) => {
          const from = byId.get(a);
          const to = byId.get(b);
          if (!from || !to) return null;
          const hidden = off.has(from.layer) || off.has(to.layer);
          const hot = !!active && (a === active || b === active);
          const dim = (!!active && !hot) || hidden;
          return (
            <path
              key={`${a}-${b}`}
              d={edgePath(from, to)}
              fill="none"
              markerEnd={`url(#${markerId})`}
              className={hot ? "edge-flow" : undefined}
              style={{
                color: hot ? "var(--accent)" : "rgba(255,255,255,0.28)",
                stroke: hot ? "var(--accent)" : "rgba(255,255,255,0.16)",
                strokeWidth: hot ? 2 : 1.25,
                opacity: hidden ? 0.08 : dim ? 0.35 : 1,
                transition: "opacity 0.2s ease, stroke 0.2s ease",
              }}
            />
          );
        })}

        {nodes.map((n) => {
          const hidden = off.has(n.layer);
          const isActive = n.id === active;
          const dim = hidden || (!!related && !related.has(n.id));
          return (
            <g
              key={n.id}
              role="button"
              tabIndex={hidden ? -1 : 0}
              aria-pressed={pinned === n.id}
              aria-label={`${n.path ?? n.label}, ${LAYERS[n.layer].label}`}
              transform={`translate(${n.x} ${n.y})`}
              style={{ cursor: "pointer", opacity: hidden ? 0.2 : dim ? 0.4 : 1, transition: "opacity 0.2s ease", outline: "none" }}
              onPointerEnter={() => setHover(n.id)}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover(null)}
              onClick={() => togglePin(n.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  togglePin(n.id);
                }
              }}
            >
              <title>{n.path ?? n.label}</title>
              <rect
                width={NODE_W}
                height={NODE_H}
                rx={10}
                fill="var(--surface-2)"
                stroke={isActive ? "var(--accent)" : "rgba(255,255,255,0.18)"}
                strokeWidth={isActive ? 1.75 : 1}
                style={{ transition: "stroke 0.2s ease" }}
              />
              <circle cx={16} cy={NODE_H / 2} r={4.5} fill={LAYERS[n.layer].color} />
              <text x={30} y={20} fontSize={12} fontFamily="var(--font-mono)" fill="var(--ink)">
                {n.label}
              </text>
              <text x={30} y={35} fontSize={10.5} fontFamily={n.sub ? "var(--font-mono)" : undefined} fill="var(--muted)">
                {n.sub ?? LAYERS[n.layer].label}
              </text>
            </g>
          );
        })}
      </svg>

      <p aria-live="polite" className="min-h-10 text-sm text-muted">
        {node ? (
          <>
            <span className="mono break-all text-ink">{node.path ?? node.label}</span> imports{" "}
            <span className="tabular-nums text-ink">{imports}</span> {imports === 1 ? "file" : "files"} and is
            used by <span className="tabular-nums text-ink">{usedBy}</span>.{" "}
            {pinned && onOpen && node.path ? (
              <button type="button" className="btn btn-ghost ml-1 h-7 px-2.5 text-xs" onClick={() => onOpen(node.path!)}>
                Open file
              </button>
            ) : pinned ? (
              "Click again to unpin."
            ) : (
              "Click to pin."
            )}
          </>
        ) : (
          "Hover or focus a file to trace what it imports and what imports it."
        )}
      </p>
      {footnote && <p className="mt-auto text-xs text-faint">{footnote}</p>}
    </div>
  );
}
