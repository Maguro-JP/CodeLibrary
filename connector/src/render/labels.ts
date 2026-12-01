/** 返答に使う、日本語の呼び名と短い文。 */
import type { Doc, DocKind, LanguageId } from "../types.ts";

export const KIND_LABEL: Record<DocKind, string> = {
  cheatsheet: "早見表",
  pitfall: "つまずきやすい点",
  note: "メモ",
  basics: "基本サンプル",
  snippet: "スニペット",
};

/** 説明文（summary）の見出し。種類によって意味が違う。 */
export const SUMMARY_LABEL: Record<DocKind, string> = {
  cheatsheet: "補足",
  pitfall: "内容",
  note: "内容",
  basics: "説明",
  snippet: "用途",
};

/** Markdown のコードブロックに付ける言語名。 */
export const FENCE: Record<LanguageId, string> = {
  python: "python",
  javascript: "javascript",
  typescript: "typescript",
  go: "go",
  rust: "rust",
  java: "java",
  sql: "sql",
  bash: "bash",
  cpp: "cpp",
  csharp: "csharp",
  kotlin: "kotlin",
};

/** 検証の状態を1行で言う。 */
export function verificationText(doc: Doc): string {
  if (doc.verification === null) return "説明文（実行の対象外）";
  const { verifiedAt, toolchain } = doc.verification;
  return `実行して確認済み（${verifiedAt}、${toolchain}）`;
}
