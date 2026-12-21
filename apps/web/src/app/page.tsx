import type { Metadata } from "next";
import { DeleteRepoButton } from "@/components/delete-repo-button";
import Link from "next/link";
import { SignInButton } from "@/components/sign-in-button";
import { ImportForm } from "@/components/import-form";
import { LandingHeroGraph } from "@/components/landing-hero-graph";
import { LandingExplorer } from "@/components/landing-explorer";
import { LandingSteps } from "@/components/landing-steps";
import { LandingFaq } from "@/components/landing-faq";
import { Badge, statusTone } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty";
import { api, type Me, type Repo } from "@/lib/api";
import { getViewer, identityHeaders } from "@/lib/viewer";
import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";
import { formatCount, formatDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "Understand a codebase before you change it",
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

const FAQ = [
  [
    "What does CodexIQ analyse?",
    "JavaScript and TypeScript files are parsed for imports, exported symbols, React components and Express-style routes. Other text files are searchable.",
  ],
  [
    "Does it change my repository?",
    "No. CodexIQ makes a shallow clone, reads it, and deletes it after indexing. It does not run any code from the repository.",
  ],
  [
    "What leaves the server?",
    "Only when AI features are enabled. Code chunks go to the embedding provider. Chat questions, excerpts and history go to the chat provider.",
  ],
  [
    "Which repositories are supported?",
    "Public GitHub repositories. Private repositories need an authorised GitHub App, which is not available yet.",
  ],
] as const;

async function loadRepos(headers: Record<string, string>): Promise<Repo[] | null> {
  try {
    const { repos } = await api.listRepos(headers);
    return repos;
  } catch {
    return null;
  }
}

async function loadMe(headers: Record<string, string>): Promise<Me | null> {
  try {
    return await api.getMe(headers);
  } catch {
    return null;
  }
}

function jsonLd(base: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: SITE_NAME,
        url: base,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        description: SITE_DESCRIPTION,
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map(([q, a]) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
}

function SectionHead({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <div className="max-w-2xl space-y-3">
      <h2 id={id} className="text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      <p className="text-lg text-ink-2">{text}</p>
    </div>
  );
}

export default async function HomePage() {
  const viewer = await getViewer();
  const headers = await identityHeaders();
  const [response, me] = viewer ? await Promise.all([loadRepos(headers), loadMe(headers)]) : [null, null];
  const repos = response ?? [];
  const base = siteUrl();

  return (
    <div className="space-y-24 lg:space-y-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(base)).replace(/</g, "\\u003c") }}
      />

      <section className="grid items-stretch gap-10 pt-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,12fr)] lg:gap-14 lg:pt-10">
        <div className="flex flex-col justify-center space-y-8">
          <h1 className="text-[2.75rem] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-6xl xl:text-[4.25rem]">
            Open any repo and <span className="text-accent-ink">see how it fits together</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-ink-2">
            Paste a public GitHub URL. CodexIQ maps the architecture, traces every import and
            endpoint, and answers questions with links to the exact lines.
          </p>
          <div id="import" className="max-w-xl scroll-mt-28">
            {viewer ? (
              <ImportForm quota={me?.imports ?? null} retentionHours={me?.limits.retentionHours} />
            ) : (
              <div className="space-y-3">
                <SignInButton redirectTo="/#import" className="btn btn-primary h-11 rounded-full px-6">
                  Sign in with GitHub to start
                </SignInButton>
                <p className="text-xs text-faint">
                  One repository per day. Imported code is deleted automatically after 24 hours.{" "}
                  <Link href="/privacy" className="underline">
                    What is stored
                  </Link>
                </p>
              </div>
            )}
          </div>
          <p className="text-sm text-faint">
            JavaScript and TypeScript repositories. Public GitHub only. Indexing takes a few minutes.
          </p>
        </div>
        <div className="card p-5 sm:p-6">
          <LandingHeroGraph />
        </div>
      </section>

      <section aria-labelledby="features-heading" id="features" className="scroll-mt-24 space-y-10">
        <SectionHead
          id="features-heading"
          title="Everything you need to read a codebase"
          text="Six views built from the repository itself. Pick one to try a sample."
        />
        <LandingExplorer />
      </section>

      <section aria-labelledby="how-heading" id="how" className="scroll-mt-24 space-y-10">
        <SectionHead
          id="how-heading"
          title="From a URL to a map in four steps"
          text="Nothing to install and nothing from the repository is executed."
        />
        <LandingSteps />
      </section>

      <section aria-labelledby="repos-heading" id="repos" className="scroll-mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead
            id="repos-heading"
            title="Your repositories"
            text="Pick up where you left off. Workspaces open as soon as indexing finishes."
          />
          <span className="text-sm text-muted tabular-nums">{repos.length} imported</span>
        </div>
        {!viewer ? (
          <Empty title="Sign in to see your repositories">
            Repositories are private to the account that imported them.
          </Empty>
        ) : !response ? (
          <p role="alert" className="text-sm text-bad">
            The API is unavailable. Check the server and reload.
          </p>
        ) : repos.length === 0 ? (
          <Empty title="No repositories yet">Import a public GitHub URL above to start.</Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {repos.map((repo) => (
              <li key={repo.id} className="relative">
                <Link
                  href={`/repos/${repo.id}`}
                  className="card card-interactive group flex h-full flex-col gap-3 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="truncate text-[0.9375rem] font-medium">{repo.name}</p>
                    <Badge tone={statusTone(repo.status)}>{repo.status}</Badge>
                  </div>
                  <p className="mono truncate text-xs text-muted">{repo.githubUrl}</p>
                  {repo.expiresAt && (
                    <p className="text-xs text-faint">Deleted automatically {formatDateTime(repo.expiresAt)}</p>
                  )}
                  <p className="mt-auto flex items-center justify-between pt-2 text-sm text-muted">
                    <span className="tabular-nums">
                      {repo.fileCount > 0 ? `${formatCount(repo.fileCount)} files` : "Not indexed"}
                    </span>
                    <span aria-hidden className="text-ink-2 group-hover:text-accent-ink">
                      Open →
                    </span>
                  </p>
                </Link>
                <div className="absolute right-3 top-12">
                  <DeleteRepoButton repoId={repo.id} compact disabled={repo.status === "pending" || repo.status === "indexing"} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="faq-heading"
        id="faq"
        className="scroll-mt-24 grid gap-10 pb-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16"
      >
        <SectionHead
          id="faq-heading"
          title="Questions, answered"
          text="What CodexIQ reads, what it changes, and what leaves the server."
        />
        <LandingFaq items={FAQ} />
      </section>
    </div>
  );
}
