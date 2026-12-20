import { NextResponse, type NextRequest } from "next/server";

/**
 * HTTP Basic auth for the whole site, including the /api proxy. This is the access gate
 * for the private preview on Vercel (the Caddy gateway does this job in compose).
 * Credentials come from BASIC_AUTH_USER and BASIC_AUTH_PASSWORD.
 * With neither set: open for local dev and Caddy; closed (503) on Vercel.
 */
function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function middleware(req: NextRequest) {
  const user = process.env.BASIC_AUTH_USER;
  const password = process.env.BASIC_AUTH_PASSWORD;

  if (!user || !password) {
    if (process.env.VERCEL) {
      return new NextResponse("Site is locked: BASIC_AUTH_USER and BASIC_AUTH_PASSWORD are not set.", {
        status: 503,
      });
    }
    return NextResponse.next();
  }

  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const split = decoded.indexOf(":");
      if (split > -1) {
        const okUser = safeEqual(decoded.slice(0, split), user);
        const okPass = safeEqual(decoded.slice(split + 1), password);
        if (okUser && okPass) return NextResponse.next();
      }
    } catch {
      // Malformed header falls through to the challenge.
    }
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="CodexIQ", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
