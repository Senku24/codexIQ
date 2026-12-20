/** Public site origin, used for canonical URLs, sitemap and Open Graph. */
export const SITE_NAME = "CodexIQ";
export const SITE_DESCRIPTION =
  "CodexIQ maps a public GitHub repository: architecture, folder structure, dependency graph, API endpoints and cited answers about the code.";

export function siteUrl(): string {
  // On Vercel, fall back to the production domain so no extra variable is needed.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (vercel ? `https://${vercel}` : "http://localhost:3000");
  return raw.replace(/\/$/, "");
}
