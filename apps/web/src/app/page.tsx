import Link from "next/link";
import { ImportForm } from "@/components/import-form";
import { api, type Repo } from "@/lib/api";

async function loadRepos(): Promise<Repo[] | null> {
  try {
    const { repos } = await api.listRepos();
    return repos;
  } catch {
    return null;
  }
}

function statusStyle(status: Repo["status"]) {
  if (status === "ready") return "badge-mint";
  if (status === "failed") return "badge-pink";
  return "badge-amber";
}

export default async function HomePage() {
  const response = await loadRepos();
  const repos = response ?? [];

  return (
    <div className="space-y-12">
      <section className="fade-up max-w-2xl space-y-5">
        <p className="badge badge-cyan w-fit">AI codebase intelligence</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          <span className="text-gradient">Understand any codebase</span>
          <br />
          <span className="text-primary/90">in minutes, not weeks.</span>
        </h1>
        <p className="text-base leading-relaxed text-muted md:text-lg">
          Import a public GitHub repository. Follow dependencies, ask questions
          with source citations, and see which files a change could affect.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {["Import", "Parse", "Search", "Chat", "Graph", "Docs"].map(
            (step, i) => (
              <span
                key={step}
                className="glass rounded-full px-3 py-1 text-xs text-muted"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
                {step}
              </span>
            ),
          )}
        </div>
      </section>

      <section className="fade-up fade-up-delay-1 glow-ring max-w-2xl rounded-2xl glass-strong p-6 md:p-8">
        <ImportForm />
      </section>

      <section className="fade-up fade-up-delay-2 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-wide text-primary">
            Repositories
          </h2>
          <span className="badge badge-violet">{repos.length} total</span>
        </div>
        {!response ? (
          <p role="alert">
            The API is unavailable. Check the server and reload.
          </p>
        ) : repos.length === 0 ? (
          <p className="glass rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center text-sm text-muted">
            No repos yet. Import a public GitHub URL above.
          </p>
        ) : (
          <ul className="space-y-2">
            {repos.map((repo, i) => (
              <li
                key={repo.id}
                className="fade-up"
                style={{ animationDelay: `${0.05 * i}s` }}
              >
                <Link
                  href={`/repos/${repo.id}`}
                  className="glass glass-hover flex items-center gap-3 rounded-2xl px-4 py-3.5"
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_10px_currentColor] ${
                      repo.status === "ready"
                        ? "bg-emerald-400 text-emerald-400"
                        : repo.status === "failed"
                          ? "bg-rose-400 text-rose-400"
                          : "bg-amber-400 text-amber-400 pulse-soft"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{repo.name}</p>
                    <p className="truncate text-xs text-muted">
                      {repo.githubUrl}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`badge ${statusStyle(repo.status)}`}>
                      {repo.status}
                    </span>
                    {repo.fileCount > 0 && (
                      <p className="mt-1 text-[11px] text-muted">
                        {repo.fileCount.toLocaleString()} files
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
