/** MCP サーバーの組み立て。ツールの登録はここに集める。 */
import { McpServer } from "@modelcontextprotocol/server";
import { SERVER_INSTRUCTIONS, SERVER_NAME, SERVER_VERSION } from "./constants.ts";
import type { Engine } from "./search/engine.ts";
import { registerCompareTool } from "./tools/compare.ts";
import { registerGetTool } from "./tools/get.ts";
import { registerListTool } from "./tools/list.ts";
import { registerSearchTool } from "./tools/search.ts";

/**
 * 新しいサーバーを1つ作る。接続（stdio）やリクエスト（HTTP）ごとに呼ばれるので、毎回新しく作って返す。
 * 検索エンジンは読むだけなので、外で1つ作ったものを共有する。
 */
export function createServerFor(engine: Engine): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { instructions: SERVER_INSTRUCTIONS });
  registerSearchTool(server, engine);
  registerGetTool(server, engine);
  registerListTool(server, engine);
  registerCompareTool(server, engine);
  return server;
}
