import { NextResponse, type NextFetchEvent, type NextMiddleware, type NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import { authConfigured, isPublicPath } from "./lib/auth-env";

/**
 * Sign-in gate. Public: the landing page, /login, /privacy, SEO files, /api/auth and /api/cron
 * (which has its own secret). Everything else, including the /api proxy, needs a GitHub session.
 * Without sign-in configured: open for local development and the Caddy preview, locked (503) on Vercel.
 */
const guarded = NextAuth(authConfig).auth((req) => {
  const { pathname, search } = req.nextUrl;
  if (isPublicPath(pathname) || req.auth) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const url = new URL("/login", req.nextUrl.origin);
  url.searchParams.set("callbackUrl", pathname + search);
  return NextResponse.redirect(url);
}) as unknown as NextMiddleware;

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (!authConfigured()) {
    if (process.env.VERCEL) {
      return new NextResponse("Sign-in is not configured: set AUTH_SECRET, AUTH_GITHUB_ID and AUTH_GITHUB_SECRET.", {
        status: 503,
      });
    }
    return NextResponse.next();
  }
  return guarded(req, event);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
