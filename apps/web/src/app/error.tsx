"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-sm text-muted">
        The page could not be displayed. Retry, or return home and try again.
      </p>
      {error.digest && <p className="mono text-xs text-faint">Reference {error.digest}</p>}
      <div className="flex justify-center gap-2">
        <button type="button" onClick={reset} className="btn btn-primary">
          Retry
        </button>
        <a href="/" className="btn btn-ghost">
          Home
        </a>
      </div>
    </section>
  );
}
