import Link from "next/link";
import { signIn } from "@/auth";
import { authConfigured } from "@/lib/auth-env";

/**
 * Sends the visitor straight to GitHub (no intermediate page). A server action starts the OAuth flow.
 * When sign-in is not configured it falls back to /login, which explains why.
 */
export function SignInButton({
  children,
  className,
  redirectTo = "/",
}: {
  children: React.ReactNode;
  className?: string;
  redirectTo?: string;
}) {
  if (!authConfigured()) {
    return (
      <Link href="/login" className={className}>
        {children}
      </Link>
    );
  }
  return (
    <form
      action={async () => {
        "use server";
        await signIn("github", { redirectTo });
      }}
    >
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
