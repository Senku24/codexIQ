"use client";

import { useEffect, useState, useRef } from "react";
import { highlightCode } from "@/lib/highlight";
import { cn } from "@/lib/cn";

export function CodeViewer({
  line,
  content,
  language,
  path,
  className,
}: {
  line?: number;
  content: string;
  language: string | null;
  path: string;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setHtml(null);
    highlightCode(content, language).then((h) => {
      if (!cancelled) setHtml(h);
    });
    return () => {
      cancelled = true;
    };
  }, [content, language]);

  useEffect(() => {
    if (!html || !line) return;
    const target = root.current?.querySelectorAll(".line")[line - 1];
    target?.classList.add("source-target");
    target?.scrollIntoView({ block: "center" });
    return () => {
      target?.classList.remove("source-target");
    };
  }, [html, line]);
  return (
    <div ref={root} className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-rose-400/80 shadow-[0_0_8px_#fb7185]" />
        <span className="h-2 w-2 rounded-full bg-amber-400/80 shadow-[0_0_8px_#fbbf24]" />
        <span className="h-2 w-2 rounded-full bg-emerald-400/80 shadow-[0_0_8px_#34d399]" />
        <span className="ml-2 truncate font-mono text-xs text-muted">
          {path}
          {line ? "#L" + line : ""}
        </span>
        {language && (
          <span className="badge badge-cyan ml-auto shrink-0">{language}</span>
        )}
      </div>
      <div className="codexiq-code min-h-0 flex-1 overflow-auto bg-[rgba(5,5,15,0.4)]">
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="p-4 font-mono text-xs text-muted pulse-soft">
            Highlighting…
          </pre>
        )}
      </div>
    </div>
  );
}
