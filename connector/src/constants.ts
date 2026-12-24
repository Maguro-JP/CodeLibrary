/** サーバー全体で使う定数。 */

export const SERVER_NAME = "codelibrary-mcp-server";
export const SERVER_VERSION = "0.1.0";

/** 1回の返答の文字数の上限。超えるときは、文を切らずに件数を減らす。 */
export const CHARACTER_LIMIT = 25_000;

/** 接続したクライアント（AI）に最初に伝える、このサーバーの使い方。 */
export const SERVER_INSTRUCTIONS = [
  "CodeLibrary は、主要なプログラミング言語の「早見表」「つまずきやすい点」「実行して確かめたコード」を引くための蔵書です。",
  "コードはすべて、実際に実行して最後まで通ったことを確かめたものです。返答には検証した日と処理系の版が付きます。",
  "使い方: まず codelibrary_search で探す（言語名を問いに入れると、その言語に絞られる）。全文は codelibrary_get、一覧は codelibrary_list、言語どうしの比較は codelibrary_compare。",
  "フレームワークは、ビルドして確かめた例が一部だけあります（kind=framework）。当たる内容が無いときは「該当なし」と返すので、別の情報源を使ってください。",
].join("\n");
