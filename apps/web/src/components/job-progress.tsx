"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type Job, type Repo } from "@/lib/api";
import { formatCount, formatDateTime } from "@/lib/format";
import { Badge } from "./ui/badge";

const STEPS: { phase: Job["phase"]; label: string; title: string; text: string }[] = [
  { phase: "cloning", label: "Clone", title: "Copying the repository", text: "A shallow, read-only copy from GitHub. Size and file-count limits keep it bounded." },
  { phase: "walking", label: "Walk files", title: "Listing source files", text: "Finding the files worth reading and skipping vendored and generated folders." },
  { phase: "parsing", label: "Parse", title: "Reading the code", text: "Extracting imports, exports, React components and routes from each file." },
  { phase: "embedding", label: "Index", title: "Building the search index", text: "Splitting code into chunks so search and chat can cite exact lines." },
  { phase: "done", label: "Ready", title: "Opening your workspace", text: "The map is ready." },
];

function clock(secs: number) {
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}

export function JobProgress({
  repoId,
  initialRepo,
  onStatus,
}: {
  repoId: string;
  initialRepo: Repo;
  /** Called after every poll with the latest repository status. */
  onStatus?: (status: Repo["status"]) => void;
}) {
  const [repo, setRepo] = useState(initialRepo);
  const [job, setJob] = useState<Job | null>(null);
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSecs((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let alive = true;
    let notified = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function tick() {
      try {
        const [{ repo: r }, { job: j }] = await Promise.all([
          api.getRepo(repoId),
          api.getJob(repoId).catch(() => ({ job: null as unknown as Job })),
        ]);
        if (!alive) return;
        setRepo(r);
        if (j) setJob(j);
        onStatus?.(r.status);
        if (!notified && (r.status === "ready" || r.status === "failed")) {
          notified = true;
          clearInterval(timer);
        }
      } catch {
        // Transient network error: keep polling.
      }
    }

    void tick();
    // Poll until a terminal status is seen, whatever the status was at page load.
    timer = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
    // Only re-run when the repository changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoId]);

  if (repo.status === "ready") {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-[var(--line)] py-3 text-sm">
        <Badge tone="good">Indexed</Badge>
        <span className="tabular-nums text-ink-2">{formatCount(repo.fileCount)} files</span>
        {repo.commitSha && (
          <a
            className="mono text-xs text-muted hover:text-ink"
            href={`${repo.githubUrl}/tree/${repo.commitSha}`}
            target="_blank"
            rel="noreferrer"
          >
            {repo.defaultBranch} · {repo.commitSha.slice(0, 8)}
          </a>
        )}
        {repo.indexedAt && (
          <span className="text-xs text-faint" suppressHydrationWarning>
            {formatDateTime(repo.indexedAt)}
          </span>
        )}
      </div>
    );
  }

  if (repo.status === "failed" || job?.phase === "failed") {
    return (
      <div role="alert" className="card border-[rgba(240,112,127,0.35)] px-5 py-4 text-sm">
        <p className="font-medium text-bad">Indexing failed</p>
        <p className="mt-1 text-muted">{repo.error || job?.error || "Unknown error"}</p>
        <Link href="/#import" className="btn btn-ghost mt-4 h-8 text-xs">
          Import it again
        </Link>
      </div>
    );
  }

  const current = job?.phase ?? "cloning";
  const currentIndex = Math.max(0, STEPS.findIndex((s) => s.phase === current));
  const step = STEPS[currentIndex];
  const pct = Math.min(100, Math.max(job?.progress ?? 0, 0));

  return (
    <div className="card card-pad space-y-7" role="status" aria-live="polite">
      <p className="text-sm text-muted">
        Indexing <span className="mono text-ink">{repo.name}</span>
      </p>

      <ol className="flex" aria-label="Indexing phases">
        {STEPS.map((st, i) => {
          const done = i < currentIndex;
          const active = i === currentIndex;
          return (
            <li
              key={st.phase}
              aria-current={active ? "step" : undefined}
              className="relative flex flex-1 flex-col items-center gap-2 text-center"
            >
              {i < STEPS.length - 1 &&
                (active ? (
                  <svg aria-hidden className="absolute left-1/2 top-[19px] h-1 w-full">
                    <line x1="0" y1="2" x2="100%" y2="2" stroke="var(--accent)" strokeWidth="2" className="edge-flow" />
                  </svg>
                ) : (
                  <span
                    aria-hidden
                    className={`absolute left-1/2 top-[19px] h-0.5 w-full ${done ? "bg-[var(--accent)]" : "bg-[var(--line-strong)]"}`}
                  />
                ))}
              <span
                className={`relative z-10 grid h-10 w-10 place-items-center rounded-full border-2 text-xs transition-colors ${
                  done
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : active
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "border-[var(--line-strong)] bg-[var(--surface-2)] text-faint"
                }`}
              >
                {done ? (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                ) : active ? (
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
                ) : (
                  <span className="mono">{i + 1}</span>
                )}
              </span>
              <span className={`text-xs ${active ? "text-ink" : done ? "text-ink-2" : "text-faint"}`}>{st.label}</span>
            </li>
          );
        })}
      </ol>

      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-lg font-semibold tracking-tight">{step.title}</p>
            <p className="mt-0.5 text-sm text-muted">{step.text}</p>
          </div>
          <p className="shrink-0 text-3xl font-semibold tabular-nums tracking-tight">
            {pct}
            <span className="text-lg text-muted">%</span>
          </p>
        </div>
        <div className="progress-track" aria-hidden>
          <div className="progress-fill" style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
        <p className="text-xs tabular-nums text-faint">
          Elapsed {clock(secs)}. Large repositories take a few minutes.
        </p>
      </div>
    </div>
  );
}
