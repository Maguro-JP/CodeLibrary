/** codelibrary_compare: 同じ題材が、言語ごとにどう書かれるかを並べて返す。 */
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CHARACTER_LIMIT } from "../constants.ts";
import { renderDoc } from "../render/markdown.ts";
import type { Engine } from "../search/engine.ts";
import { LANGUAGE_IDS } from "../types.ts";
import type { Doc, LanguageId } from "../types.ts";
import { errorResult, jsonResult, languageNameOf, READ_ONLY_ANNOTATIONS, responseFormatSchema, textResult, toJsonDoc } from "./shared.ts";

const DESCRIPTION = `1つの題材について、言語ごとの書き方を並べて返します（例: エラー処理、null の扱い、パターンマッチ、型推論）。

言語ごとに、いちばん合う文書を1件ずつ返します。当たる内容が無い言語は「該当なし」として挙げます。
長いコードは先頭だけを載せるので、全文は codelibrary_get で取ってください。
1つの言語だけを調べるなら codelibrary_search を使います。

例:
  - query="エラー処理", languages=["go","rust"]
  - query="null の扱い"（languages を省略すると全言語）`;

/** 比較では、コードはこの行数まで載せる。 */
const MAX_CODE_LINES = 20;

const inputSchema = z.strictObject({
  query: z.string().trim().min(1).max(300).describe("比べたい題材。言語名は入れなくてよい"),
  languages: z.array(z.enum(LANGUAGE_IDS)).min(2).max(LANGUAGE_IDS.length).optional().describe("比べる言語（2つ以上）。省略すると全言語"),
  response_format: responseFormatSchema,
});

interface Comparison {
  matched: Doc[];
  unmatched: LanguageId[];
}

export function registerCompareTool(server: McpServer, engine: Engine): void {
  server.registerTool(
    "codelibrary_compare",
    { title: "CodeLibrary で言語を比較", description: DESCRIPTION, inputSchema, annotations: READ_ONLY_ANNOTATIONS },
    async ({ query, languages, response_format }) => {
      const targets = [...new Set(languages ?? LANGUAGE_IDS)];
      if (targets.length < 2) {
        return errorResult('比べる言語は、違うものを2つ以上指定してください（例: languages=["go", "rust"]）。1つの言語だけを調べるなら codelibrary_search を使います。');
      }
      const comparison: Comparison = { matched: [], unmatched: [] };
      for (const language of targets) {
        const result = engine.search({ query, language, kinds: null, limit: 1, offset: 0 });
        const top = result.answerable ? result.hits[0] : undefined;
        if (top) comparison.matched.push(top.doc);
        else comparison.unmatched.push(language);
      }

      // 上限を超えるときは、コードを外して要約だけにする
      let withCode = true;
      let text = render(engine, query, comparison, withCode, response_format);
      if (text.length > CHARACTER_LIMIT) {
        withCode = false;
        text = render(engine, query, comparison, withCode, response_format);
      }
      return response_format === "json" ? jsonResult(toJson(query, comparison, withCode)) : textResult(text);
    },
  );
}

function render(engine: Engine, query: string, comparison: Comparison, withCode: boolean, format: string): string {
  if (format === "json") return JSON.stringify(toJson(query, comparison, withCode), null, 2);
  const { matched, unmatched } = comparison;
  const names = (ids: LanguageId[]): string => ids.map((id) => languageNameOf(engine.corpus, id)).join("、");
  if (matched.length === 0) {
    return `# 「${query}」に当たる内容は、どの言語にもありません\n\n別の言い方にして試すか、codelibrary_list で蔵書にある内容を確かめてください。`;
  }
  const parts = [`# 言語ごとの比較: 「${query}」（${matched.length} 言語）`];
  for (const doc of matched) {
    const name = languageNameOf(engine.corpus, doc.language);
    parts.push(renderDoc(doc, { languageName: name, includeCode: withCode, maxCodeLines: MAX_CODE_LINES, headingPrefix: `${name}: ` }));
  }
  if (unmatched.length > 0) parts.push(`当たる内容が無かった言語: ${names(unmatched)}`);
  return parts.join("\n\n");
}

function toJson(query: string, comparison: Comparison, withCode: boolean): Record<string, unknown> {
  return {
    query,
    matched: comparison.matched.map((doc) => toJsonDoc(doc, withCode)),
    unmatched_languages: comparison.unmatched,
  };
}
