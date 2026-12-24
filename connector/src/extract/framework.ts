/**
 * frameworks/<名前>/<題材>/（フレームワークの例）から文書を取り出す。
 * 設定と依存が無いと動かないので、ディレクトリのファイル一式で1件にする。
 * 説明は verify.mjs の先頭コメントから取る（必須の項目はスニペットと同じ）。
 */
import type { Doc, DocFile, FrameworkId, Verification } from "../types.ts";
import { parseHeader } from "./snippet.ts";

/** 説明を書く、確かめる処理のファイル。 */
export const VERIFY_FILE = "verify.mjs";

/** 返答に載せないファイル。中身が長く、package.json から作り直せるもの。 */
const OMITTED_FILES = new Set(["package-lock.json"]);

export interface FrameworkInput {
  framework: FrameworkId;
  /** 題材のディレクトリ名。ID に使う。 */
  name: string;
  files: DocFile[];
  /** リポジトリのルートからの、題材のディレクトリのパス。 */
  sourcePath: string;
  verification: Verification;
}

export function extractFramework(input: FrameworkInput): { doc: Doc | null; problems: string[] } {
  const { framework, name, sourcePath, verification } = input;
  const verifyFile = input.files.find((file) => file.path === VERIFY_FILE);
  if (!verifyFile) return { doc: null, problems: [`${sourcePath}/ に ${VERIFY_FILE} がありません`] };
  const { header, problems } = parseHeader(verifyFile.content, `${sourcePath}/${VERIFY_FILE}`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) problems.push(`${sourcePath} ディレクトリ名は英小文字・数字・ハイフンにします`);
  if (problems.length > 0) return { doc: null, problems };

  const files = input.files
    .filter((file) => !OMITTED_FILES.has(file.path))
    .map((file) => ({ path: file.path, content: file.content.replace(/\n+$/, "") }));
  return {
    doc: {
      id: `${framework}/framework/${name}`,
      kind: "framework",
      language: framework,
      title: header.title,
      summary: header.summary,
      syntax: "",
      usage: header.usage,
      code: files.map((file) => file.content).join("\n\n"),
      files,
      codeIsExcerpt: false,
      parentId: "",
      tags: header.tags,
      searchTerms: [],
      version: header.version,
      added: header.added,
      sourcePath,
      startLine: 0,
      endLine: 0,
      verification,
    },
    problems: [],
  };
}
