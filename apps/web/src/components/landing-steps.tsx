"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";

/** "How it works": four steps as tabs. Select one to see what happens and what you get. */
const STEPS = [
  {
    value: "clone",
    title: "Clone",
    happens: [
      "A shallow, read-only copy of the public repository.",
      "Size and file-count limits keep every import bounded.",
      "The clone is deleted once indexing finishes.",
    ],
    you: "A progress bar with the five phases, then the commit that was indexed.",
  },
  {
    value: "parse",
    title: "Parse",
    happens: [
      "JavaScript and TypeScript files are read for imports and exported symbols.",
      "React components and Express-style routes are picked out.",
      "No code from the repository is ever run.",
    ],
    you: "Symbol, import and route counts on the architecture view.",
  },
  {
    value: "index",
    title: "Index",
    happens: [
      "Files are split into chunks and stored in Postgres.",
      "With an embedding key set, each chunk is embedded for search by meaning.",
      "Path, symbol, keyword and vector matches are ranked together.",
    ],
    you: "Search that finds a concept, not only an exact word.",
  },
  {
    value: "explore",
    title: "Explore",
    happens: [
      "Architecture, folder map, dependency graph and endpoint flows open together.",
      "The user flow shows pages and how they link.",
      "Chat answers cite the file and lines they came from.",
    ],
    you: "A workspace you can read in minutes instead of days.",
  },
] as const;

export function LandingSteps() {
  return (
    <Tabs defaultValue="clone" className="space-y-4">
      <TabsList aria-label="Steps" className="grid grid-cols-2 gap-2 border-0 md:grid-cols-4">
        {STEPS.map((s, i) => (
          <TabsTab
            key={s.value}
            value={s.value}
            className="group m-0 flex h-auto items-center gap-3 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-2)] data-[selected]:border-[rgb(var(--accent-rgb)_/_0.55)] data-[selected]:bg-[var(--surface-2)]"
          >
            <span className="mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--line-strong)] text-xs text-muted group-data-[selected]:border-transparent group-data-[selected]:bg-[var(--accent)] group-data-[selected]:text-[var(--accent-fg)]">
              {i + 1}
            </span>
            <span className="text-[0.9375rem] font-medium text-ink-2 group-data-[selected]:text-ink">{s.title}</span>
          </TabsTab>
        ))}
      </TabsList>

      {STEPS.map((s) => (
        <TabsPanel key={s.value} value={s.value} className="p-0">
          <div className="fade-in card grid gap-6 p-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:p-7">
            <div>
              <p className="text-sm font-medium text-ink">What happens</p>
              <ul className="mt-3 space-y-2.5 text-[0.9375rem] text-ink-2">
                {s.happens.map((line) => (
                  <li key={line} className="flex gap-3">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--field)] p-5">
              <p className="text-sm font-medium text-ink">What you get</p>
              <p className="mt-2 text-[0.9375rem] text-ink-2">{s.you}</p>
            </div>
          </div>
        </TabsPanel>
      ))}
    </Tabs>
  );
}
