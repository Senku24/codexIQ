"use client";

import { useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Toggle } from "@ui-sdk/react/toggle";
import { LAYERS, type Layer } from "@/lib/layers";
import { Badge, type Tone } from "./ui/badge";

/**
 * "What you get": six capabilities, each with a small interactive sample.
 * All data here is illustrative and labelled as a sample.
 */

const FEATURES = [
  ["architecture", "Architecture map", "Layers, entry points and the files everything leans on."],
  ["structure", "Folder structure", "A proportional map of folders, coloured by layer."],
  ["impact", "Change impact", "Pick a file and see every file a change could reach."],
  ["endpoints", "Endpoint flows", "Each route, its middleware, handler and dependencies."],
  ["chat", "Cited chat", "Answers that link to the exact file and lines."],
  ["review", "Review aids", "Dead-code candidates and a README draft."],
] as const;

export function LandingExplorer() {
  return (
    <Tabs defaultValue="architecture" orientation="vertical" className="grid gap-4 lg:grid-cols-[21rem_minmax(0,1fr)]">
      <TabsList aria-label="Capabilities" className="flex flex-col gap-1.5 border-0">
        {FEATURES.map(([value, title, text]) => (
          <TabsTab
            key={value}
            value={value}
            className="group m-0 flex h-auto flex-col items-start gap-0.5 rounded-[var(--radius)] border border-transparent px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)] data-[selected]:border-[var(--line-strong)] data-[selected]:bg-[var(--surface-2)]"
          >
            <span className="text-[0.9375rem] font-medium text-ink-2 group-data-[selected]:text-ink">{title}</span>
            <span className="text-sm font-normal text-muted">{text}</span>
          </TabsTab>
        ))}
      </TabsList>

      <div className="card min-h-[26rem] p-5 sm:p-6">
        <TabsPanel className="p-0" value="architecture"><Frame><Architecture /></Frame></TabsPanel>
        <TabsPanel className="p-0" value="structure"><Frame><Structure /></Frame></TabsPanel>
        <TabsPanel className="p-0" value="impact"><Frame><Impact /></Frame></TabsPanel>
        <TabsPanel className="p-0" value="endpoints"><Frame><Endpoints /></Frame></TabsPanel>
        <TabsPanel className="p-0" value="chat"><Frame><Chat /></Frame></TabsPanel>
        <TabsPanel className="p-0" value="review"><Frame><Review /></Frame></TabsPanel>
      </div>
    </Tabs>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="fade-in flex min-h-[23rem] flex-col gap-5">
      <div className="flex-1">{children}</div>
      <p className="text-xs text-faint">Sample output. Your results come from the repository you import.</p>
    </div>
  );
}

/* 1. Architecture */
const LAYER_COUNTS: [Layer, number][] = [
  ["ui", 19],
  ["http", 8],
  ["core", 31],
  ["data", 12],
  ["tests", 14],
  ["docs", 7],
];

