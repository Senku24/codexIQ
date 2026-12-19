"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { CloseIcon, MinimizeIcon } from "./icons";

/** Pixels kept clear at the bottom of the viewport for the action dock and its menus. */
export const DOCK_RESERVE = 176;
const EDGE = 8;
const TOP = 72;
const MIN_W = 320;
const MIN_H = 240;

type Geo = { x: number; y: number; w: number; h: number };
type Dir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Drag = { kind: "move" | Dir; sx: number; sy: number; start: Geo };

const HANDLES: Dir[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const HANDLE_STYLE: Record<Dir, CSSProperties> = {
  n: { top: 0, left: 12, right: 12, height: 6, cursor: "ns-resize" },
  s: { bottom: 0, left: 12, right: 12, height: 6, cursor: "ns-resize" },
  e: { right: 0, top: 12, bottom: 12, width: 6, cursor: "ew-resize" },
  w: { left: 0, top: 12, bottom: 12, width: 6, cursor: "ew-resize" },
  ne: { top: 0, right: 0, width: 14, height: 14, cursor: "nesw-resize" },
  sw: { bottom: 0, left: 0, width: 14, height: 14, cursor: "nesw-resize" },
  nw: { top: 0, left: 0, width: 14, height: 14, cursor: "nwse-resize" },
  se: { bottom: 0, right: 0, width: 14, height: 14, cursor: "nwse-resize" },
};

function clamp(v: number, lo: number, hi: number) {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

/** Keeps a window inside the viewport, above the dock reserve, and at or above its minimum size. */
export function clampGeo(g: Geo, vw: number, vh: number): Geo {
  const w = clamp(g.w, MIN_W, vw - EDGE * 2);
  const h = clamp(g.h, MIN_H, vh - DOCK_RESERVE - EDGE);
  return {
    w,
    h,
    x: clamp(g.x, EDGE, vw - EDGE - w),
    y: clamp(g.y, EDGE, vh - DOCK_RESERVE - h),
  };
}

function defaultGeo(vw: number, vh: number): Geo {
  const w = Math.min(440, vw - EDGE * 2);
  const h = Math.min(600, vh - DOCK_RESERVE - TOP);
  return clampGeo({ x: vw - w - 16, y: TOP, w, h }, vw, vh);
}

/**
 * A floating workspace window. Drag the header to move it, drag any edge or corner to resize.
 * It stays inside the viewport and clears the action dock. Children stay mounted while it is
 * hidden, so chat history and search results survive minimize.
 */
export function FloatingWindow({
  title,
  open,
  onMinimize,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onMinimize: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const drag = useRef<Drag | null>(null);

  // Place the window the first time it opens, then keep it inside the viewport.
  useEffect(() => {
    if (!open) return;
    setGeo((prev) => clampGeo(prev ?? defaultGeo(window.innerWidth, window.innerHeight), window.innerWidth, window.innerHeight));
  }, [open]);

  useEffect(() => {
    const onResize = () =>
      setGeo((prev) => (prev ? clampGeo(prev, window.innerWidth, window.innerHeight) : prev));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const begin = (kind: "move" | Dir) => (e: PointerEvent<HTMLElement>) => {
    if (!geo || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, sx: e.clientX, sy: e.clientY, start: geo };
  };

  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    const s = d.start;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let next: Geo;
    if (d.kind === "move") {
      next = { ...s, x: s.x + dx, y: s.y + dy };
    } else {
      const right = s.x + s.w;
      const bottom = s.y + s.h;
      let { x, y, w, h } = s;
      if (d.kind.includes("e")) w = s.w + dx;
      if (d.kind.includes("w")) {
        x = Math.min(s.x + dx, right - MIN_W);
        w = right - x;
      }
      if (d.kind.includes("s")) h = s.h + dy;
      if (d.kind.includes("n")) {
        y = Math.min(s.y + dy, bottom - MIN_H);
        h = bottom - y;
      }
      next = { x, y, w, h };
    }
    setGeo(clampGeo(next, vw, vh));
  };

  const end = () => {
    drag.current = null;
  };

  const handlers = {
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
  };

  return (
    <section
      role="dialog"
      aria-label={title}
      aria-hidden={!open}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onMinimize();
        }
      }}
      className="fixed z-50 flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--line-strong)] bg-[var(--surface)] shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
      style={{
        display: open ? "flex" : "none",
        ...(geo ? { left: geo.x, top: geo.y, width: geo.w, height: geo.h } : {}),
      }}
    >
      <header
        onPointerDown={begin("move")}
        {...handlers}
        className="flex shrink-0 cursor-grab touch-none select-none items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3 active:cursor-grabbing"
      >
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        <div className="flex shrink-0 items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
          <Tooltip>
            <TooltipTrigger
              aria-label={`Minimize ${title}`}
              className="btn btn-quiet h-8 w-8 p-0"
              onClick={onMinimize}
            >
              <MinimizeIcon />
            </TooltipTrigger>
            <TooltipContent>Minimize</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              aria-label={`Close ${title}`}
              className="btn btn-quiet h-8 w-8 p-0"
              onClick={onClose}
            >
              <CloseIcon />
            </TooltipTrigger>
            <TooltipContent>Close</TooltipContent>
          </Tooltip>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>

      {HANDLES.map((dir) => (
        <div
          key={dir}
          aria-hidden
          onPointerDown={begin(dir)}
          {...handlers}
          className="absolute touch-none"
          style={HANDLE_STYLE[dir]}
        >
          {dir === "se" && (
            <span className="absolute bottom-1 right-1 h-2.5 w-2.5 border-b-2 border-r-2 border-[var(--faint)]" />
          )}
        </div>
      ))}
    </section>
  );
}
