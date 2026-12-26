/**
 * 用途: MCP の HTTP ハンドラーの手前に置く「門番」。固定トークン（合言葉）を持つリクエストだけを通す。
 * 使い方: const fetch = secureFetch(handler, { tokens: process.env.MCP_AUTH_TOKENS, allowedHosts: ["example.vercel.app"] });
 *         公開先の関数から export default { fetch } として返す。
 * 設計の要点:
 *   - 検査は SDK の requireBearerAuth に任せる（ヘッダーの解釈、401 の返し方、期限の確認を自前で書かない）。
 *   - トークンが未設定・短すぎるときは、誰も通さない（設定を忘れたまま公開しても、開いた状態にならない）。
 *   - トークンはカンマ区切りで複数置ける（入れ替えのとき、新旧を同時に受け付けるため）。
 */
import { createHash, timingSafeEqual } from "node:crypto";
import {
  hostHeaderValidationResponse,
  OAuthError,
  OAuthErrorCode,
  requireBearerAuth,
  type AuthInfo,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";

/** トークンの最小の長さ。短い合言葉は総当たりで当てられるので受け付けない。 */
const MIN_TOKEN_LENGTH = 32;
/** 検査に通ったあと、SDK に伝える有効期間（秒）。固定トークンに期限は無いが、SDK は期限の無い結果を拒むため毎回付ける。 */
const ACCEPTED_FOR_SECONDS = 300;

/** 検査に通ったあと、ツール側に渡す名札。本物のトークンは渡さない。 */
const REDACTED = "redacted";

export interface SecureOptions {
  /** 受け付けるトークン。カンマ区切りで複数（環境変数の値をそのまま渡す）。 */
  tokens: string | undefined;
  /** 受け付ける Host 名（ポート無し）。空のときは Host を検査しない。 */
  allowedHosts?: string[];
}

/** 長さの違いからも情報が漏れないよう、ハッシュ（固定長の指紋）にしてから比べる。 */
function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function secureFetch(handler: McpHttpHandler, options: SecureOptions): (request: Request) => Promise<Response> {
  const accepted = (options.tokens ?? "")
    .split(",")
    .map((token) => token.trim())
    .filter((token) => token.length >= MIN_TOKEN_LENGTH)
    .map(digest);
  const allowedHosts = options.allowedHosts ?? [];

  const gate = requireBearerAuth({
    verifier: {
      async verifyAccessToken(presented: string): Promise<AuthInfo> {
        const presentedDigest = digest(presented);
        // 途中で抜けず、全部と比べる（何番目に当たったかを応答時間から推測させない）
        let matched = false;
        for (const candidate of accepted) {
          if (timingSafeEqual(candidate, presentedDigest)) matched = true;
        }
        if (!matched) throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid token");
        return {
          token: REDACTED,
          clientId: "owner",
          scopes: [],
          expiresAt: Math.floor(Date.now() / 1000) + ACCEPTED_FOR_SECONDS,
        };
      },
    },
  });

  return async function fetch(request: Request): Promise<Response> {
    if (accepted.length === 0) {
      // 設定漏れ。開けずに閉じる
      return Response.json({ error: "server_misconfigured" }, { status: 503 });
    }
    if (allowedHosts.length > 0) {
      const rejected = hostHeaderValidationResponse(request, allowedHosts);
      if (rejected) return rejected;
    }
    const auth = await gate(request);
    if (auth instanceof Response) return auth;
    return handler.fetch(request, { authInfo: auth });
  };
}
