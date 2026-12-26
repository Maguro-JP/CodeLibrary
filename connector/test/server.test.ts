import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { createMcpHandler, InMemoryTransport } from "@modelcontextprotocol/server";
import { CHARACTER_LIMIT } from "../src/constants.ts";
import { buildCorpus } from "../src/extract/build-corpus.ts";
import { createEngine } from "../src/search/engine.ts";
import { createServerFor } from "../src/server.ts";
import { DOC_KINDS, SUBJECT_IDS } from "../src/types.ts";

// 実際のリポジトリから蔵書を組み立て、プロセスを起こさずにクライアントとつなぐ
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { corpus, problems } = buildCorpus(repoRoot);
const engine = createEngine(corpus);
const client = new Client({ name: "test-client", version: "0.0.0" });

before(async () => {
  assert.deepEqual(problems, []);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServerFor(engine).connect(serverTransport);
  await client.connect(clientTransport);
});
after(async () => {
  await client.close();
});

interface ToolOutput {
  text: string;
  data: Record<string, unknown>;
  isError: boolean;
}

async function call(name: string, args: Record<string, unknown>): Promise<ToolOutput> {
  const result = await client.callTool({ name, arguments: args });
  const first = (result.content as { type: string; text?: string }[])[0];
  return { text: first?.text ?? "", data: (result.structuredContent ?? {}) as Record<string, unknown>, isError: result.isError === true };
}

test("ツール一覧: 4つのツールが、説明と「読むだけ」の印つきで並ぶ", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ["codelibrary_compare", "codelibrary_get", "codelibrary_list", "codelibrary_search"]);
  for (const tool of tools) {
    assert.ok((tool.title ?? "").length > 0, tool.name);
    assert.ok((tool.description ?? "").length > 50, tool.name);
    assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
    assert.equal(tool.annotations?.openWorldHint, false, tool.name);
  }
});

test("search: 最上位の1件は、コードと検証の記録つきで返る", async () => {
  const { text, isError } = await call("codelibrary_search", { query: "Python リトライ 指数バックオフ" });
  assert.equal(isError, false);
  assert.match(text, /id: `python\/snippet\/retry`/);
  assert.match(text, /検証: 実行して確認済み（\d{4}-\d{2}-\d{2}、Python 3\./);
  assert.match(text, /```python\n[\s\S]*def retry\(/);
});

test("search: 2件目以降はコードを載せず、取り方を示す。include_code=false なら1件目も載せない", async () => {
  const { text } = await call("codelibrary_search", { query: "Rust エラー 伝播", limit: 3 });
  assert.equal(text.match(/```rust/g)?.length, 1, "コードは最上位の1件だけ");
  const brief = await call("codelibrary_search", { query: "Rust エラー 伝播", limit: 3, include_code: false });
  assert.doesNotMatch(brief.text, /```/);
  assert.match(brief.text, /コード: \d+ 行（codelibrary_get に id を渡すと取得できます）/);
});

test("search: JSON では、同じ内容が構造化データとテキストの両方に入る", async () => {
  const { text, data } = await call("codelibrary_search", { query: "Go os.Root パストラバーサル", response_format: "json" });
  assert.deepEqual(JSON.parse(text), data);
  assert.equal(data["answerable"], true);
  assert.deepEqual(data["detected_languages"], ["go"]);
  const hits = data["hits"] as Record<string, unknown>[];
  assert.equal(hits[0]?.["id"], "go/snippet/safe-root-fs");
  assert.match(String(hits[0]?.["code"]), /os\.OpenRoot/);
  assert.match(String((hits[0]?.["verification"] as Record<string, unknown>)["toolchain"]), /^go version go1\./);
});

test("search: 蔵書に無い話題には「見つからない」と返し、次の手を示す", async () => {
  const { text, isError } = await call("codelibrary_search", { query: "Kubernetes の Ingress 設定" });
  assert.equal(isError, false);
  assert.match(text, /に、はっきり当たる内容は見つかりませんでした/);
  assert.match(text, /codelibrary_list/);
  assert.doesNotMatch(text, /```/, "当たりでない候補のコードは載せない");

  const { data } = await call("codelibrary_search", { query: "Kubernetes の Ingress 設定", response_format: "json" });
  assert.equal(data["answerable"], false);
  assert.deepEqual(data["hits"], []);
  assert.equal(data["total"], 0);
});

