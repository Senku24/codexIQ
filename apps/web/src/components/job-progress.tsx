"use client";

import { useEffect, useState } from "react";
import { api, type Job, type Repo } from "@/lib/api";
import { formatCount, formatDateTime } from "@/lib/format";

const PHASE_LABEL: Record<Job["phase"], string> = {
  cloning: "Cloning repository…",
  walking: "Walking file tree…",
  parsing: "Parsing symbols & routes…",
  embedding: "Chunking & embedding…",
  done: "Indexed",
  failed: "Failed",
};

export function JobProgress({
  repoId,
  initialRepo,
  onTerminal,
}: {
  repoId: string;
  initialRepo: Repo;
  onTerminal?: (status: Repo["status"]) => void;
}) {
  const [repo, setRepo] = useState(initialRepo);
  const [job, setJob] = useState<Job | null>(null);

  useEffect(() => {
    let alive = true;
    let notified = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const alreadyTerminal =
      initialRepo.status === "ready" || initialRepo.status === "failed";

    async function tick() {
      try {
        const [{ repo: r }, { job: j }] = await Promise.all([
          api.getRepo(repoId),
          api.getJob(repoId).catch(() => ({ job: null as unknown as Job })),
        ]);
        if (!alive) return;
        setRepo(r);
        if (j) setJob(j);
        if (!notified && (r.status === "ready" || r.status === "failed")) {
          notified = true;
          onTerminal?.(r.status);
          clearInterval(timer);
        }
      } catch {
        // ignore
      }
    }

    if (alreadyTerminal) {
      void tick();
      return () => {
        alive = false;
      };
    }

    void tick();
    timer = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoId]);

  if (repo.status === "ready") {
    return (
      <div className="glass fade-up flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm">
        <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
        <span className="text-primary">
          Indexed{" "}
          <strong className="text-gradient-static">
            {formatCount(repo.fileCount)}
          </strong>{" "}
          files
        </span>
        {repo.commitSha && (
          <a
            className="font-mono text-cyan-300"
            href={repo.githubUrl + "/tree/" + repo.commitSha}
            target="_blank"
            rel="noreferrer"
          >
            {repo.defaultBranch} · {repo.commitSha.slice(0, 8)}
          </a>
        )}
        {repo.indexedAt && (
          <span className="text-xs text-muted" suppressHydrationWarning>
            · {formatDateTime(repo.indexedAt)}
          </span>
        )}
      </div>
    );
  }

  if (repo.status === "failed" || job?.phase === "failed") {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 shadow-[0_0_24px_rgba(244,63,94,0.15)]">
        {repo.error || job?.error || "Indexing failed"}
      </div>
    );
  }

  const progress = job?.progress ?? 0;
  const label = job ? PHASE_LABEL[job.phase] : "Starting…";

  return (
    <div className="glass-strong fade-up glow-ring rounded-2xl px-4 py-4">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-primary">
          <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400 shadow-[0_0_10px_#a78bfa]" />
          {label}
        </span>
        <span className="font-mono text-xs text-cyan-300">{progress}%</span>
      </div>
      <div className="progress-track">
        <div
          className="progress-fill"
          style={{ width: `${Math.max(progress, 4)}%` }}
        />
      </div>
    </div>
  );
}
