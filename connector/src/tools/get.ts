/** codelibrary_get: id を指定して、文書の全文（コードを含む）を取る。 */
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CHARACTER_LIMIT } from "../constants.ts";
import { renderDoc } from "../render/markdown.ts";
import type { Engine } from "../search/engine.ts";
import type { Doc } from "../types.ts";
import { errorResult, jsonResult, languageNameOf, READ_ONLY_ANNOTATIONS, responseFormatSchema, textResult, toJsonDoc } from "./shared.ts";

const DESCRIPTION = `id を指定して、文書の全文を取ります。コード、対象バージョン、実行して確かめた日と処理系の版、元ファイルの場所を返します。

id は codelibrary_search か codelibrary_list の結果に出ます（例: "python/snippet/retry"、"go/basics/3"）。
"<言語>/basics" は、その言語の基本サンプルのファイル全体です（そのまま実行できます）。"<言語>/basics/<番号>" は、その中の1節の抜粋です。
一度に5件まで取れます。`;

const inputSchema = z.strictObject({
  ids: z.array(z.string().trim().min(1).max(200)).min(1).max(5).describe('取りたい文書の id（1〜5件）。例: ["python/snippet/retry"]'),
  response_format: responseFormatSchema,
});

export function registerGetTool(server: McpServer, engine: Engine): void {
  server.registerTool(
    "codelibrary_get",
    { title: "CodeLibrary の文書を取得", description: DESCRIPTION, inputSchema, annotations: READ_ONLY_ANNOTATIONS },
    async ({ ids, response_format }) => {
      const unique = [...new Set(ids)];
      const found: Doc[] = [];
      const missing: string[] = [];
      for (const id of unique) {
        const doc = engine.get(id);
        if (doc) found.push(doc);
        else missing.push(id);
      }
      if (found.length === 0) {
        return errorResult(
          `id が見つかりません: ${missing.join(", ")}\nid は codelibrary_search か codelibrary_list の結果からそのまま写してください。形は "<言語>/<種類>/<名前>"（例: "python/snippet/retry"）です。`,
        );
      }

      // 上限を超えるときは、文を切らずに件数を減らす。入らなかった id は、次の呼び出しで取れるように知らせる
      let shown = found;
      let text = render(engine, shown, found, missing, response_format);
      while (text.length > CHARACTER_LIMIT && shown.length > 1) {
        shown = shown.slice(0, shown.length - 1);
        text = render(engine, shown, found, missing, response_format);
      }
      return response_format === "json" ? jsonResult(toJson(shown, found, missing)) : textResult(text);
    },
  );
}

function render(engine: Engine, shown: Doc[], found: Doc[], missing: string[], format: string): string {
  if (format === "json") return JSON.stringify(toJson(shown, found, missing), null, 2);
  const parts = shown.map((doc) =>
    renderDoc(doc, { languageName: languageNameOf(engine.corpus, doc.language), includeCode: true, maxCodeLines: null, headingPrefix: "" }),
  );
  const deferred = found.slice(shown.length).map((doc) => doc.id);
  if (deferred.length > 0) parts.push(`1回の返答に入りきらなかった id: ${deferred.join(", ")}（この id だけでもう一度呼んでください）`);
  if (missing.length > 0) parts.push(`見つからなかった id: ${missing.join(", ")}（codelibrary_search か codelibrary_list の結果からそのまま写してください）`);
  return parts.join("\n\n");
}

function toJson(shown: Doc[], found: Doc[], missing: string[]): Record<string, unknown> {
  return {
    docs: shown.map((doc) => toJsonDoc(doc, true)),
    deferred_ids: found.slice(shown.length).map((doc) => doc.id),
    missing_ids: missing,
  };
}
