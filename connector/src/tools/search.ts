/** codelibrary_search: 問いに合う文書を探す。コードを持つ最初の1件はコードごと返すので、多くの場合は1回の呼び出しで足りる。 */
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CHARACTER_LIMIT } from "../constants.ts";
import { KIND_LABEL } from "../render/labels.ts";
import { renderDoc } from "../render/markdown.ts";
import type { Engine, SearchHit, SearchResult } from "../search/engine.ts";
import { DOC_KINDS, SUBJECT_IDS, type Doc } from "../types.ts";
import { jsonResult, languageNameOf, READ_ONLY_ANNOTATIONS, responseFormatSchema, textResult, toJsonDoc } from "./shared.ts";

const DESCRIPTION = `プログラミング言語の書き方・つまずきやすい点・実行して確かめたコードを、蔵書から探します。

返すもの: 関連の高い順の文書。コードを持つ最初の1件には、コードの全文が付きます（実行して確かめた日と処理系の版も付く）。ほかは要約と id だけで、全文は codelibrary_get で取れます。
はっきり当たる内容が無いときは、そう伝えたうえで近い候補だけを挙げます（フレームワークの例は一部だけです。今あるものは codelibrary_list で分かります）。

問いの書き方: 短いキーワード（言語名、API 名、題材の語を3〜5個）がいちばん確実です。日本語でも英語でも構いません。言語名を入れると、その言語に絞られます。
文章で聞いても探せますが、一致が少ないときは「近いかもしれない候補」として要約だけを返します。
例:
  - 「Python リトライ 指数バックオフ」
  - "Go safe file access path traversal"
  - 「Kotlin の sealed interface と when の網羅性」
言語どうしを見比べたいときは codelibrary_compare、何があるかを眺めたいときは codelibrary_list を使います。`;

const inputSchema = z.strictObject({
  query: z.string().trim().min(1).max(300).describe("探したい内容。日本語、英語、API 名のどれでもよい。言語名を入れるとその言語に絞られる"),
  language: z.enum(SUBJECT_IDS).optional().describe("この言語（またはフレームワーク）だけに絞る（省略すると、問いの中の言語名から判断する）"),
  kinds: z
    .array(z.enum(DOC_KINDS))
    .min(1)
    .max(DOC_KINDS.length)
    .optional()
    .describe("文書の種類で絞る。cheatsheet=早見表、pitfall=つまずきやすい点、note=メモ、basics=基本サンプル、snippet=スニペット、framework=フレームワークの例"),
  limit: z.number().int().min(1).max(10).default(5).describe("返す件数の上限"),
  offset: z.number().int().min(0).default(0).describe("読み飛ばす件数（続きを取るときに使う）"),
  include_code: z.boolean().default(true).describe("コードを持つ最初の1件に、コードの全文を付けるか。要約だけでよければ false"),
  response_format: responseFormatSchema,
});

export function registerSearchTool(server: McpServer, engine: Engine): void {
  server.registerTool(
    "codelibrary_search",
    { title: "CodeLibrary を検索", description: DESCRIPTION, inputSchema, annotations: READ_ONLY_ANNOTATIONS },
    async ({ query, language, kinds, limit, offset, include_code, response_format }) => {
      const result = engine.search({ query, language: language ?? null, kinds: kinds ?? null, limit, offset });
      if (!result.answerable) return response_format === "json" ? jsonResult(toJson(engine, query, result, [], offset, false)) : textResult(renderNoAnswer(engine, query, result));

      // 上限を超えるときは、文を切らずに件数を減らす。1件でも超えるなら、コードを外して要約だけにする
      let hits = result.hits;
      let withCode = include_code;
      let text = render(engine, query, result, hits, offset, withCode, response_format);
      while (text.length > CHARACTER_LIMIT && hits.length > 1) {
        hits = hits.slice(0, Math.ceil(hits.length / 2));
        text = render(engine, query, result, hits, offset, withCode, response_format);
      }
      if (text.length > CHARACTER_LIMIT && withCode) {
        withCode = false;
        text = render(engine, query, result, hits, offset, withCode, response_format);
      }
      return response_format === "json" ? jsonResult(toJson(engine, query, result, hits, offset, withCode)) : textResult(text);
    },
  );
}

