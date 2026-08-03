import { codeToHtml } from "shiki";

const LANG_MAP: Record<string, string> = {
  typescript: "typescript",
  javascript: "javascript",
  json: "json",
  markdown: "markdown",
  css: "css",
  scss: "scss",
  html: "html",
  yaml: "yaml",
  sql: "sql",
  python: "python",
  go: "go",
  rust: "rust",
  java: "java",
};

export async function highlightCode(
  code: string,
  language: string | null
): Promise<string> {
  const lang = (language && LANG_MAP[language]) || "text";
  try {
    return await codeToHtml(code, {
      lang,
      theme: "github-dark-default",
    });
  } catch {
    return await codeToHtml(code, {
      lang: "text",
      theme: "github-dark-default",
    });
  }
}
