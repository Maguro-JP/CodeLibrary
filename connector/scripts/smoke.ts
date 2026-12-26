/**
 * 用途: ビルドしたサーバー（dist/stdio.js）を実際に起動し、クライアントとしてつないでツールを呼ぶ自己検査。
 * 使い方: npm run build && npm run smoke
 *   1つでも期待と違えば、内容を表示して終了コード 1 で止まる。
 */
import { strict as assert } from "node:assert";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const entry = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "stdio.js");
const client = new Client({ name: "smoke-test", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: [entry], env: getDefaultEnvironment() }));

const textOf = (result: { content?: unknown }): string => (result.content as { text?: string }[])[0]?.text ?? "";

const { tools } = await client.listTools();
assert.deepEqual(tools.map((tool) => tool.name).sort(), ["codelibrary_compare", "codelibrary_get", "codelibrary_list", "codelibrary_search"]);

// 探す → id を取り出す → 全文を取る、の一連の流れ
const search = await client.callTool({ name: "codelibrary_search", arguments: { query: "Python リトライ 指数バックオフ", response_format: "json" } });
assert.ok(!search.isError, `search が失敗: ${textOf(search)}`);
const hits = (search.structuredContent as { hits: { id: string }[] }).hits;
assert.equal(hits[0]?.id, "python/snippet/retry");

const get = await client.callTool({ name: "codelibrary_get", arguments: { ids: [hits[0].id] } });
assert.ok(!get.isError, `get が失敗: ${textOf(get)}`);
assert.match(textOf(get), /実行して確認済み/);
assert.match(textOf(get), /def retry\(/);

const list = await client.callTool({ name: "codelibrary_list", arguments: {} });
assert.match(textOf(list), /CodeLibrary の蔵書（\d+ 件、言語とフレームワーク 13 種）/);

const compare = await client.callTool({ name: "codelibrary_compare", arguments: { query: "エラー処理", languages: ["go", "rust"] } });
assert.match(textOf(compare), /## Go: /);
assert.match(textOf(compare), /## Rust: /);

// 蔵書に無い話題は、作り話をせず「見つからない」と返す
const none = await client.callTool({ name: "codelibrary_search", arguments: { query: "Kubernetes の Ingress 設定" } });
assert.match(textOf(none), /はっきり当たる内容は見つかりませんでした/);

// 決まりから外れた入力は、AI が読めるエラーとして返る
const invalid = await client.callTool({ name: "codelibrary_search", arguments: { query: "" } });
assert.equal(invalid.isError, true, "空の問いは受け付けない");

await client.close();
console.error("自己検査: 通りました（ツール4つ、検索→取得、一覧、比較、該当なし、入力エラー）");
