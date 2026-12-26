/**
 * 用途: Vercel Functions の入口。/api/mcp に来たリクエストを、門番（固定トークンの検査）を通して MCP サーバーに渡す。
 * 使い方: Vercel の環境変数に MCP_AUTH_TOKENS（32文字以上。カンマ区切りで複数可）と、
 *         MCP_ALLOWED_HOSTS（公開ドメイン。カンマ区切り。省略可）を設定してデプロイする。
 * 補足: ここは素の JavaScript にしている。TypeScript の変換は npm run build（tsc）に一本化し、
 *       ビルド結果の dist/ を読み込むだけにすると、手元と公開先で同じコードが動く。
 */
import { handler } from "../dist/http.js";
import { secureFetch } from "../dist/secure.js";

const allowedHosts = (process.env.MCP_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

export default {
  fetch: secureFetch(handler, { tokens: process.env.MCP_AUTH_TOKENS, allowedHosts }),
};
