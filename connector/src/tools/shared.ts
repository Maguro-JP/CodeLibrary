/** ツールに共通の、入力の部品と返答の組み立て。 */
import type { CallToolResult } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { Corpus, Doc, SubjectId } from "../types.ts";

export const RESPONSE_FORMATS = ["markdown", "json"] as const;
export type ResponseFormat = (typeof RESPONSE_FORMATS)[number];

export const responseFormatSchema = z
  .enum(RESPONSE_FORMATS)
  .default("markdown")
  .describe("返答の形。'markdown' は読みやすい文章、'json' は機械処理向けの構造化データ");

/** すべてのツールは読むだけで、外部にも触れない。 */
export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export function textResult(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

/** JSON で返すときは、同じ内容を構造化データとテキストの両方に入れる。 */
export function jsonResult(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
}

/** AI が読んで次の手を決められるよう、何が悪くてどうすればよいかを文にして返す。 */
export function errorResult(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function languageNameOf(corpus: Corpus, language: SubjectId): string {
  return corpus.languages.find((info) => info.id === language)?.name ?? language;
}

/** JSON で返すときの文書の形。 */
export function toJsonDoc(doc: Doc, includeCode: boolean, wholeFile: Doc | null = null): Record<string, unknown> {
  // 抜粋の代わりにファイル全体を載せるときは、code はそのまま実行できる全体になる
  const code = wholeFile !== null && doc.codeIsExcerpt ? wholeFile.code : doc.code;
  return {
    id: doc.id,
    kind: doc.kind,
    language: doc.language,
    title: doc.title,
    summary: doc.summary,
    syntax: doc.syntax,
    usage: doc.usage,
    tags: doc.tags,
    version: doc.version,
    added: doc.added,
    has_code: doc.code !== "",
    code_lines: doc.code === "" ? 0 : doc.code.split("\n").length,
    // 複数のファイルで1つの例になるものは、code の代わりに files で返す
    ...(includeCode && code !== "" ? (doc.files.length > 0 ? { files: doc.files } : { code }) : {}),
    ...(includeCode && code !== doc.code ? { code_source_id: wholeFile?.id } : {}),
    code_is_excerpt: includeCode && code !== doc.code ? false : doc.codeIsExcerpt,
    parent_id: doc.parentId,
    source: { path: doc.sourcePath, start_line: doc.startLine, end_line: doc.endLine },
    verification: doc.verification === null ? null : { verified_at: doc.verification.verifiedAt, toolchain: doc.verification.toolchain },
  };
}
