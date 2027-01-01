import assert from "node:assert/strict";
import { test } from "node:test";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { limitBody, MAX_BODY_BYTES } from "../src/limit.ts";
import { createEngine } from "../src/search/engine.ts";
import { createServerFor } from "../src/server.ts";

const engine = createEngine({ schemaVersion: 1, languages: [], docs: [] });
const handler = limitBody(createMcpHandler(() => createServerFor(engine)));
const HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };

function post(body: string | ReadableStream<Uint8Array>, extra: Record<string, string> = {}): Request {
  return new Request("https://example.test/mcp", { method: "POST", headers: { ...HEADERS, ...extra }, body, duplex: "half" } as RequestInit);
}

test("本文の上限: ふつうの大きさの呼び出しは、そのまま通る", async () => {
  const response = await handler.fetch(post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /codelibrary_search/);
});

test("本文の上限: 余分なキーを大量に付けた呼び出しは 413 で、返答は小さい（B-021）", async () => {
  const extra = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${index}`, 1]));
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "codelibrary_search", arguments: { query: "x", ...extra } } });
  assert.ok(body.length > MAX_BODY_BYTES);
  const response = await handler.fetch(post(body));
  assert.equal(response.status, 413);
  assert.ok((await response.text()).length < 300);
});

test("本文の上限: Content-Length を小さく偽っても、読んだ量で断る", async () => {
  const chunk = new TextEncoder().encode("x".repeat(40_000));
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent++ < 4) controller.enqueue(chunk);
      else controller.close();
    },
  });
  const response = await handler.fetch(post(stream, { "content-length": "10" }));
  assert.equal(response.status, 413);
});

test("本文の上限: ちょうど上限の本文は断らない（中身の誤りとして 4xx を返すが、413 ではない）", async () => {
  const response = await handler.fetch(post("x".repeat(MAX_BODY_BYTES)));
  assert.notEqual(response.status, 413);
  const over = await handler.fetch(post("x".repeat(MAX_BODY_BYTES + 1)));
  assert.equal(over.status, 413);
});

test("本文の上限: 上限の中の誤った入力でも、返答は入力の数倍に収まる", async () => {
  const extra = Object.fromEntries(Array.from({ length: 4_000 }, (_, index) => [`k${index}`, 1]));
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "codelibrary_search", arguments: { query: "x", ...extra } } });
  assert.ok(body.length <= MAX_BODY_BYTES);
  const response = await handler.fetch(post(body));
  assert.ok((await response.text()).length < MAX_BODY_BYTES * 4);
});
