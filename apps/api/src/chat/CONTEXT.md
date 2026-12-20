# CONTEXT: apps/api/src/chat

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Retrieval-augmented chat over one repository. Answers cite `[path:start-end]` ranges that exist in the retrieved evidence.

## Contents
| File | Role |
|------|------|
| `rag.ts` | `runChat(repoId, question, chatId?, ai?)` (`ai.allowed` false skips the LLM and prepends `ai.notice` to the search-result answer; the route decides it with `reserveAiCall`; answers capped at 800 tokens): find or create chat, store user message, `hybridSearch(limit 12, context true)`. If an LLM is configured, sends a system prompt plus up to 6 prior messages (1000 chars each) and up to 12 context chunks (2500 chars each) through `complete()`. Otherwise `offlineAnswer` lists top hits. Parses citations, keeps only those inside retrieved ranges, falls back to top 6 hits, stores the assistant message with citations. Also `listChats`, `getChatMessages`, `chatConfigured`. Exports `Citation`, `parseCitations`. |

## Depends on
`search/hybrid.ts`, `lib/llm.ts`, `lib/prisma.ts`.

## Used by
`routes/repos.ts` (chat endpoints), `analysis/docs.ts` (`chatConfigured`).

## Contracts
- System prompt treats repository text and history as untrusted data.
- Message shape in `apps/web/src/lib/api.ts` (`ChatMessage`, `Citation`).
- Max output tokens: 2048 for chat.

## Last updated
2026-12-21: `runChat` takes an `ai` gate; max tokens 2048 to 800.
2026-12-19: model call moved to `lib/llm.ts`; the "no key" message names both OpenAI and Anthropic.
2026-12-19: `rag.ts` wraps retrieved text in a code fence longer than any backtick run inside it (`fenced()`), so repo text cannot close the quoted block.
