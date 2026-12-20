import type { NextRequest } from "next/server";

/**
 * Same-origin proxy to the CodexIQ API. The browser only ever calls /api/*; this handler
 * forwards to INTERNAL_API_URL with the shared secret, so the API host needs no CORS
 * and is never contacted from a browser. Basic auth (middleware.ts) runs before this.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };

async function proxy(req: NextRequest, ctx: Ctx): Promise<Response> {
  const base = process.env.INTERNAL_API_URL?.replace(/\/$/, "");
  if (!base) {
    return Response.json({ error: "API is not configured" }, { status: 502 });
  }
  const { path } = await ctx.params;
  const target = `${base}/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;

  const headers = new Headers({ accept: "application/json" });
  const type = req.headers.get("content-type");
  if (type) headers.set("content-type", type);
  const secret = process.env.API_SHARED_SECRET?.trim();
  if (secret) headers.set("x-codexiq-token", secret);

  const hasBody = req.method !== "GET" && req.method !== "HEAD" && req.method !== "DELETE";
  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    const out = new Headers({
      "content-type": upstream.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    });
    for (const h of ["retry-after", "ratelimit-limit", "ratelimit-remaining"]) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch {
    return Response.json({ error: "API unreachable or timed out" }, { status: 504 });
  }
}

export { proxy as GET, proxy as POST, proxy as DELETE };
