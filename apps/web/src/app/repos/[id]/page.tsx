import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { RepoBrowser } from "@/components/repo-browser";

export default async function RepoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let repo;
  try {
    const data = await api.getRepo(id);
    repo = data.repo;
  } catch {
    notFound();
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col gap-6">
      <div className="fade-up flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/"
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted transition hover:text-cyan-300"
          >
            ← All repositories
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            <span className="text-gradient">{repo.name}</span>
          </h1>
          <a
            href={repo.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-muted transition hover:text-violet-300"
          >
            {repo.githubUrl}
          </a>
        </div>
        <div className="glass rounded-2xl px-4 py-3 text-xs text-muted">
          <p>
            Branch ·{" "}
            <span className="font-medium text-cyan-300">{repo.defaultBranch}</span>
          </p>
          <p className="mt-1 capitalize">
            Status ·{" "}
            <span className="font-medium text-violet-300">{repo.status}</span>
          </p>
        </div>
      </div>

      <RepoBrowser repo={repo} />
    </div>
  );
}
