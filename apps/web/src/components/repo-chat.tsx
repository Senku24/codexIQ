"use client";

import { useEffect, useRef, useState } from "react";
import { api, type ChatMessage, type Citation } from "@/lib/api";
import { cn } from "@/lib/cn";

const QUICK = [
  "Explain the project structure",
  "Where is authentication handled?",
  "List the main exported functions",
  "What does the entry file do?",
];

function renderContent(
  content: string,
  onCite: (c: Citation) => void,
  verified: Citation[],
): React.ReactNode[] {
  // Turn [path:start-end] into buttons
  const parts: React.ReactNode[] = [];
  const re = /\[([^\r\n]{1,260}?\.[a-zA-Z0-9]+):(\d+)(?:-(\d+))?\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(content)) !== null) {
    if (m.index > last) {
      parts.push(<span key={key++}>{content.slice(last, m.index)}</span>);
    }
    const path = m[1];
    const startLine = Number(m[2]);
    const endLine = m[3] ? Number(m[3]) : startLine;
    if (
      !verified.some(
        (c) =>
          c.path === path && c.startLine === startLine && c.endLine === endLine,
      )
    ) {
      parts.push(m[0]);
      last = m.index + m[0].length;
      continue;
    }
    parts.push(
      <button
        key={key++}
        type="button"
        onClick={() => onCite({ path, startLine, endLine })}
        className="mx-0.5 inline-flex rounded-md border border-cyan-400/30 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200 transition hover:bg-cyan-500/30 hover:shadow-[0_0_12px_rgba(34,211,238,0.35)]"
      >
        {path}:{startLine}
        {endLine !== startLine ? `-${endLine}` : ""}
      </button>,
    );
    last = m.index + m[0].length;
  }
  if (last < content.length) {
    parts.push(<span key={key++}>{content.slice(last)}</span>);
  }
  return parts;
}

export function RepoChat({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatId, setChatId] = useState<string | undefined>();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    api
      .listChats(repoId)
      .then((r) => setConfigured(r.chatConfigured))
      .catch(() => {});
  }, [repoId, ready]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    setInput("");
    // optimistic user bubble
    const tempId = `temp-${Date.now()}`;
    setMessages((m) => [...m, { id: tempId, role: "user", content: q }]);
    try {
      const res = await api.chat(repoId, q, chatId);
      setChatId(res.chatId);
      setConfigured(res.chatConfigured);
      setMessages((m) => [
        ...m.filter((x) => x.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err) {
      setMessages((m) => m.filter((x) => x.id !== tempId));
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setLoading(false);
    }
  }

  function openCite(c: Citation) {
    onOpenFile?.(c.path, c.startLine);
  }

  if (!ready) {
    return (
      <p className="text-sm text-muted">Chat unlocks when indexing finishes.</p>
    );
  }

  return (
    <div className="flex min-h-[28rem] flex-col gap-4">
      {configured === false && (
        <div className="glass rounded-xl border border-amber-400/20 px-4 py-3 text-xs text-amber-100/90">
          <strong className="text-amber-200">Retrieval mode</strong> —{" "}
          <code className="text-cyan-300">ANTHROPIC_API_KEY</code> is not set.
          Answers list top index hits with citations. Add a Claude key and
          restart the API for full synthesis.
        </div>
      )}

      <div className="glass-strong flex min-h-[22rem] flex-1 flex-col overflow-hidden rounded-2xl">
        <div className="flex-1 space-y-4 overflow-auto p-4 md:p-5">
          {messages.length === 0 && (
            <div className="fade-up flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/40 to-cyan-400/30 text-xl shadow-[0_0_30px_rgba(139,92,246,0.35)]">
                ✦
              </div>
              <div>
                <p className="text-sm font-medium text-primary">
                  Ask anything about this codebase
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted">
                  Answers cite file ranges you can open in the viewer.
                </p>
              </div>
              <div className="flex max-w-lg flex-wrap justify-center gap-2">
                {QUICK.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void send(q)}
                    className="glass glass-hover rounded-full px-3 py-1.5 text-xs text-muted hover:text-primary"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "fade-up max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                msg.role === "user"
                  ? "bubble-user ml-auto"
                  : "bubble-assistant mr-auto",
              )}
            >
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {msg.role === "user" ? "You" : "CodexIQ"}
              </p>
              <div className="whitespace-pre-wrap text-[13px] text-primary/95">
                {msg.role === "assistant"
                  ? renderContent(msg.content, openCite, msg.citations ?? [])
                  : msg.content}
              </div>
              {msg.role === "assistant" &&
                Array.isArray(msg.citations) &&
                msg.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                    {msg.citations.map((c, i) => (
                      <button
                        key={`${c.path}-${c.startLine}-${i}`}
                        type="button"
                        onClick={() => openCite(c)}
                        className="badge badge-cyan cursor-pointer transition hover:scale-105"
                      >
                        {c.path}:{c.startLine}
                        {c.endLine !== c.startLine ? `-${c.endLine}` : ""}
                      </button>
                    ))}
                  </div>
                )}
            </div>
          ))}

          {loading && (
            <div className="bubble-assistant mr-auto max-w-[60%] rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-pink-400 [animation-delay:300ms]" />
                </span>
                Retrieving & thinking…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="border-t border-white/10 p-3 md:p-4"
        >
          {error && (
            <p className="mb-2 text-xs text-rose-300" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about auth, routes, architecture…"
              className="input-liquid flex-1 px-4 py-3 text-sm"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="btn-liquid px-5 py-3 text-sm"
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