function Architecture() {
  const [hot, setHot] = useState<Layer | null>(null);
  const total = LAYER_COUNTS.reduce((n, [, c]) => n + c, 0);
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium">Layers</p>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[var(--surface-3)]" role="img" aria-label="Files by layer">
          {LAYER_COUNTS.map(([layer, count]) => (
            <div
              key={layer}
              className="bar-grow h-full transition-opacity"
              style={{ width: `${(count / total) * 100}%`, background: LAYERS[layer].color, opacity: hot && hot !== layer ? 0.25 : 1 }}
            />
          ))}
        </div>
        <ul className="mt-4 grid gap-1 sm:grid-cols-2">
          {LAYER_COUNTS.map(([layer, count]) => (
            <li key={layer}>
              <button
                type="button"
                onPointerEnter={() => setHot(layer)}
                onPointerLeave={() => setHot(null)}
                onFocus={() => setHot(layer)}
                onBlur={() => setHot(null)}
                className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-sm hover:bg-[var(--surface-2)]"
              >
                <span className="dot" style={{ color: LAYERS[layer].color }} aria-hidden />
                <span className="flex-1 text-ink-2">{LAYERS[layer].label}</span>
                <span className="tabular-nums text-muted">{count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-sm font-medium">Hub files</p>
        <p className="text-xs text-muted">Imported most often. A change here reaches the most code.</p>
        <ul className="mt-3 space-y-2">
          {[
            ["lib/db.ts", 14],
            ["lib/api.ts", 11],
            ["lib/config.ts", 7],
          ].map(([file, n]) => (
            <li key={file} className="flex items-center gap-3 text-sm">
              <span className="mono w-32 shrink-0 truncate text-ink-2">{file}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                <span className="bar-grow block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(Number(n) / 14) * 100}%` }} />
              </span>
              <span className="w-6 text-right tabular-nums text-muted">{n}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 2. Structure: a hand-laid treemap */
const TILES: { name: string; files: number; layer: Layer; box: [number, number, number, number] }[] = [
  { name: "components", files: 19, layer: "ui", box: [0, 0, 46, 62] },
  { name: "lib", files: 14, layer: "core", box: [46, 0, 30, 62] },
  { name: "indexer", files: 9, layer: "core", box: [76, 0, 24, 62] },
  { name: "routes", files: 8, layer: "http", box: [0, 62, 30, 38] },
  { name: "prisma", files: 12, layer: "data", box: [30, 62, 24, 38] },
  { name: "tests", files: 14, layer: "tests", box: [54, 62, 26, 38] },
  { name: "docs", files: 7, layer: "docs", box: [80, 62, 20, 38] },
];

function Structure() {
  const [hot, setHot] = useState<string | null>(null);
  const tile = TILES.find((t) => t.name === hot);
  return (
    <div className="space-y-4">
      <div className="relative h-72 w-full overflow-hidden rounded-[var(--radius)]">
        {TILES.map((t) => {
          const [x, y, w, h] = t.box;
          const on = hot === t.name;
          return (
            <button
              key={t.name}
              type="button"
              onPointerEnter={() => setHot(t.name)}
              onPointerLeave={() => setHot(null)}
              onFocus={() => setHot(t.name)}
              onBlur={() => setHot(null)}
              className="absolute p-[2px] text-left"
              style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
              aria-label={`${t.name}, ${t.files} files, ${LAYERS[t.layer].label}`}
            >
              <span
                className="flex h-full w-full flex-col justify-between rounded-[8px] border p-2.5 transition-colors"
                style={{
                  borderColor: on ? LAYERS[t.layer].color : "rgba(255,255,255,0.08)",
                  background: `color-mix(in oklab, ${LAYERS[t.layer].color} ${on ? 26 : 14}%, var(--surface))`,
                }}
              >
                <span className="mono text-xs text-ink">{t.name}/</span>
                <span className="text-xs tabular-nums text-ink-2">{t.files} files</span>
              </span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-muted">
        {tile ? (
          <>
            <span className="mono text-ink">{tile.name}/</span> holds {tile.files} files in the {LAYERS[tile.layer].label} layer.
          </>
        ) : (
          "Tile area is file count. Colour is the layer the folder mostly belongs to."
        )}
      </p>
    </div>
  );
}

/* 3. Change impact */
const IMPACT: Record<string, string[]> = {
  "lib/db.ts": ["routes/repos.ts", "routes/chat.ts", "chat/rag.ts", "search/hybrid.ts", "indexer/pipeline.ts", "analysis/flows.ts", "index.ts"],
  "lib/config.ts": ["index.ts", "lib/db.ts", "lib/llm.ts", "indexer/pipeline.ts"],
  "chat/rag.ts": ["routes/chat.ts", "index.ts"],
  "routes/chat.ts": ["index.ts"],
};

function Impact() {
  const files = Object.keys(IMPACT);
  const [file, setFile] = useState(files[0]);
  const hit = IMPACT[file];
  return (
    <div className="grid gap-6 sm:grid-cols-[14rem_minmax(0,1fr)]">
      <div role="radiogroup" aria-label="Pick a file" className="space-y-1">
        {files.map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={f === file}
            onClick={() => setFile(f)}
            className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-transparent px-3 py-2 text-left text-sm text-ink-2 hover:bg-[var(--surface-2)] aria-checked:border-[var(--line-strong)] aria-checked:bg-[var(--surface-2)] aria-checked:text-ink"
          >
            <span className="mono truncate">{f}</span>
            <span className="tabular-nums text-muted">{IMPACT[f].length}</span>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        <p className="text-sm text-ink-2" aria-live="polite">
          Changing <span className="mono text-ink">{file}</span> can reach{" "}
          <span className="tabular-nums text-ink">{hit.length}</span> {hit.length === 1 ? "file" : "files"}.
        </p>
        <ul key={file} className="fade-in flex flex-wrap gap-2">
          {hit.map((h) => (
            <li key={h} className="mono rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-ink-2">
              {h}
            </li>
          ))}
        </ul>
        <p className="text-xs text-faint">Counts every file with an import path to this one. Runtime use can differ.</p>
      </div>
    </div>
  );
}

/* 4. Endpoints */
const ROUTES = [
  { m: "GET", path: "/repos/:id/graph", chain: ["responseCache", "route()", "getGraph", "lib/db.ts"] },
  { m: "POST", path: "/repos/:id/chat", chain: ["rateLimit", "route()", "chat/rag.ts", "lib/llm.ts"] },
  { m: "GET", path: "/repos/:id/search", chain: ["rateLimit", "route()", "search/hybrid.ts", "lib/embeddings.ts"] },
  { m: "POST", path: "/repos", chain: ["rateLimit", "route()", "indexer/pipeline.ts", "lib/db.ts"] },
];

function Endpoints() {
  const [i, setI] = useState(1);
  const r = ROUTES[i];
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Pick an endpoint" className="space-y-1">
        {ROUTES.map((x, idx) => (
          <button
            key={x.path + x.m}
            type="button"
            role="radio"
            aria-checked={idx === i}
            onClick={() => setI(idx)}
            className="flex w-full items-center gap-3 rounded-[8px] border border-transparent px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)] aria-checked:border-[var(--line-strong)] aria-checked:bg-[var(--surface-2)]"
          >
            <Badge tone={x.m === "GET" ? "good" : "accent"} className="w-14 justify-center">{x.m}</Badge>
            <span className="mono text-ink-2">{x.path}</span>
          </button>
        ))}
      </div>
      <ol key={i} className="fade-in flex flex-wrap items-center gap-x-2 gap-y-3" aria-label="Request flow">
        {r.chain.map((step, idx) => (
          <li key={step} className="flex items-center gap-2">
            <span className="mono rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-ink">{step}</span>
            {idx < r.chain.length - 1 && <span aria-hidden className="text-faint">→</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* 5. Cited chat */
const SOURCES = {
  a: { file: "search/hybrid.ts", lines: "42 to 58", code: ["const [paths, symbols, keywords] = await Promise.all([", "  pathMatches(repoId, q),", "  symbolMatches(repoId, q),", "  keywordMatches(repoId, q),", "]);"] },
  b: { file: "lib/embeddings.ts", lines: "12 to 30", code: ["export async function embedQuery(q: string) {", "  const provider = pickProvider();", "  return provider.embed([q]);", "}"] },
} as const;

function Chat() {
  const [src, setSrc] = useState<keyof typeof SOURCES>("a");
  const s = SOURCES[src];
  return (
    <div className="space-y-4">
      <div className="ml-auto max-w-sm rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface-3)] px-4 py-2.5 text-sm">
        How does search rank results?
      </div>
      <div className="max-w-xl rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-sm leading-relaxed text-ink-2">
        Path, symbol and keyword matches run together{" "}
        <button type="button" className="cite" onClick={() => setSrc("a")} aria-pressed={src === "a"}>hybrid.ts:42</button>, then a
        vector match is added when an embedding key is set{" "}
        <button type="button" className="cite" onClick={() => setSrc("b")} aria-pressed={src === "b"}>embeddings.ts:12</button>.
      </div>
      <figure key={src} className="fade-in overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-[var(--field)]">
        <figcaption className="flex items-center justify-between border-b border-[var(--line)] px-3 py-1.5 text-xs text-muted">
          <span className="mono">{s.file}</span>
          <span>lines {s.lines}</span>
        </figcaption>
        <pre className="mono overflow-x-auto px-3 py-2.5 text-xs leading-6 text-ink-2">{s.code.join("\n")}</pre>
      </figure>
    </div>
  );
}

/* 6. Review aids */
const DEAD: { file: string; reason: string; level: "High" | "Medium" }[] = [
  { file: "lib/legacy-format.ts", reason: "No file imports it", level: "High" },
  { file: "components/old-banner.tsx", reason: "No file imports it", level: "High" },
  { file: "lib/slug.ts: slugify", reason: "Exported, never used", level: "Medium" },
  { file: "analysis/metrics.ts: round2", reason: "Name appears only in its own file", level: "Medium" },
];

function Review() {
  const [levels, setLevels] = useState<Set<string>>(() => new Set(["High", "Medium"]));
  const rows = DEAD.filter((d) => levels.has(d.level));
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Confidence" className="flex gap-1.5">
        {["High", "Medium"].map((l) => (
          <Toggle
            key={l}
            className="chip"
            pressed={levels.has(l)}
            onPressedChange={(on) =>
              setLevels((prev) => {
                const next = new Set(prev);
                if (on) next.add(l);
                else next.delete(l);
                return next;
              })
            }
          >
            {l} confidence
          </Toggle>
        ))}
      </div>
      <ul className="divide-y divide-[var(--line)] rounded-[var(--radius)] border border-[var(--line)]">
        {rows.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Turn a level back on to see candidates.</li>}
        {rows.map((d) => {
          const tone: Tone = d.level === "High" ? "warn" : "neutral";
          return (
            <li key={d.file} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="mono block truncate text-ink">{d.file}</span>
                <span className="text-xs text-muted">{d.reason}</span>
              </span>
              <Badge tone={tone}>{d.level}</Badge>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">Candidates, not verdicts. Check dynamic imports before deleting.</p>
    </div>
  );
}
