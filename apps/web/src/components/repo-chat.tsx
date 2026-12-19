"use client";

import { useEffect, useRef, useState } from "react";
import { api, type ChatMessage, type Citation } from "@/lib/api";
import { Badge } from "./ui/badge";
import { Empty } from "./ui/empty";

const PROMPTS = [
  "Where does a request enter the app, and what runs next?",
  "Which modules change the most when I edit the indexer?",
  "How is the search ranking computed?",
];

type Turn = ChatMessage & { citations?: Citation[] | null; pending?: boolean };

export function RepoChat({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [chatId, setChatId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    api
      .listChats(repoId)
      .then((r) => setConfigured(r.chatConfigured))
      .catch(() => setConfigured(null));
  }, [repoId, ready]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns.length]);

  async function send(message: string) {
    const text = message.trim();
    if (!text || busy) return;
    setInput("");
    setError(null);
    setBusy(true);
    setTurns((t) => [
      ...t,
      { id: `local-${t.length}`, role: "user", content: text },
      { id: `pending-${t.length}`, role: "assistant", content: "", pending: true },
    ]);
    try {
      const res = await api.chat(repoId, text, chatId);
      setChatId(res.chatId);
      setConfigured(res.chatConfigured);
      setTurns((t) => [
        ...t.slice(0, -2),
        res.userMessage,
        { ...res.assistantMessage },
      ]);
    } catch (err) {
      setTurns((t) => t.slice(0, -2));
      setInput(text);
      setError(err instanceof Error ? err.message : "The question could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <Empty title="Chat opens when indexing finishes." />;

  return (
    <div className="card flex min-h-[32rem] flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
        <div>
          <p className="text-sm font-medium">Ask about this code</p>
          <p className="text-xs text-muted">Answers cite the file and lines they came from.</p>
        </div>
        {configured === false && <Badge tone="warn">Retrieval only</Badge>}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {turns.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted">Try a question:</p>
            <div className="flex flex-col items-start gap-2">
              {PROMPTS.map((p) => (
                <button key={p} type="button" className="btn btn-ghost h-auto min-h-9 whitespace-normal py-2 text-left" onClick={() => send(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn) =>
          turn.role === "user" ? (
            <div key={turn.id} className="flex justify-end">
              <p className="bubble-user max-w-[85%] rounded-[var(--radius)] px-3.5 py-2.5 text-sm">{turn.content}</p>
            </div>
          ) : (
            <div key={turn.id} className="fade-in max-w-[92%] space-y-3">
              {turn.pending ? (
                <p className="text-sm text-muted" role="status">Searching the code…</p>
              ) : (
                <div className="bubble-assistant space-y-2 rounded-[var(--radius)] px-4 py-3 text-sm text-ink-2">
                  {turn.content.split(/\n{2,}/).map((para, i) => (
                    <p key={i} className="whitespace-pre-wrap">{para}</p>
                  ))}
                </div>
              )}
              {turn.citations && turn.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="Sources">
                  {turn.citations.map((c, i) => (
                    <button
                      key={`${c.path}-${c.startLine}-${i}`}
                      type="button"
                      className="cite"
                      onClick={() => onOpenFile(c.path, c.startLine)}
                    >
                      {c.path}:{c.startLine}
                      {c.endLine !== c.startLine ? `–${c.endLine}` : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="border-t border-[var(--line)] px-4 py-2 text-sm text-bad">{error}</p>}

      <form
        className="flex gap-2 border-t border-[var(--line)] p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label className="sr-only" htmlFor="chat-input">Your question</label>
        <input
          id="chat-input"
          className="field"
          value={input}
          maxLength={8000}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about the code"
          disabled={busy}
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={busy || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
