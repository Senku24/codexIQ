/**
 * Chat-model provider for RAG answers and documentation polish.
 *
 * LLM_PROVIDER=openai|anthropic forces a provider (it is "none" if that
 * provider's key is missing). Otherwise OpenAI is used when OPENAI_API_KEY is
 * set, then Anthropic when ANTHROPIC_API_KEY is set. With neither, callers
 * fall back to retrieval-only output.
 */

export type LlmProvider = "openai" | "anthropic" | "none";

const TIMEOUT_MS = 45_000;

export function getLlmProvider(): LlmProvider {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const forced = process.env.LLM_PROVIDER?.trim().toLowerCase();

  if (forced === "openai") return hasOpenAI ? "openai" : "none";
  if (forced === "anthropic") return hasAnthropic ? "anthropic" : "none";
  if (hasOpenAI) return "openai";
  if (hasAnthropic) return "anthropic";
  return "none";
}

export function llmConfigured(): boolean {
  return getLlmProvider() !== "none";
}

export async function complete(options: {
  system: string;
  user: string;
  maxTokens: number;
}): Promise<string> {
  const provider = getLlmProvider();
  if (provider === "openai") return completeOpenAI(options);
  if (provider === "anthropic") return completeAnthropic(options);
  throw new Error("No LLM provider configured");
}

async function completeOpenAI(options: {
  system: string;
  user: string;
  maxTokens: number;
}): Promise<string> {
  const key = process.env.OPENAI_API_KEY!.trim();
  const model = process.env.OPENAI_CHAT_MODEL?.trim();
  if (!model) {
    throw new Error("OPENAI_CHAT_MODEL is not set");
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_completion_tokens: options.maxTokens,
      reasoning_effort: "low",
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenAI chat failed (${res.status}): ${body.slice(0, 400)}`);
  }

  const data = (await res.json()) as {
    choices: { message?: { content?: string | null } }[];
  };
  return data.choices[0]?.message?.content ?? "";
}

async function completeAnthropic(options: {
  system: string;
  user: string;
  maxTokens: number;
}): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY!.trim();
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: options.maxTokens,
      system: options.system,
      messages: [{ role: "user", content: options.user }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Claude API failed (${res.status}): ${body.slice(0, 400)}`);
  }

  const data = (await res.json()) as {
    content: { type: string; text?: string }[];
  };
  return data.content
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text!)
    .join("\n");
}
