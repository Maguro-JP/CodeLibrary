import assert from "node:assert/strict";
import { test } from "node:test";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createEngine } from "../src/search/engine.ts";
import { secureFetch } from "../src/secure.ts";
import { createServerFor } from "../src/server.ts";

const TOKEN_A = "a".repeat(40);
const TOKEN_B = "b".repeat(40);
const engine = createEngine({ schemaVersion: 1, languages: [], docs: [] });
const handler = createMcpHandler(() => createServerFor(engine));

function post(headers: Record<string, string>, host = "example.test"): Request {
  return new Request(`https://${host}/api/mcp`, {
    method: "POST",
    // Request は URL から Host ヘッダーを作らないので、公開先が渡す形に合わせて自分で付ける
    headers: { host, "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
}

test("門番: 正しいトークンだけを通す（入れ替えのために、複数のトークンを同時に受け付ける）", async () => {
  const fetch = secureFetch(handler, { tokens: `${TOKEN_A}, ${TOKEN_B}` });
  for (const token of [TOKEN_A, TOKEN_B]) {
    const response = await fetch(post({ authorization: `Bearer ${token}` }));
    assert.equal(response.status, 200, token);
    assert.match(await response.text(), /codelibrary_search/);
  }
});

test("門番: トークンが無い、違う、形が違うリクエストは 401 で、ツールの一覧を返さない", async () => {
  const fetch = secureFetch(handler, { tokens: TOKEN_A });
  const rejected: Record<string, string>[] = [
    {},
    { authorization: `Bearer ${"c".repeat(40)}` },
    { authorization: `Bearer ${TOKEN_A}x` },
    { authorization: TOKEN_A },
    { "x-api-key": TOKEN_A },
    { authorization: "Bearer " },
  ];
  for (const headers of rejected) {
    const response = await fetch(post(headers));
    assert.equal(response.status, 401, JSON.stringify(headers));
    assert.doesNotMatch(await response.text(), /codelibrary_search/);
  }
  const viaQuery = await fetch(new Request(`https://example.test/api/mcp?token=${TOKEN_A}`, { method: "POST", body: "{}" }));
  assert.equal(viaQuery.status, 401, "URL に付けたトークンは受け付けない");
});

test("門番: トークンが未設定か短すぎるときは、誰も通さない", async () => {
  for (const tokens of [undefined, "", " , ", "short", "x".repeat(31)]) {
    const fetch = secureFetch(handler, { tokens });
    const presented = tokens === undefined || tokens.trim() === "" ? "anything" : tokens;
    assert.equal((await fetch(post({ authorization: `Bearer ${presented}` }))).status, 503, String(tokens));
  }
  // 短いトークンが混ざっていても、長さの足りるものだけを受け付ける
  const mixed = secureFetch(handler, { tokens: `short,${TOKEN_A}` });
  assert.equal((await mixed(post({ authorization: "Bearer short" }))).status, 401);
  assert.equal((await mixed(post({ authorization: `Bearer ${TOKEN_A}` }))).status, 200);
});

test("門番: Host を指定したときは、それ以外の名前で届いたリクエストを 403 にする", async () => {
  const fetch = secureFetch(handler, { tokens: TOKEN_A, allowedHosts: ["example.test"] });
  assert.equal((await fetch(post({ authorization: `Bearer ${TOKEN_A}` }))).status, 200);
  assert.equal((await fetch(post({ authorization: `Bearer ${TOKEN_A}` }, "evil.test"))).status, 403);
});
