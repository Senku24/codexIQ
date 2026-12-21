import GitHub from "next-auth/providers/github";
import type { NextAuthConfig } from "next-auth";

declare module "next-auth" {
  interface Session {
    githubId?: string;
    login?: string;
  }
}

/**
 * Edge-safe Auth.js config (used by the middleware too). GitHub is the only provider; it reads
 * AUTH_GITHUB_ID and AUTH_GITHUB_SECRET from the environment. Sessions are signed cookies (JWT):
 * no session tables. Only the GitHub id and login are kept.
 */
export const authConfig = {
  // read:user is enough for the numeric id and login. The Auth.js default also asks for user:email, which we do not use.
  providers: [GitHub({ authorization: { params: { scope: "read:user" } } })],
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  trustHost: true,
  callbacks: {
    jwt({ token, profile }) {
      if (profile) {
        token.githubId = String(profile.id);
        token.login = String(profile.login);
      }
      return token;
    },
    session({ session, token }) {
      session.githubId = typeof token.githubId === "string" ? token.githubId : undefined;
      session.login = typeof token.login === "string" ? token.login : undefined;
      return session;
    },
  },
} satisfies NextAuthConfig;
