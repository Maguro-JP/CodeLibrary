/**
 * snippets/<言語>/<名前>.<拡張子>（実用スニペット）から文書を取り出す。
 * 先頭コメントの title / tags / version / added / 用途 / 使い方 を必須とする。
 */
import type { Doc, LanguageId, Verification } from "../types.ts";

const REQUIRED_KEYS = ["title", "tags", "version", "added", "用途", "使い方"] as const;
type MetadataKey = (typeof REQUIRED_KEYS)[number];

/** 先頭コメントを探す範囲（行数）。 */
const HEADER_LINES = 30;

export interface SnippetInput {
  language: LanguageId;
  /** 拡張子を除いたファイル名。ID に使う。 */
  name: string;
  source: string;
  sourcePath: string;
  verification: Verification;
}

export interface SnippetExtraction {
  doc: Doc | null;
  problems: string[];
}

export interface Header {
  title: string;
  tags: string[];
  version: string;
  added: string;
  summary: string;
  usage: string;
}

/** 先頭コメントの必須項目を読む。足りない項目や書式の誤りは problems に入れる。 */
export function parseHeader(source: string, sourcePath: string): { header: Header; problems: string[] } {
  const lines = source.split("\n");
  const metadata = new Map<MetadataKey, string>();

  for (const line of lines.slice(0, HEADER_LINES)) {
    // コメント記号（//、#、--、*、"""）を外してから「キー: 値」を読む
    const text = line.replace(/^\s*(?:\/\/|#|--|\*|\/\*|""")\s?/, "").trim();
    const match = text.match(/^(title|tags|version|added|用途|使い方):\s*(.+)$/);
    const key = match?.[1] as MetadataKey | undefined;
    // 値の末尾に付いたコメントの閉じ記号（"""、*/）は値に含めない
    const value = (match?.[2] ?? "").replace(/\s*(?:"""|\*\/)\s*$/, "").trim();
    if (key && !metadata.has(key)) metadata.set(key, value);
  }

  const problems: string[] = [];
  for (const key of REQUIRED_KEYS) {
    if (!metadata.get(key)) problems.push(`${sourcePath} 先頭コメントに「${key}: …」が必要です（1行で書きます）`);
  }
  const added = metadata.get("added") ?? "";
  if (added !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(added)) {
    problems.push(`${sourcePath} added は YYYY-MM-DD の形で書きます（今は「${added}」）`);
  }
  const header: Header = {
    title: metadata.get("title") ?? "",
    tags: (metadata.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter((tag) => tag !== ""),
    version: metadata.get("version") ?? "",
    added,
    summary: metadata.get("用途") ?? "",
    usage: metadata.get("使い方") ?? "",
  };
  return { header, problems };
}

export function extractSnippet(input: SnippetInput): SnippetExtraction {
  const { language, name, source, sourcePath, verification } = input;
  const { header, problems } = parseHeader(source, sourcePath);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    problems.push(`${sourcePath} ファイル名は英小文字・数字・ハイフンにします`);
  }
  if (problems.length > 0) return { doc: null, problems };

  const code = source.replace(/\n+$/, "");
  return {
    doc: {
      id: `${language}/snippet/${name}`,
      kind: "snippet",
      language,
      title: header.title,
      summary: header.summary,
      syntax: "",
      usage: header.usage,
      code,
      files: [],
      codeIsExcerpt: false,
      parentId: "",
      tags: header.tags,
      searchTerms: [],
      version: header.version,
      added: header.added,
      sourcePath,
      startLine: 1,
      endLine: code.split("\n").length,
      verification,
    },
    problems: [],
  };
}
