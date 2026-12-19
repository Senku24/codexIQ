"use client";

import { useEffect, useRef, useState } from "react";
import { highlightCode } from "@/lib/highlight";
import { cn } from "@/lib/cn";
import { Badge } from "./ui/badge";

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
      <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-2.5">
        <span className="mono min-w-0 truncate text-xs text-ink-2">
          {path}
          {line ? `:${line}` : ""}
        </span>
        {language && <Badge className="ml-auto shrink-0">{language}</Badge>}
      </div>
      <div className="codexiq-code min-h-[50vh] flex-1 overflow-auto" aria-label={`Source of ${path}`}>
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="p-4 text-xs text-muted">
            <code>{content}</code>
          </pre>
        )}
      </div>
    </div>
  );
}
