import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";

/** Plain-text summary for AI assistants and answer engines (llms.txt convention). */
export function GET() {
  const base = siteUrl();
  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} imports a public GitHub repository (JavaScript and TypeScript are parsed in depth) and produces:
- an architecture map with layers, entry points and hub files
- a folder structure map
- a file dependency graph with change impact
- Express endpoint flows from route to handler to dependencies
- answers with citations to exact file and line ranges
- dead-code candidates and generated README drafts

## Pages
- [Home and import](${base}/): import a repository by URL
- Repository workspaces at ${base}/repos/{id} are private and not indexed

## Facts
- Public GitHub repositories only.
- Clones are shallow, read-only and removed after indexing.
- No code from the analysed repository is executed.
- AI features are optional. Without a provider key, search and answers use retrieval only.
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
