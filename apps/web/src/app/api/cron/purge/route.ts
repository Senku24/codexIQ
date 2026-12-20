/**
 * Daily retention purge. Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`.
 * It forwards to the API's token-only /internal/purge, which also wakes a sleeping Render instance.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  const cron = process.env.CRON_SECRET?.trim();
  if (!cron) return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${cron}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const base = process.env.INTERNAL_API_URL?.replace(/\/$/, "");
  if (!base) return Response.json({ error: "API is not configured" }, { status: 502 });

  const headers = new Headers({ "content-type": "application/json" });
  const secret = process.env.API_SHARED_SECRET?.trim();
  if (secret) headers.set("x-codexiq-token", secret);
  try {
    const res = await fetch(`${base}/internal/purge`, {
      method: "POST",
      headers,
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    const data = await res.json().catch(() => ({}));
    return Response.json({ ok: res.ok, removed: typeof data.removed === "number" ? data.removed : null }, { status: res.ok ? 200 : 502 });
  } catch {
    return Response.json({ error: "API unreachable or timed out" }, { status: 504 });
  }
}
