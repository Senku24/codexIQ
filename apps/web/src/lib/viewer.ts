import { auth } from "@/auth";
import { authConfigured } from "./auth-env";

/** Server-only. Who is looking at the page: a signed-in GitHub user, the local dev user, or nobody. */
export type Viewer = { mode: "local" } | { mode: "user"; login: string; githubId: string } | null;

export async function getViewer(): Promise<Viewer> {
  if (!authConfigured()) return { mode: "local" };
  const session = await auth();
  if (!session?.githubId || !session.login) return null;
  return { mode: "user", login: session.login, githubId: session.githubId };
}

/** Headers that tell the API who is calling. Sent only from the server, after the session was verified. */
export async function identityHeaders(): Promise<Record<string, string>> {
  const viewer = await getViewer();
  return viewer?.mode === "user"
    ? { "x-codexiq-user-id": viewer.githubId, "x-codexiq-user-login": viewer.login }
    : {};
}