test("search: 蔵書に無いカタカナ語を、似た語の文書で「答えられる」としない", async () => {
  for (const query of ["パスワード", "クラスター", "リストア", "ロードマップ", "プロファイル", "グループウェア", "チェックリスト", "バイパス", "スクリーン", "インターン"]) {
    const { data } = await call("codelibrary_search", { query, response_format: "json" });
    assert.equal(data["answerable"], false, query);
  }
});

test("search: 言語のキーワードや constructor だけの問いにも答える。件数以上の offset は、そう伝える", async () => {
  const when = (await call("codelibrary_search", { query: "Kotlin when", response_format: "json" })).data;
  assert.equal(when["answerable"], true);
  assert.ok((when["hits"] as Record<string, unknown>[]).every((hit) => hit["language"] === "kotlin"));
  const ctor = (await call("codelibrary_search", { query: "class constructor", response_format: "json" })).data;
  assert.equal(ctor["answerable"], true);
  assert.deepEqual(ctor["detected_languages"], []);
  const beyond = (await call("codelibrary_search", { query: "class", offset: 500 })).text;
  assert.match(beyond, /offset=500 はその件数以上/);
  assert.match((await call("codelibrary_list", { language: "rust", offset: 9999 })).text, /offset=9999 はその件数以上/);
  const same = await call("codelibrary_compare", { query: "エラー処理", languages: ["go", "go"] });
  assert.equal(same.isError, true, "同じ言語を2つ並べても比較にならない");
});

test("search: ページ分けは、続きの位置を返し、次のページは別の文書になる", async () => {
  const first = (await call("codelibrary_search", { query: "型推論", limit: 2, response_format: "json" })).data;
  assert.equal(first["has_more"], true);
  assert.equal(first["next_offset"], 2);
  const second = (await call("codelibrary_search", { query: "型推論", limit: 2, offset: 2, response_format: "json" })).data;
  const ids = (page: Record<string, unknown>): unknown[] => (page["hits"] as Record<string, unknown>[]).map((hit) => hit["id"]);
  assert.equal(new Set([...ids(first), ...ids(second)]).size, 4);
  const text = (await call("codelibrary_search", { query: "型推論", limit: 2 })).text;
  assert.match(text, /offset=2 を付けて呼ぶ/);
});

test("search: 言語と種類で絞り込める", async () => {
  const { data } = await call("codelibrary_search", { query: "null", language: "kotlin", kinds: ["cheatsheet"], response_format: "json" });
  const hits = data["hits"] as Record<string, unknown>[];
  assert.ok(hits.length > 0);
  assert.ok(hits.every((hit) => hit["language"] === "kotlin" && hit["kind"] === "cheatsheet"));
});

test("search: 入力が決まりから外れていれば、AI が読めるエラーで返る", async () => {
  for (const args of [{ query: "" }, { query: "x", limit: 99 }, { query: "x", language: "cobol" }, { query: "x", unknown: 1 }]) {
    const { isError, text } = await call("codelibrary_search", args);
    assert.equal(isError, true, JSON.stringify(args));
    assert.match(text, /Input validation error/);
  }
});

