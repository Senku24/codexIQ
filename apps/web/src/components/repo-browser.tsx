"use client";

import { Review } from "./review";
import { useCallback, useEffect, useState } from "react";
import { api, type FileDetail, type FileMeta, type Repo } from "@/lib/api";
import { FileTree } from "./file-tree";
import { CodeViewer } from "./code-viewer";
import { JobProgress } from "./job-progress";
import { RepoOverview } from "./repo-overview";
import { RepoSearch } from "./repo-search";
import { RepoChat } from "./repo-chat";
import { DependencyGraph } from "./dependency-graph";
import { ApiExplorer } from "./api-explorer";
import { DeadCodePanel } from "./dead-code-panel";
import { DocsPanel } from "./docs-panel";
import { cn } from "@/lib/cn";

type Panel =
  | "review"
  | "chat"
  | "search"
  | "overview"
  | "graph"
  | "apis"
  | "dead"
  | "docs"
  | "browse";

const TABS: { id: Panel; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "search", label: "Search" },
  { id: "overview", label: "Overview" },
  { id: "graph", label: "Graph" },
  { id: "apis", label: "APIs" },
  { id: "review", label: "Review" },
  { id: "dead", label: "Dead code" },
  { id: "docs", label: "Docs" },
  { id: "browse", label: "Browse" },
];

export function RepoBrowser({ repo }: { repo: Repo }) {
  const [line, setLine] = useState<number>();
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [file, setFile] = useState<FileDetail | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(repo.status);
  const [panel, setPanel] = useState<Panel>("chat");

  const loadFiles = useCallback(async () => {
    try {
      const { files: f } = await api.listFiles(repo.id);
      setFiles(f);
      setSelectedPath((prev) => {
        if (prev) return prev;
        if (f.length === 0) return null;
        const readme = f.find((x) =>
          /^readme(\.md)?$/i.test(x.path.split("/").pop() ?? ""),
        );
        return readme?.path ?? f[0].path;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
    }
  }, [repo.id]);

  useEffect(() => {
    if (status === "ready") void loadFiles();
  }, [status, loadFiles]);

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
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load file");
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repo.id, selectedPath]);

  const openFile = useCallback((path: string, line?: number) => {
    setLine(line);
    setSelectedPath(path);
    setPanel("browse");
  }, []);

  const ready = status === "ready";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <JobProgress repoId={repo.id} initialRepo={repo} onTerminal={setStatus} />

      {error && (
        <p className="text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      <div className="glass flex flex-wrap gap-1 rounded-2xl p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setPanel(t.id)}
            className={cn(
              "relative rounded-xl px-2.5 py-2 text-xs font-medium transition-all duration-300 sm:px-3 sm:text-sm",
              panel === t.id
                ? "bg-gradient-to-r from-violet-600/80 to-cyan-600/60 text-white shadow-[0_4px_20px_rgba(139,92,246,0.35)]"
                : "text-muted hover:bg-white/5 hover:text-primary",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div hidden={panel !== "chat"}>
        <RepoChat repoId={repo.id} ready={ready} onOpenFile={openFile} />
      </div>
      {panel === "search" && ready && (
        <RepoSearch repoId={repo.id} onOpenFile={openFile} />
      )}
      {panel === "search" && !ready && (
        <p className="text-sm text-muted">
          Search unlocks when indexing finishes.
        </p>
      )}
      {panel === "overview" && (
        <RepoOverview repoId={repo.id} ready={ready} onOpenFile={openFile} />
      )}
      {panel === "graph" && (
        <DependencyGraph repoId={repo.id} ready={ready} onOpenFile={openFile} />
      )}
      {panel === "apis" && (
        <ApiExplorer repoId={repo.id} ready={ready} onOpenFile={openFile} />
      )}
      {ready && (
        <div hidden={panel !== "review"}>
          <Review files={files} open={openFile} />
        </div>
      )}
      {!ready && panel === "review" && <p>Review available after indexing.</p>}
      {panel === "dead" && (
        <DeadCodePanel repoId={repo.id} ready={ready} onOpenFile={openFile} />
      )}
      {panel === "docs" && <DocsPanel repoId={repo.id} ready={ready} />}

      {panel === "browse" && (
        <div className="glass-strong grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-2xl lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="max-h-[40vh] border-b border-white/10 lg:max-h-none lg:border-b-0 lg:border-r">
            <div className="border-b border-white/10 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Files <span className="text-cyan-300">({files.length})</span>
            </div>
            <FileTree
              files={files}
              selectedPath={selectedPath}
              onSelect={(path) => openFile(path)}
              className="h-[calc(40vh-2.5rem)] lg:h-[calc(100vh-20rem)]"
            />
          </aside>
          <main className="flex min-w-0 min-h-[50vh] flex-col lg:min-h-0">
            {loadingFile && (
              <p className="pulse-soft p-4 text-sm text-muted">Loading file…</p>
            )}
            {!loadingFile && file?.content != null && (
              <>
                {file.symbols && file.symbols.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-b border-white/10 px-3 py-2.5">
                    {file.symbols.slice(0, 24).map((s) => (
                      <span
                        key={s.id}
                        className="badge badge-violet"
                        title={s.signature ?? s.name}
                      >
                        {s.kind} · {s.name}
                      </span>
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
              <p className="p-4 text-sm text-muted">Select a file to view.</p>
            )}
            {!loadingFile && !ready && status !== "failed" && (
              <p className="p-4 text-sm text-muted">
                Waiting for indexing to finish…
              </p>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
