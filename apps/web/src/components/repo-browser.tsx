"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { api, warmRepo, type FileDetail, type FileMeta, type Repo } from "@/lib/api";
import { Badge, statusTone } from "./ui/badge";
import { JobProgress } from "./job-progress";
import { ArchitectureMap } from "./architecture-map";
import { FolderMap } from "./folder-map";
import { FlowMap } from "./flow-map";
import { DependencyGraph } from "./dependency-graph";
import { ApiExplorer } from "./api-explorer";
import { RepoChat } from "./repo-chat";
import { RepoSearch } from "./repo-search";
import { Review } from "./review";
import { DeadCodePanel } from "./dead-code-panel";
import { DocsPanel } from "./docs-panel";
import { FileTree } from "./file-tree";
import { CodeViewer } from "./code-viewer";
import { DeleteRepoButton } from "./delete-repo-button";
import { ExpiryNotice } from "./expiry-notice";
import { LandingHeroGraph } from "./landing-hero-graph";
import { ActionDock, type OverlayId } from "./action-dock";
import { FloatingWindow } from "./floating-window";
import {
  ArrowLeftIcon,
  ExternalIcon,
  FileTextIcon,
  FolderIcon,
  GraphIcon,
  GridIcon,
  LayersIcon,
  PlugIcon,
  RouteIcon,
} from "./icons";

export type Panel =
  | "architecture"
  | "structure"
  | "flow"
  | "dependencies"
  | "endpoints"
  | "docs"
  | "browse";

const NAV: {
  group: string;
  items: { id: Panel; label: string; desc: string; icon: ComponentType<{ className?: string }> }[];
}[] = [
  {
    group: "Understand",
    items: [
      { id: "architecture", label: "Architecture", desc: "How the code is organised: layers, the files that start everything, and the files everything leans on.", icon: LayersIcon },
      { id: "flow", label: "User flow", desc: "How a visitor moves through the app, from pages to API calls.", icon: RouteIcon },
      { id: "structure", label: "Structure", desc: "Every folder sized by file count and coloured by layer.", icon: GridIcon },
      { id: "dependencies", label: "Dependencies", desc: "Who imports whom. Expand a group to list its files, then select one to trace it.", icon: GraphIcon },
      { id: "endpoints", label: "Endpoints", desc: "Each route, its handler and the files it depends on.", icon: PlugIcon },
    ],
  },
  {
    group: "Source",
    items: [
      { id: "browse", label: "Browse files", desc: "Read any indexed file, with its symbols one click away.", icon: FolderIcon },
      { id: "docs", label: "README draft", desc: "A README built from the index. Copy it or download it.", icon: FileTextIcon },
    ],
  },
];

const UP_NEXT: Panel[] = ["architecture", "dependencies", "endpoints"];

const PANELS = NAV.flatMap((g) => g.items.map((i) => i.id));

const OVERLAY_TITLES: Record<OverlayId, string> = {
  chat: "Chat",
  search: "Search",
  reports: "Reports",
  dead: "Dead code",
};

