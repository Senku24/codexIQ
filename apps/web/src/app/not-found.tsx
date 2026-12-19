import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p className="mono text-sm text-faint">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">This page does not exist</h1>
      <p className="text-sm text-muted">
        The repository may have been removed, or the link is incorrect.
      </p>
      <Link href="/" className="btn btn-ghost">
        Back to home
      </Link>
    </section>
  );
}