test("get: 全文と、検証の記録、出典を返す。節の抜粋には全体の id を添える", async () => {
  const { text } = await call("codelibrary_get", { ids: ["go/basics/3"] });
  assert.match(text, /id: `go\/basics\/3`/);
  assert.match(text, /出典: languages\/go\/basics\.go \d+〜\d+行目/);
  assert.match(text, /検証済みファイルからの抜粋です。前後の定義を含む全体は `go\/basics`。/);
  assert.match(text, /```go\n\/\/ 3\. Errors are values/);

  const whole = await call("codelibrary_get", { ids: ["go/basics"], response_format: "json" });
  const docs = whole.data["docs"] as Record<string, unknown>[];
  assert.match(String(docs[0]?.["code"]), /^\/\/ Go basics[\s\S]*fmt\.Println\("OK"\)\n\}$/);
  assert.equal(docs[0]?.["code_is_excerpt"], false);
});

test("get: 無い id は知らせる。全部が無ければエラーにして、id の探し方を示す", async () => {
  const mixed = await call("codelibrary_get", { ids: ["python/snippet/retry", "python/snippet/nothing"] });
  assert.equal(mixed.isError, false);
  assert.match(mixed.text, /見つからなかった id: python\/snippet\/nothing/);
  const none = await call("codelibrary_get", { ids: ["nothing"] });
  assert.equal(none.isError, true);
  assert.match(none.text, /codelibrary_search か codelibrary_list/);
});

test("get: 上限を超えるときは件数を減らし、入らなかった id を知らせる", async () => {
  const largest = [...corpus.docs].sort((a, b) => b.code.length - a.code.length).slice(0, 5).map((doc) => doc.id);
  const { text, data } = await call("codelibrary_get", { ids: largest, response_format: "json" });
  assert.ok(text.length <= CHARACTER_LIMIT, `${text.length} 文字`);
  const shown = (data["docs"] as unknown[]).length;
  assert.equal(shown + (data["deferred_ids"] as unknown[]).length, largest.length);
});

test("list: 引数なしは言語ごとの概要。条件つきは id と見出しの一覧", async () => {
  const overview = await call("codelibrary_list", { response_format: "json" });
  const languages = overview.data["languages"] as Record<string, unknown>[];
  assert.deepEqual(languages.map((info) => info["language"]), [...SUBJECT_IDS]);
  assert.equal(overview.data["total"], corpus.docs.length);
  const markdown = (await call("codelibrary_list", {})).text;
  for (const info of corpus.languages) assert.ok(markdown.includes(`| ${info.name} | ${info.id} |`), info.name);

  const snippets = (await call("codelibrary_list", { kind: "snippet", response_format: "json" })).data;
  assert.equal(snippets["total"], corpus.docs.filter((doc) => doc.kind === "snippet").length);
  const page = (await call("codelibrary_list", { language: "rust", limit: 5, response_format: "json" })).data;
  assert.equal(page["count"], 5);
  assert.equal(page["has_more"], true);
  assert.equal(page["next_offset"], 5);
  assert.match((await call("codelibrary_list", { language: "rust", limit: 5 })).text, /offset=5 を付けて呼ぶ/);
});

test("framework: 検索でも取得でも、ファイル一式が見出しつきで返る", async () => {
  const id = "tailwindcss/framework/theme-variables";
  const { text } = await call("codelibrary_search", { query: "Tailwind CSS v4: theme variables with @theme" });
  assert.match(text, new RegExp(`id: \`${id}\``));
  for (const heading of ["### package.json\n```json", "### src/input.css\n```css", "### verify.mjs\n```javascript"]) assert.ok(text.includes(heading), heading);
  const docs = (await call("codelibrary_get", { ids: [id], response_format: "json" })).data["docs"] as Record<string, unknown>[];
  assert.equal(docs[0]?.["code"], undefined);
  assert.ok((docs[0]?.["files"] as { path: string }[]).some((file) => file.path === "src/index.html"));
  assert.equal((await call("codelibrary_list", { language: "tailwindcss", response_format: "json" })).data["total"], 1);
});

