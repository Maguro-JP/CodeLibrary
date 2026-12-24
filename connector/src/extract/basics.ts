/**
 * languages/<言語>/basics.*（基本サンプル）から文書を取り出す。
 * ファイル全体を1件、番号つきの節（「// 3. 見出し」のような行で始まる範囲）を1件ずつにする。
 */
import type { Doc, LanguageId, Verification } from "../types.ts";
import { dedent, trimTrailingBlankLines } from "./text.ts";

/** 節の始まり。「//」「#」「--」のあとに「番号. 見出し」が続く行。 */
const SECTION_MARKER = /^\s*(?:\/\/|#|--)\s*(\d+)\.\s+(.+?)\s*$/;

export interface BasicsInput {
  language: LanguageId;
  languageName: string;
  version: string;
  /** 実行コマンドと、その補足。ファイル全体の文書の説明に入れる。 */
  run: string;
  runNote: string;
  source: string;
  sourcePath: string;
  verification: Verification;
}

export interface BasicsExtraction {
  docs: Doc[];
  problems: string[];
}

export function extractBasics(input: BasicsInput): BasicsExtraction {
  const { language, languageName, version, run, runNote, source, sourcePath, verification } = input;
  const lines = source.split("\n");
  const problems: string[] = [];
  const wholeId = `${language}/basics`;
  const howToRun = run === "" ? "" : ` 実行: \`${run}\`${runNote === "" ? "" : `（${runNote}）`}`;

  const base = {
    language,
    kind: "basics" as const,
    syntax: "",
    usage: "",
    tags: [],
    searchTerms: [],
    version,
    added: "",
    sourcePath,
    verification,
  };

  const markers: { index: number; number: number; title: string }[] = [];
  lines.forEach((line, index) => {
    const match = line.match(SECTION_MARKER);
    if (match) markers.push({ index, number: Number(match[1]), title: match[2] ?? "" });
  });

  markers.forEach((marker, position) => {
    if (marker.number !== position + 1) {
      problems.push(`${sourcePath}:${marker.index + 1} 節の番号は 1 から順に付けます（${position + 1} のはずが ${marker.number}）`);
    }
  });
  if (markers.length === 0) {
    problems.push(`${sourcePath} 節が1つもありません。「// 1. 見出し」の形のコメントで節を区切ります`);
  }

  const docs: Doc[] = [
    {
      ...base,
      id: wholeId,
      title: `${languageName} の基本サンプル（ファイル全体）`,
      summary: `${languageName} の基本を1ファイルで確かめられる、そのまま実行できるサンプルです。${howToRun}`,
      code: trimTrailingBlankLines(lines).join("\n"),
      files: [],
      codeIsExcerpt: false,
      parentId: "",
      startLine: 1,
      endLine: trimTrailingBlankLines(lines).length,
    },
  ];

  markers.forEach((marker, position) => {
    const next = markers[position + 1];
    const body = trimTrailingBlankLines(lines.slice(marker.index, next ? next.index : lines.length));
    docs.push({
      ...base,
      id: `${wholeId}/${marker.number}`,
      title: marker.title,
      summary: "",
      code: dedent(body).join("\n"),
      files: [],
      codeIsExcerpt: true,
      parentId: wholeId,
      startLine: marker.index + 1,
      endLine: marker.index + body.length,
    });
  });

  return { docs, problems };
}