export function RepoBrowser({ repo }: { repo: Repo }) {
  const [line, setLine] = useState<number>();
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [file, setFile] = useState<FileDetail | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(repo.status);
  const [panel, setPanel] = useState<Panel>("architecture");
  // One window is active at a time. Opening another moves the current one to the dock.
  const [win, setWin] = useState<{ active: OverlayId | null; parked: OverlayId[] }>({
    active: null,
    parked: [],
  });
  // Windows mount on first open and then stay mounted, so chat history survives close and minimize.
  const [opened, setOpened] = useState<Set<OverlayId>>(() => new Set());

  // Deep links: #dependencies, #browse and so on.
  useEffect(() => {
    const fromHash = window.location.hash.slice(1) as Panel;
    if (PANELS.includes(fromHash)) setPanel(fromHash);
  }, []);

  const choose = useCallback((next: Panel) => {
    setPanel(next);
    window.history.replaceState(null, "", `#${next}`);
  }, []);

  const loadFiles = useCallback(async () => {
    try {
      const { files: f } = await api.listFiles(repo.id);
      setFiles(f);
      setSelectedPath((prev) => {
        if (prev) return prev;
        if (f.length === 0) return null;
        const readme = f.find((x) => /^readme(\.md)?$/i.test(x.path.split("/").pop() ?? ""));
        return readme?.path ?? f[0].path;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
    }
  }, [repo.id]);

  useEffect(() => {
    if (status === "ready") void loadFiles();
  }, [status, loadFiles]);

  // Once indexed, fetch the heavy read-only endpoints in the background. Tab switches then hit the server cache.
  useEffect(() => {
    if (status === "ready") warmRepo(repo.id);
  }, [status, repo.id]);

  useEffect(() => {
    if (!selectedPath) {
      setFile(null);
      return;
    }
    let cancelled = false;
    setError(null);
    setFile(null);
    setLoadingFile(true);
    api
      .getFile(repo.id, selectedPath)
      .then(({ file: f }) => {
        if (!cancelled) setFile(f);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load file");
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repo.id, selectedPath]);

  const openFile = useCallback(
    (path: string, lineNo?: number) => {
      setLine(lineNo);
      setSelectedPath(path);
      choose("browse");
    },
    [choose],
  );

  const openOverlay = useCallback((id: OverlayId) => {
    setOpened((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    setWin(({ active, parked }) => ({
      active: id,
      parked: [...parked.filter((x) => x !== id), ...(active && active !== id ? [active] : [])],
    }));
  }, []);

  const minimizeWindow = useCallback(
    () =>
      setWin(({ active, parked }) =>
        active ? { active: null, parked: [...parked.filter((x) => x !== active), active] } : { active, parked },
      ),
    [],
  );

  const closeWindow = useCallback(
    (id: OverlayId) =>
      setWin(({ active, parked }) => ({
        active: active === id ? null : active,
        parked: parked.filter((x) => x !== id),
      })),
    [],
  );

  const ready = status === "ready";
  const busy = status === "pending" || status === "indexing";
  const current = NAV.flatMap((g) => g.items).find((i) => i.id === panel);

  const renderWindow = (id: OverlayId, body: React.ReactNode) =>
    opened.has(id) && (
      <FloatingWindow
        key={id}
        title={OVERLAY_TITLES[id]}
        open={win.active === id}
        onMinimize={minimizeWindow}
        onClose={() => closeWindow(id)}
      >
        {body}
      </FloatingWindow>
    );

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/#repos"
            aria-label="All repositories"
            className="btn btn-ghost h-10 w-10 shrink-0 rounded-full p-0"
          >
            <ArrowLeftIcon />
          </Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{repo.name}</h1>
              <Badge tone={statusTone(status)}>{status}</Badge>
            </div>
            <p className="mono truncate text-xs text-muted">{repo.githubUrl.replace("https://", "")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={repo.githubUrl} target="_blank" rel="noreferrer" className="btn btn-ghost rounded-full">
            View on GitHub
            <ExternalIcon className="text-muted" />
          </a>
          <DeleteRepoButton repoId={repo.id} disabled={busy} />
        </div>
      </header>

      <ExpiryNotice expiresAt={repo.expiresAt} />

      <div className={busy ? "grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : undefined}>
        <div className="space-y-6">
          <JobProgress repoId={repo.id} initialRepo={repo} onStatus={setStatus} />
          {busy && (
            <section aria-labelledby="upnext-heading" className="card card-pad fade-in space-y-4">
              <h2 id="upnext-heading" className="font-semibold">Ready when indexing finishes</h2>
              <ul className="space-y-3">
                {UP_NEXT.map((id) => {
                  const item = NAV.flatMap((g) => g.items).find((i) => i.id === id)!;
                  return (
                    <li key={id} className="flex items-start gap-3">
                      <item.icon className="mt-0.5 shrink-0 text-accent-ink" />
                      <div>
                        <p className="text-sm font-medium">{item.label}</p>
                        <p className="text-sm text-muted">{item.desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
        {busy && (
          <div className="card card-pad fade-in">
            <LandingHeroGraph footnote="A sample of the map you are about to get. Try it while indexing runs." />
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}

      {ready && (
      <div className="fade-in grid gap-8 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Workspace" className="lg:sticky lg:top-24 lg:self-start">
          <div className="-mx-1 flex gap-4 overflow-x-auto pb-1 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible">
            {NAV.map((group) => (
              <div key={group.group} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
                <p className="nav-group-label hidden lg:block">{group.group}</p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="nav-item"
                    aria-current={panel === item.id ? "true" : undefined}
                    onClick={() => choose(item.id)}
                  >
                    <item.icon />
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </nav>

        <section aria-label={current?.label} className="min-w-0 space-y-6">
          {current && (
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{current.label}</h2>
              <p className="max-w-3xl text-sm text-muted">{current.desc}</p>
            </div>
          )}
          {panel === "architecture" && (
            <ArchitectureMap repoId={repo.id} ready={ready} onOpenFile={openFile} onShowPanel={choose} />
          )}
          {panel === "flow" && (
            <FlowMap
              repoId={repo.id}
              ready={ready}
              onOpenFile={openFile}
              onShowDependencies={() => choose("dependencies")}
            />
          )}
          {panel === "structure" && <FolderMap files={files} ready={ready} onOpenFile={openFile} />}
          {panel === "dependencies" && (
            <DependencyGraph repoId={repo.id} ready={ready} onOpenFile={openFile} />
          )}
          {panel === "endpoints" && (
            <ApiExplorer repoId={repo.id} ready={ready} onOpenFile={openFile} />
          )}
          {panel === "docs" && <DocsPanel repoId={repo.id} ready={ready} />}

          {panel === "browse" && (
            <div className="card grid min-h-[60vh] overflow-hidden lg:grid-cols-[17rem_minmax(0,1fr)]">
              <aside className="flex max-h-[40vh] flex-col border-b border-[var(--line)] lg:max-h-none lg:border-b-0 lg:border-r">
                <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2.5 text-xs text-muted">
                  <span>Files</span>
                  <span className="tabular-nums">{files.length}</span>
                </div>
                <FileTree
                  files={files}
                  selectedPath={selectedPath}
                  onSelect={(path) => openFile(path)}
                  className="min-h-0 flex-1 overflow-auto"
                />
              </aside>
              <div className="flex min-h-[50vh] min-w-0 flex-col">
                {loadingFile && <p className="p-4 text-sm text-muted">Loading file…</p>}
                {!loadingFile && file?.content != null && (
                  <>
                    {file.symbols && file.symbols.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-b border-[var(--line)] px-4 py-3">
                        {file.symbols.slice(0, 30).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            className="badge hover:text-ink"
                            title={s.signature ?? s.name}
                            onClick={() => setLine(s.startLine)}
                          >
                            <span className="text-faint">{s.kind}</span> {s.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <CodeViewer
                      line={line}
                      content={file.content}
                      language={file.language}
                      path={file.path}
                    />
                  </>
                )}
                {!loadingFile && !file && ready && (
                  <p className="p-4 text-sm text-muted">Select a file to read it.</p>
                )}
                {!loadingFile && !ready && status !== "failed" && (
                  <p className="p-4 text-sm text-muted">Waiting for indexing to finish…</p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {renderWindow("chat", <RepoChat repoId={repo.id} ready={ready} onOpenFile={openFile} />)}
      {renderWindow(
        "search",
        ready ? (
          <RepoSearch repoId={repo.id} onOpenFile={openFile} />
        ) : (
          <p className="text-sm text-muted">Search opens when indexing finishes.</p>
        ),
      )}
      {renderWindow(
        "reports",
        ready ? (
          <Review files={files} onOpenFile={openFile} />
        ) : (
          <p className="text-sm text-muted">Reports open when indexing finishes.</p>
        ),
      )}
      {renderWindow("dead", <DeadCodePanel repoId={repo.id} ready={ready} onOpenFile={openFile} />)}

      <ActionDock
        disabled={!ready}
        onOpen={openOverlay}
        minimized={win.parked.map((id) => ({ id, title: OVERLAY_TITLES[id] }))}
        onRestore={openOverlay}
      />
    </div>
  );
}
