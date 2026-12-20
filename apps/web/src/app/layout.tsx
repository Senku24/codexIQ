import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SignInButton } from "@/components/sign-in-button";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";
import { BrandMark } from "@/components/brand-mark";
import { UserMenu } from "@/components/user-menu";
import { getViewer } from "@/lib/viewer";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: `${SITE_NAME}: understand a codebase before you change it`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME}: understand a codebase before you change it`,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0a0b09",
  colorScheme: "dark",
};

const NAV = [
  ["Features", "/#features"],
  ["How it works", "/#how"],
  ["Repositories", "/#repos"],
  ["FAQ", "/#faq"],
] as const;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-bg/95 backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-full max-w-[96rem] items-center justify-between gap-4 px-4 sm:px-8">
            <Link
              href="/"
              aria-label={`${SITE_NAME} home`}
              className="flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight"
            >
              <BrandMark size={32} />
              <span>
                Codex<span className="text-accent-ink">IQ</span>
              </span>
            </Link>
            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {NAV.map(([label, href]) => (
                <Link key={href} href={href} className="nav-pill">
                  {label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-3">
              {viewer?.mode === "user" && <UserMenu login={viewer.login} />}
              {viewer ? (
                <Link href="/#import" className="btn btn-primary h-9 px-4">
                  Import a repo
                </Link>
              ) : (
                <SignInButton className="btn btn-primary h-9 px-4">Sign in with GitHub</SignInButton>
              )}
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[96rem] flex-1 px-4 py-8 sm:px-8 sm:py-10">
          {children}
        </main>
        <footer className="mt-auto border-t border-[var(--line)]">
          {/* Bottom padding on small screens and right padding on wide ones keep the floating dock off the text. */}
          <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-4 px-4 py-8 max-md:pb-24 sm:px-8 md:flex-row md:items-start md:gap-12 lg:pr-[26rem]">
            <div className="flex items-center gap-2.5 font-semibold tracking-tight">
              <BrandMark size={24} />
              <span>
                Codex<span className="text-accent-ink">IQ</span>
              </span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-faint">
              Public GitHub repositories only. Imported code is stored for 24 hours, then deleted
              automatically, and you can delete it sooner. Code is sent to an AI provider only when
              that feature is enabled on the server.{" "}
              <Link href="/privacy" className="underline">
                What is stored
              </Link>
            </p>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
