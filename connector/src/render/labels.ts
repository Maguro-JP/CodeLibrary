/** 返答に使う、日本語の呼び名と短い文。 */
import type { Doc, DocKind } from "../types.ts";

export const KIND_LABEL: Record<DocKind, string> = {
  cheatsheet: "早見表",
  pitfall: "つまずきやすい点",
  note: "メモ",
  basics: "基本サンプル",
  snippet: "スニペット",
  framework: "フレームワークの例",
};

/** 説明文（summary）の見出し。種類によって意味が違う。 */
export const SUMMARY_LABEL: Record<DocKind, string> = {
  cheatsheet: "補足",
  pitfall: "内容",
  note: "内容",
  basics: "説明",
  snippet: "用途",
  framework: "用途",
};

/** Markdown のコードブロックに付ける言語名を、ファイルの拡張子から引く表。 */
const FENCE_BY_EXTENSION = new Map<string, string>([
  ["py", "python"],
  ["js", "javascript"],
  ["mjs", "javascript"],
  ["ts", "typescript"],
  ["tsx", "tsx"],
  ["go", "go"],
  ["rs", "rust"],
  ["java", "java"],
  ["sql", "sql"],
  ["sh", "bash"],
  ["cpp", "cpp"],
  ["cs", "csharp"],
  ["kt", "kotlin"],
  ["css", "css"],
  ["html", "html"],
  ["json", "json"],
]);

/** コードブロックに付ける言語名。表に無い拡張子は空文字（言語名なし）。 */
export function fenceOf(path: string): string {
  return FENCE_BY_EXTENSION.get(path.slice(path.lastIndexOf(".") + 1)) ?? "";
}

/** 検証の状態を1行で言う。 */
export function verificationText(doc: Doc): string {
  if (doc.verification === null) return "説明文（実行の対象外）";
  const { verifiedAt, toolchain } = doc.verification;
  return `実行して確認済み（${verifiedAt}、${toolchain}）`;
}
