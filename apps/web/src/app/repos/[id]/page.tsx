import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { identityHeaders } from "@/lib/viewer";
import { RepoBrowser } from "@/components/repo-browser";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const { repo } = await api.getRepo(id, await identityHeaders());
    return {
      title: repo.name,
      description: `Architecture, dependencies, endpoints and cited chat for ${repo.name}.`,
      robots: { index: false, follow: false },
    };
  } catch {
    return { title: "Repository", robots: { index: false, follow: false } };
  }
}

export default async function RepoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let repo;
  try {
    repo = (await api.getRepo(id, await identityHeaders())).repo;
  } catch (err) {
    // Only a missing repository is a 404. Network or server failures go to the error page.
    if (err instanceof Error && err.message === "Repo not found") notFound();
    throw err;
  }

  return <RepoBrowser repo={repo} />;
}
