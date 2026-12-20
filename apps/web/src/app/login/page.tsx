import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { authConfigured, safeCallback } from "@/lib/auth-env";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const { callbackUrl, error } = await searchParams;
  const next = safeCallback(callbackUrl);
  if (await getViewer()) redirect(next);

  return (
    <div className="mx-auto max-w-md space-y-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Sign in to CodexIQ</h1>
      <p className="text-ink-2">
        Sign in with GitHub to map a repository. CodexIQ stores only your GitHub id and username, and the
        repositories you import for 24 hours. See <a className="underline" href="/privacy">what is stored</a>.
      </p>
      {error && (
        <p role="alert" className="text-sm text-bad">
          Sign-in did not complete. Try again.
        </p>
      )}
      {authConfigured() ? (
        <form
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: next });
          }}
        >
          <button type="submit" className="btn btn-primary h-11 rounded-full px-6">
            Continue with GitHub
          </button>
        </form>
      ) : (
        <p role="alert" className="text-sm text-bad">
          Sign-in is not configured on this server.
        </p>
      )}
    </div>
  );
}
