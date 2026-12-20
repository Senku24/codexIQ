import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "What CodexIQ stores", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-6 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">What {SITE_NAME} stores</h1>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your account</h2>
        <p className="text-ink-2">
          Your GitHub numeric id and username, from signing in with GitHub. No email, no password and no GitHub
          access token is stored. A hashed form of your id is kept in a counter for the daily import and AI limits.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Repositories you import</h2>
        <p className="text-ink-2">
          The text of the source files, the symbols, imports and routes found in them, and your chats about the
          repository. Only you can see them. They are <strong className="text-ink">deleted automatically 24 hours after
          indexing finishes</strong>, and you can delete them yourself at any time from the repository page or with
          &ldquo;Delete all my data&rdquo; in the account menu.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">AI providers</h2>
        <p className="text-ink-2">
          When you ask a question, code excerpts, your recent messages and your question are sent to the AI provider
          configured on the server to write the answer. README polishing sends a draft built from your repository.
          Limits apply per person and per day.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Limits</h2>
        <p className="text-ink-2">One repository import per rolling 24 hours, and a small number of AI answers per day.</p>
      </section>
    </article>
  );
}
