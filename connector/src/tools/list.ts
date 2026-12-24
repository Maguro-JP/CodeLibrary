/** codelibrary_list: 蔵書に何があるかを一覧する。 */
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CHARACTER_LIMIT } from "../constants.ts";
import { KIND_LABEL } from "../render/labels.ts";
import type { Engine } from "../search/engine.ts";
import { DOC_KINDS, SUBJECT_IDS } from "../types.ts";
import type { Corpus, Doc } from "../types.ts";
import { jsonResult, languageNameOf, READ_ONLY_ANNOTATIONS, responseFormatSchema, textResult } from "./shared.ts";

const DESCRIPTION = `蔵書に何があるかを一覧します。

引数なし: 言語ごとの概要（対象バージョン、種類ごとの件数、基本サンプルの実行コマンド）。
language や kind を指定: その条件に合う文書の id と見出しの一覧（全文は codelibrary_get で取れます）。
探したい内容が決まっているときは、一覧より codelibrary_search のほうが速く届きます。`;

const inputSchema = z.strictObject({
  language: z.enum(SUBJECT_IDS).optional().describe("この言語（またはフレームワーク）の文書だけを一覧する"),
  kind: z.enum(DOC_KINDS).optional().describe("この種類の文書だけを一覧する。cheatsheet / pitfall / note / basics / snippet / framework"),
  limit: z.number().int().min(1).max(100).default(50).describe("返す件数の上限"),
  offset: z.number().int().min(0).default(0).describe("読み飛ばす件数（続きを取るときに使う）"),
  response_format: responseFormatSchema,
});

export function registerListTool(server: McpServer, engine: Engine): void {
  server.registerTool(
    "codelibrary_list",
    { title: "CodeLibrary の一覧", description: DESCRIPTION, inputSchema, annotations: READ_ONLY_ANNOTATIONS },
    async ({ language, kind, limit, offset, response_format }) => {
      const { corpus } = engine;
      if (language === undefined && kind === undefined) {
        return response_format === "json" ? jsonResult(overviewJson(corpus)) : textResult(overviewMarkdown(corpus));
      }

      const matched = corpus.docs.filter((doc) => (language === undefined || doc.language === language) && (kind === undefined || doc.kind === kind));
      let page = matched.slice(offset, offset + limit);
      let text = render(corpus, matched.length, page, offset, language, kind, response_format);
      while (text.length > CHARACTER_LIMIT && page.length > 1) {
        page = page.slice(0, Math.ceil(page.length / 2));
        text = render(corpus, matched.length, page, offset, language, kind, response_format);
      }
      return response_format === "json" ? jsonResult(pageJson(matched.length, page, offset)) : textResult(text);
    },
  );
}

function overviewMarkdown(corpus: Corpus): string {
  const lines = [
    `# CodeLibrary の蔵書（${corpus.docs.length} 件、言語とフレームワーク ${corpus.languages.length} 種）`,
    "",
    `| 言語 | language | 対象 | ${DOC_KINDS.map((kind) => KIND_LABEL[kind]).join(" | ")} | 基本サンプルの実行 |`,
    `|---|---|---|${DOC_KINDS.map(() => "---").join("|")}|---|`,
  ];
  for (const info of corpus.languages) {
    lines.push(`| ${info.name} | ${info.id} | ${info.version} | ${DOC_KINDS.map((kind) => info.counts[kind]).join(" | ")} | \`${info.run.replace(/\|/g, "\\|")}\` |`);
  }
  lines.push(
    "",
    "コード（基本サンプル、スニペット、フレームワークの例）は、すべて実行して確かめたものです。",
    "次の手: language を指定してもう一度呼ぶと、その言語の文書の id と見出しを一覧します。内容が決まっているなら codelibrary_search が速いです。",
  );
  return lines.join("\n");
}

function overviewJson(corpus: Corpus): Record<string, unknown> {
  return {
    total: corpus.docs.length,
    languages: corpus.languages.map((info) => ({
      language: info.id,
      name: info.name,
      version: info.version,
      purpose: info.purpose,
      run: info.run,
      counts: info.counts,
    })),
  };
}

function render(corpus: Corpus, total: number, page: Doc[], offset: number, language: string | undefined, kind: string | undefined, format: string): string {
  if (format === "json") return JSON.stringify(pageJson(total, page, offset), null, 2);
  const condition = [language, kind].filter((value) => value !== undefined).join(" / ");
  if (total === 0) return `条件（${condition}）に合う文書はありません。引数なしで呼ぶと、言語ごとの件数が分かります。`;
  if (page.length === 0) return `条件（${condition}）に合う文書は ${total} 件です。offset=${offset} はその件数以上なので、返すものがありません。offset=0 から取り直してください。`;
  const lines = [`# 一覧: ${condition}（${total} 件中 ${offset + 1}〜${offset + page.length} 件目）`, ""];
  for (const doc of page) {
    lines.push(`- \`${doc.id}\` ${doc.title}（${languageNameOf(corpus, doc.language)} / ${KIND_LABEL[doc.kind]}）`);
  }
  const nextOffset = offset + page.length;
  if (total > nextOffset) lines.push("", `続きがあります: offset=${nextOffset} を付けて呼ぶと、次の一覧を返します。`);
  return lines.join("\n");
}

function pageJson(total: number, page: Doc[], offset: number): Record<string, unknown> {
  const nextOffset = offset + page.length;
  const hasMore = total > nextOffset;
  return {
    total,
    count: page.length,
    offset,
    has_more: hasMore,
    ...(hasMore ? { next_offset: nextOffset } : {}),
    docs: page.map((doc) => ({ id: doc.id, kind: doc.kind, language: doc.language, title: doc.title, has_code: doc.code !== "" })),
  };
}
