/**
 * 用途: HTTP の入口で、リクエストの本文の大きさに上限を付ける。
 * 使い方: export const handler = limitBody(createMcpHandler(...));
 * 設計の要点:
 *   - 検索の問いは短いので、上限は小さくてよい。大きな本文は、解釈する前に 413 で断る
 *     （入力の誤りを伝える文は入力に比例して大きくなるので、入力の側を抑える）。
 *   - Content-Length は申告にすぎない。実際に読んだ量でも確かめ、上限を超えたら読むのをやめる。
 */
import type { McpHttpHandler } from "@modelcontextprotocol/server";

/** 受け付ける本文の上限（バイト）。ツールの呼び出しは数百バイトなので、十分な余裕がある。 */
export const MAX_BODY_BYTES = 64 * 1024;

function tooLarge(maxBytes: number): Response {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32600, message: `Request body is too large (limit: ${maxBytes} bytes).` }, id: null },
    { status: 413 },
  );
}

export function limitBody(handler: McpHttpHandler, maxBytes: number = MAX_BODY_BYTES): McpHttpHandler {
  return {
    ...handler,
    async fetch(request, options) {
      if (request.body === null) return handler.fetch(request, options);
      if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return tooLarge(maxBytes);

      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return tooLarge(maxBytes);
        }
        chunks.push(value);
      }
      const body = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
      // 読み終えた本文で、同じ内容のリクエストを作り直して渡す
      return handler.fetch(new Request(request.url, { method: request.method, headers: request.headers, body, signal: request.signal }), options);
    },
  };
}
