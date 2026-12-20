/**
 * Whether GitHub sign-in is configured. Pure env check, safe in the edge middleware.
 * When it is not: local development and the Caddy preview stay open, and Vercel returns 503.
 */
export function authConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.AUTH_SECRET?.trim() && env.AUTH_GITHUB_ID?.trim() && env.AUTH_GITHUB_SECRET?.trim());
}

/** Paths anyone may open without signing in. Everything else needs a session. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/" || pathname === "/login" || pathname === "/privacy") return true;
  if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/cron/")) return true;
  return [
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/manifest.webmanifest",
    "/icon.svg",
    "/apple-icon",
    "/opengraph-image",
  ].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Only same-site paths are allowed as a post-login destination (no open redirect). */
export function safeCallback(value: string | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";
}
