/**
 * 用途: HTTP（Streamable HTTP）でつなぐための入口。web 標準の Request を受けて Response を返す。
 * 使い方: handler.fetch(request) を、ホスティング先の関数から呼ぶ。
 * 注意: ここでは認証をしていない。外に公開するときは、必ず secure.ts の secureFetch を通す（api/mcp.js がそうしている）。
 */
import { createMcpHandler } from "@modelcontextprotocol/server";
import { defaultEngine } from "./corpus.ts";
import { limitBody } from "./limit.ts";
import { createServerFor } from "./server.ts";

export const handler = limitBody(createMcpHandler(() => createServerFor(defaultEngine)));