test("compare: 言語ごとに1件ずつ並べ、当たらない言語は別に挙げる", async () => {
  const { text, data } = await call("codelibrary_compare", { query: "所有権", languages: ["rust", "sql"], response_format: "json" });
  assert.deepEqual(JSON.parse(text), data);
  assert.deepEqual((data["matched"] as Record<string, unknown>[]).map((doc) => doc["language"]), ["rust"]);
  assert.deepEqual(data["unmatched_languages"], ["sql"]);

  const markdown = (await call("codelibrary_compare", { query: "型推論" })).text;
  assert.match(markdown, /^# 言語ごとの比較: 「型推論」（\d+ 言語）/);
  assert.match(markdown, /## C\+\+: /);
  assert.ok(markdown.length <= CHARACTER_LIMIT);
  const nothing = (await call("codelibrary_compare", { query: "Kubernetes Ingress" })).text;
  assert.match(nothing, /どの言語にもありません/);
});

test("どのツールの返答も、文字数の上限に収まる", async () => {
  const calls: [string, Record<string, unknown>][] = [
    ["codelibrary_search", { query: "エラー", limit: 10 }],
    ["codelibrary_search", { query: "エラー", limit: 10, response_format: "json" }],
    ["codelibrary_list", { limit: 100 }],
    ["codelibrary_list", { kind: "basics", limit: 100 }],
    ["codelibrary_compare", { query: "エラー" }],
    ["codelibrary_compare", { query: "変数", response_format: "json" }],
    ...DOC_KINDS.map((kind): [string, Record<string, unknown>] => ["codelibrary_list", { kind, limit: 100, response_format: "json" }]),
  ];
  for (const [name, args] of calls) {
    const { text, isError } = await call(name, args);
    assert.equal(isError, false, `${name} ${JSON.stringify(args)}`);
    assert.ok(text.length > 0 && text.length <= CHARACTER_LIMIT, `${name} ${JSON.stringify(args)}: ${text.length} 文字`);
  }
});

test("HTTP: web 標準の Request を渡すと、ツールの結果が返る（同時に来ても混ざらない）", async () => {
  const handler = createMcpHandler(() => createServerFor(engine));
  const post = async (id: number, query: string): Promise<string> => {
    const response = await handler.fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "codelibrary_search", arguments: { query, limit: 1 } } }),
      }),
    );
    assert.equal(response.status, 200);
    return response.text();
  };
  const [python, go] = await Promise.all([post(1, "Python リトライ"), post(2, "Go os.Root")]);
  assert.match(python, /python\/snippet\/retry/);
  assert.match(go, /go\/snippet\/safe-root-fs/);
  const rejected = await handler.fetch(new Request("http://localhost/mcp", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }));
  assert.ok(rejected.status >= 400, "JSON でない本文は受け付けない");
});

test("search: 返すコードは、どの問いでも単体で実行できる全体（節の抜粋なら、それを含むファイル全体）", async () => {
  // 調整に使ってよい評価セットだけを使う（holdout2.json は確認専用なので、試験にも使わない）
  const questions = ["queries.json", "holdout.json"].flatMap(
    (name) => (JSON.parse(readFileSync(join(repoRoot, "connector", "eval", name), "utf8")) as { q: string }[]).map((item) => item.q),
  );
  let withCode = 0;
  for (const query of questions) {
    const output = await call("codelibrary_search", { query, response_format: "json" });
    const hits = (output.data["hits"] ?? []) as { id: string; code?: string; code_is_excerpt: boolean; code_source_id?: string }[];
    for (const hit of hits.filter((item) => item.code !== undefined)) {
      withCode += 1;
      assert.equal(hit.code_is_excerpt, false, `「${query}」で、抜粋のコードを返しています（${hit.id}）`);
      const source = engine.get(hit.code_source_id ?? hit.id);
      assert.ok(source && (source.kind === "snippet" || (source.kind === "basics" && !source.codeIsExcerpt)), `「${query}」のコードの出どころが、単体で実行できる文書ではありません`);
      assert.equal(hit.code, source.code);
    }
    const text = (await call("codelibrary_search", { query })).text;
    assert.doesNotMatch(text, /検証済みファイルからの抜粋です。[^\n]*\n\n```/, `「${query}」の本文で、抜粋のコードを載せています`);
  }
  assert.ok(withCode > 50, `コードを返した問いが少なすぎます（${withCode} 件）`);
});