function render(engine: Engine, query: string, result: SearchResult, hits: SearchHit[], offset: number, withCode: boolean, format: string): string {
  if (format === "json") return JSON.stringify(toJson(engine, query, result, hits, offset, withCode), null, 2);
  if (hits.length === 0) return `「${query}」の結果は ${result.total} 件です。offset=${offset} はその件数以上なので、返すものがありません。offset=0 から取り直してください。`;
  const parts = [`# 「${query}」の検索結果（${result.total} 件中 ${offset + 1}〜${offset + hits.length} 件目）`];
  const codeIndex = codeHitIndex(hits, offset, withCode);
  hits.forEach((hit, index) => {
    parts.push(
      renderDoc(hit.doc, {
        languageName: languageNameOf(engine.corpus, hit.doc.language),
        includeCode: index === codeIndex,
        maxCodeLines: null,
        headingPrefix: `${offset + index + 1}. `,
        wholeFile: runnableParentOf(engine, hit.doc),
      }),
    );
  });
  const nextOffset = offset + hits.length;
  if (result.total > nextOffset) parts.push(`続きがあります: 同じ問いに offset=${nextOffset} を付けて呼ぶと、次の結果を返します。`);
  return parts.join("\n\n");
}

/**
 * コードの全文を付ける文書の位置。最初のページで、コードを持つ最初の1件に付ける
 * （最上位が早見表の行でも、実行して確かめたコードが1回の呼び出しで届くようにするため）。付けないときは -1。
 */
/** 節の抜粋なら、そのまま実行できるファイル全体の文書を返す。抜粋でなければ null。 */
export function runnableParentOf(engine: Engine, doc: Doc): Doc | null {
  return doc.codeIsExcerpt && doc.parentId !== "" ? engine.get(doc.parentId) : null;
}

function codeHitIndex(hits: SearchHit[], offset: number, withCode: boolean): number {
  if (!withCode || offset !== 0) return -1;
  return hits.findIndex((hit) => hit.doc.code !== "");
}

function renderNoAnswer(engine: Engine, query: string, result: SearchResult): string {
  const languages = engine.corpus.languages.map((info) => info.name).join("、");
  const lines = [
    `# 「${query}」に、はっきり当たる内容は見つかりませんでした`,
    "",
    `この蔵書にあるのは、${languages} の早見表・つまずきやすい点・基本サンプル・スニペットと、フレームワークの例の一部です。`,
    "次の手:",
    "- 短いキーワード（言語名、API 名、題材の語を3〜5個）にして検索し直す",
    "- codelibrary_list で、蔵書にある内容の一覧を見る",
    "- 蔵書の対象外なら、別の情報源を使う",
  ];
  if (result.hits.length > 0) {
    lines.push("", "近いかもしれない候補（問いの語との一致が少ないため、当たりとは言い切れません。内容を確かめてから使ってください）:");
    for (const { doc } of result.hits) {
      const summary = [doc.syntax, doc.summary].filter((text) => text !== "").join(" — ");
      lines.push(`- \`${doc.id}\` ${doc.title}（${languageNameOf(engine.corpus, doc.language)} / ${KIND_LABEL[doc.kind]}）${summary === "" ? "" : `: ${summary}`}`);
    }
    lines.push("候補の全文は、codelibrary_get に id を渡すと取れます。");
  }
  return lines.join("\n");
}

function toJson(engine: Engine, query: string, result: SearchResult, hits: SearchHit[], offset: number, withCode: boolean): Record<string, unknown> {
  const nextOffset = offset + hits.length;
  const hasMore = result.answerable && result.total > nextOffset;
  const codeIndex = result.answerable ? codeHitIndex(hits, offset, withCode) : -1;
  const toHit = (hit: SearchHit, index: number): Record<string, unknown> => ({
    ...toJsonDoc(hit.doc, index === codeIndex, index === codeIndex ? runnableParentOf(engine, hit.doc) : null),
    score: Number(hit.score.toFixed(3)),
    coverage: Number(hit.coverage.toFixed(2)),
  });
  return {
    query,
    answerable: result.answerable,
    detected_languages: result.detectedLanguages,
    total: result.answerable ? result.total : 0,
    count: result.answerable ? hits.length : 0,
    offset,
    has_more: hasMore,
    ...(hasMore ? { next_offset: nextOffset } : {}),
    hits: result.answerable ? hits.map(toHit) : [],
    // 当たりとは言えない候補。答えの根拠にしないこと
    weak_candidates: result.answerable ? [] : result.hits.map(toHit),
  };
}
