/** 文書を Markdown にする。検索結果と取得結果の両方で使う。 */
import type { Doc } from "../types.ts";
import { fenceOf, KIND_LABEL, SUMMARY_LABEL, verificationText } from "./labels.ts";

export interface RenderOptions {
  /** 言語の表示名（例: "C++"）。 */
  languageName: string;
  /** コードの本文を載せるか。載せないときは行数だけを示す。 */
  includeCode: boolean;
  /** コードを載せるとき、この行数までで切る。切らないときは null。 */
  maxCodeLines: number | null;
  /** 見出しの前に付ける文字列（例: "1. "）。 */
  headingPrefix: string;
  /**
   * 節の抜粋の代わりに載せる、ファイル全体の文書。抜粋は前後の定義が無いと動かないため、
   * 渡されたときは、そのまま実行できる全体のコードを載せる。
   */
  wholeFile?: Doc | null;
}

export function renderDoc(doc: Doc, options: RenderOptions): string {
  const lines = [
    `## ${options.headingPrefix}${doc.title}`,
    `- id: \`${doc.id}\``,
    `- ${options.languageName} / ${KIND_LABEL[doc.kind]}${doc.version === "" ? "" : ` / 対象: ${doc.version}`}`,
    `- 検証: ${verificationText(doc)}`,
  ];
  if (doc.syntax !== "") lines.push(`- 書き方: ${doc.syntax}`);
  if (doc.summary !== "") lines.push(`- ${SUMMARY_LABEL[doc.kind]}: ${doc.summary}`);
  if (doc.usage !== "") lines.push(`- 使い方: ${doc.usage}`);
  if (doc.tags.length > 0 && (doc.kind === "snippet" || doc.kind === "framework")) lines.push(`- タグ: ${doc.tags.join(", ")}`);
  lines.push(doc.files.length > 0 ? `- 出典: ${doc.sourcePath}/（${doc.files.length} ファイル。package-lock.json は省略）` : `- 出典: ${doc.sourcePath} ${doc.startLine}〜${doc.endLine}行目`);
  const wholeFile = options.includeCode && doc.codeIsExcerpt ? (options.wholeFile ?? null) : null;
  if (wholeFile !== null) {
    lines.push(`- 下のコードは、この節（${doc.startLine}〜${doc.endLine}行目）を含むファイル全体 \`${wholeFile.id}\` です。そのまま実行できます。`);
  } else if (doc.codeIsExcerpt) {
    lines.push(`- 検証済みファイルからの抜粋です。前後の定義を含む全体は \`${doc.parentId}\`。`);
  }

  const code = wholeFile?.code ?? doc.code;
  if (code !== "") {
    const codeLines = code.split("\n");
    if (!options.includeCode) {
      lines.push(`- コード: ${codeLines.length} 行（codelibrary_get に id を渡すと取得できます）`);
    } else if (doc.files.length > 0) {
      // 1つのファイルでは動かないので、切らずに一式を載せる
      for (const file of doc.files) lines.push("", `### ${file.path}`, `\`\`\`${fenceOf(file.path)}`, file.content, "```");
    } else {
      const limit = options.maxCodeLines;
      const shown = limit !== null && codeLines.length > limit ? codeLines.slice(0, limit) : codeLines;
      lines.push("", `\`\`\`${fenceOf(doc.sourcePath)}`, ...shown, "```");
      if (shown.length < codeLines.length) {
        lines.push(`（${codeLines.length} 行のうち先頭 ${shown.length} 行。続きは codelibrary_get で取得できます）`);
      }
    }
  }
  return lines.join("\n");
}
