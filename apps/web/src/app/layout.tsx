import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "CodexIQ",
  description: "Understand any codebase in minutes, not weeks.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen antialiased">
        <div className="liquid-bg" aria-hidden />
        <div className="liquid-orb liquid-orb--a" aria-hidden />
        <div className="liquid-orb liquid-orb--b" aria-hidden />
        <div className="liquid-orb liquid-orb--c" aria-hidden />

        <header className="header-glass sticky top-0 z-50">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
            <Link
              href="/"
              className="group flex items-center gap-2 text-sm font-semibold tracking-tight"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 text-xs shadow-[0_0_20px_rgba(139,92,246,0.5)] transition group-hover:scale-105 group-hover:shadow-[0_0_28px_rgba(34,211,238,0.45)]">
                CQ
              </span>
              <span>
                Codex
                <span className="text-gradient-static">IQ</span>
              </span>
            </Link>
            <div className="flex items-center gap-3">
              <span className="badge badge-violet hidden sm:inline-flex">
                M5 · Complete
              </span>
              <span className="text-xs text-muted hidden md:inline">
                Liquid intelligence
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 md:py-10">{children}</main>
      </body>
    </html>
  );
}
