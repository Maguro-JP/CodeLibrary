# コネクタを claude.ai のカスタムコネクタとして公開する方法の調査（公開先と認証）

- 調べた日: 2026-12-01 (JST)。出所の URL はすべてこの日に読みました。
- 対象: MCP TypeScript SDK v2（@modelcontextprotocol/server 2.4.0）で書いた、状態を持たない読み取り専用のサーバー（ツール4つ）。公開先の第一候補は Vercel の Hobby プラン。使うのは持ち主1人。
- この調査では何もデプロイしていません。アカウントの作成も、外部サービスへの登録もしていません。リポジトリは読んだだけです。

各項目の末尾に、確かさを次の印で付けています。

| 印 | 意味 |
|---|---|
| [実行] | 手元で動かして確かめた（出力は 8 章） |
| [複数] | 公式の文書を2か所以上で確かめた |
| [1件] | 公式の文書1か所だけで確かめた |
| [未確認] | 確かめていない。推定、または公開後に確かめる必要がある |

## 0. 結論

推奨: 「Vercel（Hobby）に載せ、固定トークンをリクエストヘッダーで検査する」方式（3章の c）です。

- 理由1: 持ち主1人が使う、機密ではない内容に見合う守りで、実装は門番1ファイル（約55行）と環境変数1つで済みます。検査の本体は SDK の `requireBearerAuth` に任せられます [実行]。
- 理由2: トークンは URL に出ないので、ログや画面に残りにくく、漏れたときは環境変数を替えるだけで無効にできます。
- 理由3: ただし前提が1つあります。claude.ai の「Add custom connector」の画面に「Request headers」欄が出ることです。この機能はベータで、出るかどうかはアカウントによります（2.3節）。最初にここを画面で確かめてください。

選ばなかった案:

- a（認証なし + 秘密の URL）: どのプランでも確実に使えますが、URL そのものが鍵になり、設定画面やログに残ります。Request headers 欄が出なかった場合の「当面の代わり」としてだけ勧めます。
- b（OAuth）: 最も堅い方式ですが、認証サービスの契約と設定、トークン検証、メタデータの配信が要り、1人で使う非機密の蔵書には手間が見合いません。
- 自前の認可サーバー: SDK v2 にはトークンを発行する側の部品が無く（4章）、数百行と保存先が要るため勧めません。
- Cloudflare Workers: SDK との相性は良いのですが、Node.js とは別の実行環境で、無料枠の CPU 上限（1回 10 ms）に対して手元の実測が約 4 ms と余裕が小さいため、第一候補にはしません（6章）。

## 1. 持ち主が決めること

1. 公開するかどうか
   - 公開する: claude.ai の Web とモバイルから使うには必須です。claude.ai は Anthropic のクラウドから接続するので、手元の PC で動くサーバーには届きません [複数]。
   - 公開しない: Claude Code だけで使うなら、今の標準入出力（stdio）のままで足り、公開は不要です。
2. 認証方式（まず claude.ai の追加画面に「Request headers」欄があるかを見る）
   - 欄がある: c（固定トークン）。推奨。
   - 欄が無い: a（秘密の URL）で始めて、欄が出たら c に替える。推奨はこちら。/ b（OAuth）に進む。/ 公開を見送る。
3. 費用
   - Vercel Hobby: 0 円。上限を超えても課金されず、止まります（多くの場合30日待ちで、自動では再開しません）。「個人の非商用の利用」に限られます [複数]。
   - Vercel Pro: 月 20 ドル。商用にする、共同作業者を入れる、ログを長く残す、といった必要が出たとき。
   - Claude 側: カスタムコネクタは Free（1個まで）から Max まで使えます。追加の費用はありません [複数]。
4. デプロイのきっかけ
   - Git 連携（main に入ると自動で公開）: 手間が無い。ただし Hobby の非公開リポジトリには「コミットの作者が Vercel の持ち主本人であること」という条件があり、Claude 名義のコミットが止められる可能性があります（5.4節）。
   - 手動（`vercel deploy --prod`）: 確実。公開の時機を自分で決められます。
5. Node.js のバージョン: 22 に固定するか。今の `engines`（`>=22.18`）のままだと、Vercel では 26 系が選ばれます [1件]。前提どおり 22 にするなら `"node": "22.x"` に変えます。
6. 公開 URL の名前: `https://<プロジェクト名>.vercel.app/api/mcp` の形になります。プロジェクト名は誰でも見られる URL に入るので、入れたくない語は避けます。
7. Claude Code からのつなぎ方: stdio のまま（今のまま、通信なし）/ claude.ai のコネクタを自動で引き継ぐ / `claude mcp add` で直接登録、のどれにするか。

## 2. claude.ai のカスタムコネクタの要件（2026年末時点）

### 2.1 つなぎ方と URL

- トランスポート（通信の方式）: Streamable HTTP を使います。古い HTTP+SSE も受け付けますが、廃止に向かっています。追加画面では、URL が `/sse` で終わると古い方式が選ばれます [複数]。
- 接続元: どのアプリ（Web、デスクトップ、モバイル、Cowork）でも、Anthropic のクラウドからサーバーへ接続します。手元の端末からではありません [複数]。
- URL の条件 [複数]
  - HTTPS で、標準の 443 番ポート。ポート番号つきの URL にはつながりません。
  - 公開インターネットから届くこと。名前解決の結果がすべて公開の IPv4 アドレスであること（IPv6 だけのホストには届きません）。
  - 別のホストへ転送（リダイレクト）しないこと。転送されると認証ヘッダーが落とされ、失敗します。
  - パスまで含めて、サーバーが受け付ける URL をそのまま入れます（例: `https://example.com/mcp`）。
- 使える機能: ツール、プロンプト、リソース。ツールの結果はテキストと画像。リソースの購読とサンプリングには未対応です [1件]。今回のサーバーはツールだけなので影響ありません。
- プロトコルの世代: SDK v2 の `createMcpHandler` は、新しい世代（2026-07-28）と従来の世代（2025 年の各版）の両方に答えます。手元で公式クライアントをつなぎ、両方で動くことを確かめました [実行]。claude.ai 側がどちらで接続してくるかは未確認です [未確認]。

### 2.2 プランと、アプリごとの違い

| 場面 | 使えるか | 補足 |
|---|---|---|
| プラン | Free、Pro、Max、Ultra、Team、Enterprise | Free は1個まで。Team と Enterprise は Owner が追加する [複数] |
| claude.ai（Web） | 追加と利用ができる | Customize > Connectors > 「+ Add」>「Add custom connector」[複数] |
| モバイルアプリ | 追加済みのコネクタを利用できる | 会話ごとにオンとオフを切り替える。モバイルから追加できるかは文書に記載が無い [1件 / 追加は未確認] |
| Claude Code（端末） | claude.ai のアカウントでログインしていれば、追加済みのコネクタが自動で使える | API キーでログインしているときは読み込まれない。`/mcp` で確認できる [1件] |
| Claude Code（クラウドのセッション） | ホスト側から渡される | 再認証は claude.ai の設定画面で行う [1件] |
| Claude Code（直接登録） | `claude mcp add --transport http <名前> <URL> --header "Authorization: Bearer <トークン>"` | この場合は手元の端末から直接つながる。同じ URL を両方に登録すると、直接登録が優先される [複数] |

### 2.3 認証の選択肢

追加画面の「Authentication」は、「Sign in now」「Sign in when needed」「No sign in」の3択です [複数]。

| 種類 | 内容 | 使える範囲 |
|---|---|---|
| OAuth | 利用者ごとにサインインする。Claude の名乗り方は、Anthropic が公開する身元（CIMD）、自動登録（DCR）、自分で登録した OAuth クライアントの3通り | 既定で使える [複数] |
| 認証なし | URL を知っていれば誰でも使える | 既定で使える [複数] |
| リクエストヘッダー（固定の資格情報） | API キーやトークンを1回入力すると、Claude が毎回のリクエストのヘッダーに付けて送る | ベータ。下の注意を参照 |

リクエストヘッダーについて分かったこと:

- 入力のしかた: 「No sign in」を選び、「Request headers」欄にヘッダー名と値を入れます。名前は `authorization`、`x-api-key`、`x-auth-token` などの標準的なものなら、どのコネクタでも使えます。それ以外の名前は Anthropic の承認が要ります [複数]。入れられるのは最大4個です [1件]。
- 値はそのまま送られます。`Authorization` に入れるなら、`Bearer ` と半角スペースを自分で付けます（例: `Bearer abc...`）。付け忘れるとサーバーは 401 を返します [複数]。
- 値は暗号化して保存され、保存後は再表示されません [複数]。
- 追加したあとは、認証の設定も URL も変えられません。変えるときは、コネクタを削除して作り直します [複数]。
- 使える範囲についての記述が、文書によって違います。
  - ヘルプセンターの記事は、Pro と Max の手順の中に「Request headers」の項を載せています [1件]。
  - 開発者向けの文書2か所は、「ベータで、限られた組織だけ。欄が見えなければ、まだ使えない」と書いています [複数]。
  - したがって、持ち主のアカウントで欄が出るかは、画面を開いて確かめるしかありません [未確認]。
- サーバー側への注意として、「トークンを URL のクエリー（`?token=` など）で受け取らない」ことが明記されています。URL はログや履歴に残るためです [1件]。

OAuth を使う場合に Claude が求めること（b を選ぶときの条件）[複数]:

- 未認証のリクエストに 401 を返し、`WWW-Authenticate` ヘッダーで保護リソースのメタデータ（RFC 9728）の場所を示す。
- 認可サーバーが DCR（動的クライアント登録）か CIMD（クライアント ID メタデータ文書）のどちらかに対応する。
- PKCE（S256）に対応する。
- コールバック URL として `https://claude.ai/api/mcp/auth_callback`（Web など）と、Claude Code 用のループバック（`http://localhost:<任意のポート>/callback`）を受け付ける。
- 登録・トークンの各エンドポイントが 10 秒以内に答える。

### 2.4 大きさと時間の上限

| 項目 | claude.ai とデスクトップ | Claude Code |
|---|---|---|
| ツールの結果の大きさ | 約 150,000 文字 [1件] | 既定 25,000 トークン（`MAX_MCP_OUTPUT_TOKENS` で変更可）[複数]。50,000 文字を超えるテキストはファイルに保存され、会話にはその場所だけが入る [1件] |
| ツール1回の制限時間 | 240 秒 [1件] | `MCP_TOOL_TIMEOUT` で変更可 [複数] |
| ツールの説明 | 記載なし [未確認] | 先に読み込む説明とサーバーの使い方の文は 4,096 文字、検索で読み込む説明は 16,384 文字で切られる [1件] |
| ツール名 | ディレクトリ掲載の審査基準では 64 文字以内 [1件] | `mcp__<サーバー>__<ツール>` の全体で 128 文字以内 [1件] |
| ツールの個数 | 上限の記載は見つからなかった [未確認] | 固定の上限なし [1件] |

今回のサーバーは、ツール名が最長 19 文字、説明が最長 533 文字、使い方の文が 311 文字、ツール一覧の全体が約 5,000 文字で、どの上限にも収まっています [実行]。1回の返答の上限は 25,000 文字にしてあるので、claude.ai の約 150,000 文字にも収まります。

### 2.5 審査は要らない

カスタムコネクタは、URL を入れて追加するだけで、Anthropic の審査はありません。ディレクトリに載せる場合だけ審査があります [複数]。今回は1人で使うので、掲載は不要です。

## 3. 「誰でも読める状態にしない」方式の比較

| 観点 | a. 認証なし + 秘密の URL | b. OAuth（外部の認証サービス） | c. 固定トークン（リクエストヘッダー） |
|---|---|---|---|
| claude.ai で使えるか | 使える。認証なしは既定で対応 [複数] | 使える。既定で対応。2.3節の条件を満たす認可サーバーが要る [複数] | 条件つき。追加画面に Request headers 欄が出るアカウントだけ（ベータ）[複数]。持ち主の画面では未確認 |
| Claude Code で使えるか | 使える | 使える（ブラウザーでサインイン）[1件] | 使える（`--header`）[複数] |
| 守れる範囲 | URL を知らない人から守れる。URL が漏れると誰でも読める。URL は claude.ai の設定画面、Vercel のログ、不具合報告に貼る情報などに現れる | サインインできた人だけが通る。ただし「誰がサインインできるか」を認証サービス側で絞らないと、登録した他人も通ってしまう | トークンを知らない人から守れる。トークンは URL に出ず、claude.ai では暗号化して保存され、再表示されない |
| 実装の手間 | 約10行（パスの一部を秘密の値と比べる）。追加のサービスなし | サーバー側 60〜100行（見積もり）と JWT 検証のライブラリ（jose など）。加えて認証サービスの設定（CIMD か DCR の有効化、サーバー URL の登録、サインインできる人の制限）と、メタデータを返す経路 [未確認: 行数は見積もり] | 約55行の門番1ファイルと環境変数1つ。検査の本体は SDK の部品 [実行] |
| 費用 | 0 円 | 認証サービスの無料枠で足りる見込み。例: WorkOS AuthKit は月間 100 万人まで無料 [1件]。Clerk、Stytch、Auth0 の料金は未確認 | 0 円 |
| 新米が保守できるか | できる。仕組みが最も単純 | 重い。OAuth の用語（発行者、対象、スコープ、更新トークン）と、外部サービスの画面・仕様変更に付いていく必要がある | できる。覚えることは「環境変数を替えて再デプロイし、コネクタを作り直す」だけ |
| 鍵の入れ替え | URL を替える（コネクタの作り直しが必要） | 認証サービス側で無効にする | 環境変数を替える（コネクタの作り直しが必要） |
| 弱点 | Claude の開発者向け文書は、資格情報を URL に入れる方式を勧めていない（クエリーでの受け取りを禁じる記述）[1件]。パスに入れても、ログに残る点は同じ | 設定を誤ると「誰でもサインインすれば読める」状態になる。失敗の原因が自分のコード、認証サービス、Claude のどこにあるか切り分けにくい | トークンは1つの共有の合言葉で、誰が使ったかは区別できない（1人で使うので問題にならない）。ベータの機能に依存する |

補足:

- a には、コードを書かない変形もあります。Vercel の Deployment Protection を「All Deployments」にし、「Protection Bypass for Automation」の秘密の値を URL のクエリーに付ける方法です。どのプランでも使えます [1件]。ただし、claude.ai がクエリーつきの URL をそのまま保持して送るか、Vercel の認証画面の応答を Claude がどう扱うかは確かめていません [未確認]。
- b の認証サービスの例: WorkOS AuthKit（CIMD と DCR に対応）、Clerk（CIMD と DCR に対応）、Stytch（DCR に対応）。いずれも各社の文書で確認しました [複数: 各社1件ずつ]。実際に claude.ai とつないだ確認はしていません [未確認]。
- どの方式でも、Vercel の静的配信で索引のファイルが直接読めてしまう落とし穴（5.3節）を塞がないと、認証の意味が無くなります。

## 4. SDK v2 の部品で、どこまで自前で書かずに済むか

手元の型定義（`@modelcontextprotocol/server` 2.4.0 の `dist/index.d.mts`）と、SDK の公式文書の両方で確かめました [複数]。固定トークンの検査は実際に動かしました [実行]。

| 部品 | してくれること | 自分で書くもの |
|---|---|---|
| `requireBearerAuth(options)` | `Authorization: Bearer ...` の読み取り、検査、期限切れの拒否、スコープの確認、対象（`expectedResource`）の照合。失敗時は 401 か 403 の応答（`WWW-Authenticate` つき）を作る。web 標準の `Request` を受けるので、Vercel にそのまま置ける | `verifier.verifyAccessToken(token)` の中身だけ。固定トークンなら「合言葉と一致するか」、OAuth なら「JWT の署名と発行者が正しいか」 |
| `verifyBearerToken` と `bearerAuthChallengeResponse` | 上の2段階を別々に使う版 | 同上 |
| `oauthMetadataResponse` / `buildOAuthProtectedResourceMetadata` / `getOAuthProtectedResourceMetadataUrl` | OAuth の「保護リソースのメタデータ」（RFC 9728）と、認可サーバーのメタデータの写しを返す | 認可サーバーのメタデータ（外部サービスのものを渡す） |
| `requireScopes` と、ツール登録時の `scopeChallenge` | ツールごとに必要なスコープを確かめ、足りなければ 403 を返す | 必要なスコープの名前 |
| `hostHeaderValidationResponse` / `originValidationResponse` | Host と Origin を許可リストと照合し、外れたら 403 を返す | 許可するホスト名の一覧 |
| `createMcpHandler(factory)` | `handler.fetch(request, { authInfo })` で、検査済みの情報をツールに渡す。ハンドラー自身は検査を一切しない | 手前に門番を置くこと |

SDK に無いもの:

- トークンを発行する側（認可サーバー）。サインインの画面、DCR や CIMD の受け付け、トークンの保存。公式文書は「新しいサーバーでは専用の認証サービスを使う」ことを勧めており、v1 にあった部品は `@modelcontextprotocol/server-legacy/auth` に凍結されています [1件]。
- JWT の署名検証そのもの（jose などのライブラリを使う）。
- 回数の制限（レート制限）。公開先の機能を使う。

使ってみて分かった注意点 [実行]:

- `verifyAccessToken` が返す `AuthInfo` に `expiresAt`（期限）が無いと、SDK は 401 で拒みます。固定トークンには期限が無いので、検査のたびに「今から5分後」を入れます。
- 検査に落ちたときは、`OAuthError(OAuthErrorCode.InvalidToken, ...)` を投げると 401 になります。ほかの例外は 500 になります。
- ヘッダーが無い、`Bearer` の付け忘れ、空のトークンは、検査関数が呼ばれる前に SDK が 401 にします。

## 5. Vercel への載せ方

### 5.1 最小構成

Vercel Functions（Node.js ランタイム）は、web 標準の形のハンドラーをそのまま受け付けます。`api/` ディレクトリのファイルが1つの関数になり、`export default { fetch(request) { ... } }` と書くと、すべての HTTP メソッドがその関数に届きます [複数]。`createMcpHandler` が返すものと同じ形なので、変換の層は要りません。

| 項目 | 内容 | 確かさ |
|---|---|---|
| 置き場所 | プロジェクトのルート（今回は `connector/`）の `api/mcp.js`。URL は `/api/mcp` | [複数] |
| export の形 | `export default { fetch }`。`fetch` は `(request: Request) => Promise<Response>` | [複数] |
| 素の JavaScript にする理由 | `api/` の `.ts` は Vercel 側の変換にかかる。このプロジェクトは `.ts` 付きの import など新しい TypeScript の設定を使っているので、変換は自分の `tsc` に一本化し、`api/mcp.js` は `dist/` を読み込むだけにする | 設計上の判断。Vercel 側の変換が通るかは試していない [未確認] |
| ES モジュール | `package.json` に `"type": "module"` があるので、`.js` のまま ES モジュールとして扱われる | [1件] |
| ビルド | `package.json` に `vercel-build` スクリプトを置くと、関数に含めるビルド結果を作れる（公式の手順）。中身は `npm run build`（索引の作成と `tsc`） | [1件]。Vercel 上では未実行 [未確認] |
| JSON の同梱 | `dist/corpus.js` が `import ... with { type: "json" }` で索引を読む。Vercel が使う追跡ライブラリ（@vercel/nft 1.11.18）を単体で動かし、`dist/generated/corpus.json` が同梱の対象に入ることを確かめた。念のため `vercel.json` の `includeFiles` にも書く | 追跡ライブラリ単体は [実行]。Vercel 上のビルドは [未確認] |
| vercel.json | 必須ではない。置くのは、関数の設定（`maxDuration`、`includeFiles`）と、`/mcp` を `/api/mcp` に読み替える `rewrites` を使いたいとき | [複数] |
| Node.js の版 | 22、24、26 が選べ、既定は 26。`engines` が `>=22.x` の形だと 26 になる。22 にするなら `"22.x"` | [1件] |
| 索引の元データ | `npm run index` は `connector/` の外（`languages/`、`snippets/`）を読む。Root Directory を設定しても、既定ではその外のファイルをビルドで読める | [1件] |

`vercel build` を手元で動かしてビルド全体を確かめようとしましたが、この調査の環境では権限の判定で実行できませんでした。そのため、Vercel 上でのビルドの成否は未確認です。最初のデプロイで確かめる項目を 7.1 節にまとめました。

### 5.2 モノレポの一部（connector/）だけをデプロイする

- プロジェクトの設定の「Root Directory」に `connector` を指定します。インストールとビルドはその中で行われます [複数]。
- このリポジトリは npm のワークスペースを使っていないので、「変更が無いプロジェクトのビルドを省く」機能の対象外です。文書によれば、ワークスペースの定義に入らない変更は全体の変更として扱われ、ビルドされます [1件]。つまり、`snippets/` だけを変えたコミットでも再ビルドされる見込みですが、実際の挙動は公開後に確かめてください [未確認]。
- 索引の作成は、検証台帳と内容が合わないコードがあると失敗します。Vercel ではビルドが失敗すると、直前の公開が残ります。未検証のコードが公開されない、という今の性質は保たれます（仕組みからの推定）[未確認]。

### 5.3 落とし穴: 静的配信で索引が丸見えになる

最も注意が要る点です。

- フレームワークの指定が「Other」のとき、出力ディレクトリは「`public` があればそこ、無ければプロジェクトのルート」になります。`public` が無いと、ルートのファイルがそのまま静的に配信されます [1件]。
- その場合、`https://<ホスト>/dist/generated/corpus.json` のような URL で、索引（蔵書の中身の全部）が、門番を通らずに誰でも読める状態になるおそれがあります。
- 対策: `connector/public/` を作り、害の無い小さなファイルを1つだけ置きます。加えて `vercel.json` に `"outputDirectory": "public"` を書きます。
- 公開したら、次の URL がすべて 404 になることを必ず確かめます（7.1節）。`/dist/generated/corpus.json`、`/src/corpus.ts`、`/verified.json`、`/package.json`。
- なお、ビルドログとソースを見る特別なパス（`/_logs` と `/_src`）は、常に Vercel のチームのメンバーだけに制限されています [1件]。

### 5.4 非公開リポジトリと連携したときの挙動

- Hobby で使えるのは、個人の GitHub アカウントが持つ非公開リポジトリです。GitHub の組織が持つ非公開リポジトリからは、Hobby にデプロイできません [複数]。持ち主のリポジトリがどちらに当たるかは、この調査では確かめていません [未確認]。
- Hobby では、コミットの作者が Vercel の持ち主本人（GitHub と連携したアカウント）でなければ、デプロイが止められます [複数]。一方、同じ文書に「これは組織のリポジトリのコミット作者にだけ当てはまり、個人アカウントの共同作業者には当てはまらない」という記述もあり、個人のリポジトリで Claude 名義のコミットがどう扱われるかは読み切れません [未確認]。このリポジトリには Claude 名義のコミットがあり、毎日のスニペット追加もあるので、最初に確かめる点です。止められた場合は、自分で `vercel deploy --prod` を実行すれば公開できます。
- ブランチや PR への push は「プレビュー」のデプロイになります。Hobby のデプロイは1日 100 回までです [1件]。
- Deployment Protection（配備の保護）の範囲が「Standard Protection」なら、本番のドメインは公開、プレビューとデプロイごとの URL は Vercel へのログインが必要になります。「All Deployments」にすると本番も保護され、Claude が届かなくなります [複数]。新しいプロジェクトの既定がどちらかは確かめていません [未確認]。
- 環境変数（トークン）は「Production」にだけ設定します。プレビューには値が無いので、門番が 503 を返して閉じたままになります [実行: 未設定なら 503]。環境変数は保存時に暗号化され、「Secret」型にすると保存後は読み出せません。変更は、次のデプロイから効きます [1件]。

### 5.5 Hobby プランの制限

| 項目 | 値 | 確かさ |
|---|---|---|
| 関数の実行時間 | 既定も最大も 300 秒 | [複数] |
| 関数の呼び出し | 月 100 万回 | [複数] |
| CPU の実働時間（Active CPU） | 月 4 時間 | [複数] |
| 確保メモリー | 月 360 GB 時間。関数は最大 2 GB / 1 vCPU | [複数] |
| 転送量 | 月 100 GB | [複数] |
| リクエスト本文と応答本文 | それぞれ 4.5 MB（ストリーミングの応答は別） | [1件] |
| 関数の大きさ | 展開後 250 MB | [1件] |
| ランタイムのログ | 1時間分 | [複数] |
| デプロイ | 1日 100 回 | [1件] |
| 防火壁（WAF） | カスタムルール3個（うちレート制限は1個）、IP ブロック 10 個 | [複数] |
| 上限を超えたとき | 課金はされず、止まる。多くの場合 30 日待ち。止まった状態は自動では戻らない | [複数] |
| 商用利用 | 不可。利用規約に「Hobby は個人の、または非商用の利用に限る」とある（2026-10-19 改定版） | [複数: 利用規約が一次情報。公正利用の指針の本文は取得できず、同じ文言を引く第三者の記事4件で確認] |
| 共同作業 | 非公開リポジトリでは不可 | [複数] |

手元の実測では、冷えた状態からの読み込みに CPU 約 200 ms、検索1回に CPU 約 4 ms でした [実行: この環境の CPU での値。Vercel 上では未計測]。1人で月に数千回使っても、CPU の枠（月 4 時間 = 1,440 万 ms）には十分に収まります。気にすべきは自分の利用量ではなく、他人からの大量アクセスです（7.3節）。

## 6. Vercel 以外の選択肢: Cloudflare Workers

| | 内容 |
|---|---|
| 利点 | SDK の公式文書が Workers を例にしており、`export default handler` でそのまま載る [1件]。無料枠は1日 10 万リクエスト [複数]。秘密の値は `wrangler secret` で管理できる。将来 OAuth が要るようになったとき、Cloudflare 製の部品（workers-oauth-provider。認可サーバー側も含む）や Cloudflare Access が使える [1件] |
| 欠点 | Node.js ではなく別の実行環境（workerd）で動く。門番が使う `node:crypto` は対応済みで、互換日付が 2026-08-04 以降なら追加の設定も要らない [1件] が、今の「Node.js 22 でそのまま動く」前提からは外れ、動作は試していない [未確認]。無料枠は1リクエストあたり CPU 10 ms、起動は1秒以内 [複数]。手元の実測（検索1回 約 4 ms、起動 約 200 ms）では余裕が小さく、超えると有料プランが要る。新しい道具（wrangler）とアカウントを覚える必要がある |
| 判断 | 第一候補は Vercel のまま。Hobby の「非商用」の条件に合わなくなったとき、または OAuth を自前で持ちたくなったときの乗り換え先として覚えておく |

Cloudflare の無料枠に商用利用の制限があるかは確かめていません [未確認]。

## 7. 公開後の運用

### 7.1 最初のデプロイで確かめること

`<ホスト>` は公開ドメイン、`$TOKEN` は設定したトークンです。値そのものを記録やチャットに残さないでください。

```bash
# 1) トークンなしは 401（門番が働いている）
curl -s -o /dev/null -w '%{http_code}\n' -X POST "https://<ホスト>/api/mcp" \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 2) トークンありは 200 で、ツールが4つ返る
curl -s -X POST "https://<ホスト>/api/mcp" \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H "authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | grep -o '"name":"codelibrary_[a-z]*"'

# 3) 索引やソースが静的に配信されていない（すべて 404 であること）
for path in /dist/generated/corpus.json /src/corpus.ts /verified.json /package.json; do
  curl -s -o /dev/null -w "%{http_code} $path\n" "https://<ホスト>$path"
done

# 4) 別のホストへ転送されていない（3xx でないこと）
curl -sI "https://<ホスト>/api/mcp" | head -n 1
```

あわせて、ビルドログに「索引: N 件」の行が出ていること、Vercel の画面の Functions に `api/mcp` があることを見ます。

### 7.2 claude.ai と Claude Code への登録

claude.ai（Web で1回行えば、モバイルでも使えます）[複数]:

1. Customize > Connectors >「+ Add」>「Add custom connector」。
2. 名前と URL（`https://<ホスト>/api/mcp`）を入れて「Continue」。
3. Authentication は「No sign in」。
4. Request headers で名前に `authorization` を選び、値に `Bearer <トークン>` を入れる（`Bearer` と半角スペースを忘れない）。Required にする。
5. 「Add」。会話の「+」>「Connectors」でオンにする。

サーバーは未認証のリクエストに `WWW-Authenticate: Bearer` つきの 401 を返すので、追加画面の自動判定が「サインインが必要」と表示するかもしれません。その場合も「No sign in」に直して、ヘッダーを入れます。実際の表示は確かめていません [未確認]。

Claude Code は、次のどれか1つで足ります。

- 今のまま stdio で使う（通信なし。公開したサーバーは使わない）。
- claude.ai のアカウントでログインしていれば、上で追加したコネクタが自動で現れる（`/mcp` で確認）[1件]。
- 直接登録する: `claude mcp add --transport http codelibrary https://<ホスト>/api/mcp --header "Authorization: Bearer <トークン>"`。設定は `~/.claude.json` に保存されます [複数]。トークンが平文でファイルに残る点に注意します [未確認: 保存の形式は確かめていない]。

### 7.3 使用量の確認

- Vercel の画面の「Usage」で、関数の呼び出し回数、CPU の実働時間、転送量を見られます。上限に近づくと、メールと画面で通知されます [1件]。
- ランタイムのログは Hobby では1時間分だけです [複数]。あとから調べることはできないので、気になるときはその場で見ます。
- 未認証のリクエスト（401）も呼び出し回数に数えられます。月 100 万回の枠を他人に使い切られると、止まります（課金はされません）。備えとして、Hobby でも1個だけ使えるレート制限のルールを `/api/mcp` に付けられます。401 の応答だけを数える条件も作れます [1件]。設定の実際は試していません [未確認]。
- Vercel の防火壁で、接続元を Anthropic の公開 IP 範囲（外向き: `160.79.104.0/21` と `153.61.208.0/20`）[1件] に絞る手もあります。ただし、Claude Code から直接つなぐ使い方はできなくなります。Hobby のルールでこの条件が書けるかは確かめていません [未確認]。

### 7.4 止め方

軽い順に並べます。

1. 自分の利用を止める: claude.ai でコネクタをオフにする、または Remove する [複数]。
2. サーバーを止める: Vercel の Settings > General >「Pause Project」。本番は 503 を返すようになり、再開は「Resume Project」ですぐ戻ります [1件]。
3. 鍵を無効にする: 環境変数 `MCP_AUTH_TOKENS` を消して再デプロイ。門番が全員に 503 を返します [実行: 未設定なら 503]。
4. 片付ける: Vercel のプロジェクトを削除する。

### 7.5 トークンや URL を入れ替える方法

トークン（c の場合）。門番はカンマ区切りで複数のトークンを受け付けるので、止めずに入れ替えられます [実行: 2つのトークンの両方で 200]。

1. 新しいトークンを作る: `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`（43 文字）[実行]。
2. Vercel の環境変数 `MCP_AUTH_TOKENS` を `新,旧` にして再デプロイ（環境変数の変更は、新しいデプロイにだけ効きます）[1件]。
3. claude.ai でコネクタを Remove し、新しいトークンで追加し直す（認証の設定は後から変えられないため）[複数]。Claude Code に直接登録しているなら、`claude mcp remove` して登録し直す。
4. 動作を確かめたら、環境変数を `新` だけにして再デプロイ。

漏れた疑いがあるときは、手順2で最初から `新` だけにします（古いほうは即座に無効になります）。

URL: c では URL は秘密ではないので、入れ替える必要はありません。a を使う場合は、秘密の部分を環境変数に持ち、トークンと同じ手順（環境変数の変更、再デプロイ、コネクタの作り直し）で替えます。

### 7.6 Host と Origin の検査は公開環境で要るか

結論: 必須ではありません。入れるなら Host だけを、動作を確かめたあとに入れます。

- SDK の `hostHeaderValidationResponse` と `originValidationResponse` は、「DNS リバインディング」への備えです。これは、ブラウザーを踏み台にして、手元の PC で動くサーバー（localhost）を外から操る攻撃です。SDK の文書も、手元や開発用のサーバーを守るものと説明しています [複数]。
- 公開サーバーでは、守りの本体はトークンです。トークンはブラウザーが勝手に付けて送るもの（クッキーなど）ではないので、他のサイトからの横取りの対象になりません。
- Origin の検査は、厳しくすると Anthropic からのリクエストを落とすことがある、と Claude の文書が注意しています [1件]。入れないことを勧めます。
- Host の検査は、公開ドメイン以外の名前で届いたリクエストを 403 にできます [実行]。害は小さいのですが、Vercel が関数に渡す Host ヘッダーが公開ドメインと同じかは確かめていません [未確認]。違っていた場合、全部が 403 になります。そこで、実装例では環境変数 `MCP_ALLOWED_HOSTS` が空のときは検査しない形にしました。まず空のまま公開して 200 を確かめ、そのあとで値を入れて、もう一度 200 を確かめます。

## 8. 推奨案（c: Vercel + 固定トークン）の最小の実装例

リポジトリには何も書き込んでいません。下のコードは、作業ツリーの写し（scratchpad の中）に置いて確かめたものです。採用するときに足すファイルは4つ、変えるファイルは1つです。

| ファイル | 役割 |
|---|---|
| `connector/src/secure.ts`（新規） | 門番。固定トークンと Host を検査する |
| `connector/api/mcp.js`（新規） | Vercel Functions の入口 |
| `connector/vercel.json`（新規） | 出力ディレクトリと関数の設定 |
| `connector/public/health.txt`（新規） | 中身は `ok` だけ。静的配信の対象をここに限定するための置き石（5.3節） |
| `connector/package.json`（変更） | `"vercel-build": "npm run build"` を足す。`engines` を `"node": "22.x"` にする（Node.js 22 に固定する場合） |

```mermaid
flowchart LR
  A["claude.ai<br>Web とモバイル"] -->|"Anthropic のクラウドから HTTPS<br>Authorization ヘッダーにトークン"| B["Vercel<br>/api/mcp"]
  C["Claude Code<br>直接登録の場合"] -->|"手元の端末から HTTPS"| B
  B --> D{"門番 secure.ts<br>トークンは正しいか"}
  D -->|"いいえ"| E["401 を返す"]
  D -->|"はい"| F["MCP ハンドラー<br>ツール4つ"]
  F --> G["索引 corpus.json<br>ビルド時に同梱"]
```

### 8.1 connector/src/secure.ts

```ts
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
          token: "static", // 本物のトークンをツール側に渡さない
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
```

### 8.2 connector/api/mcp.js

```js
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
```

### 8.3 connector/vercel.json

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "outputDirectory": "public",
  "functions": {
    "api/mcp.js": { "maxDuration": 30, "includeFiles": "dist/**" }
  }
}
```

`/mcp` という短い URL にしたいときは、`"rewrites": [{ "source": "/mcp", "destination": "/api/mcp" }]` を足します（読み替えであって転送ではないので、2.1節の「転送しない」条件には触れません）[1件。動作は未確認]。

### 8.4 Vercel 側の設定（画面で行うもの）

1. プロジェクトを作り、Root Directory を `connector` にする。Framework Preset は「Other」。
2. 環境変数 `MCP_AUTH_TOKENS` を、種類「Secret」、対象「Production」だけで追加する。値は 32 文字以上（7.5節のコマンドで作る）。
3. Deployment Protection が「Standard Protection」であることを確かめる（本番ドメインを公開、プレビューは保護）。
4. デプロイして、7.1 節の確認をする。
5. 問題が無ければ、`MCP_ALLOWED_HOSTS` に公開ドメインを入れて再デプロイし、もう一度 200 を確かめる（任意）。

### 8.5 動かして確かめた結果

確かめた環境: Node.js v22.23.5、@modelcontextprotocol/server 2.4.0。ネットワークは使わず、`Request` を門番に直接渡しています。対象のハンドラーは、リポジトリでビルド済みの `connector/dist/http.js`（本物のツール4つ）です。スクリプトと出力は `scratchpad/deploy/poc/` にあります。

(1) 門番に Request を直接渡す（`node check.ts`）。長い行は途中で切っています。

```text
1) Authorization なし
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Missing Authorization header"
  body: {"error":"invalid_token","error_description":"Missing Authorization header"}
2) 違うトークン
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Invalid token"
  body: {"error":"invalid_token","error_description":"Invalid token"}
3) Bearer を付け忘れ
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Invalid Authorization header format, expected 'Bearer TOKEN'"
  body: {"error":"invalid_token","error_description":"Invalid Authorization header format, expected 'Bearer TOKEN'"}
4) x-api-key だけ（未対応の形）
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Missing Authorization header"
  body: {"error":"invalid_token","error_description":"Missing Authorization header"}
5) 正しいトークン A で initialize
  -> 200 text/event-stream
  body: event: message data: {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{"listChanged":true}},"serverInfo":{"name":"codelibrary-mcp-server","version":"0.1.0"},"instructions":"CodeLibrary は、主要なプログラミング言語の「早見表」 …（以下略）
6) 正しいトークン B で tools/list
  -> 200 text/event-stream
  body: event: message data: {"result":{"tools":[{"name":"codelibrary_search","title":"CodeLibrary を検索","description":"プログラミング言語の書き方・つまずきやすい点・実行して確かめたコードを、蔵書から探します。\n\n返すもの: 関連の高い順の文書。コードを持つ最初の1件には、コードの全文が付きま
7) tools/list のツール名: codelibrary_search, codelibrary_get, codelibrary_list, codelibrary_compare
8) 正しいトークンで tools/call（codelibrary_list）
  -> 200 text/event-stream
  body: event: message data: {"result":{"content":[{"type":"text","text":"# CodeLibrary の蔵書（253 件、11 言語）\n\n| 言語 | language | 対象 | 早見表 | つまずきやすい点 | メモ | 基本サンプル | スニペット | 基本サンプルの実行 |\n|---|---|---|---|---|---|---|---|---|\n| Pyth
9) 正しいトークンで GET（状態を持たないので 405 が正しい）
  -> 405 application/json
  body: {"jsonrpc":"2.0","error":{"code":-32000,"message":"Method not allowed."},"id":null}
10) トークンなしで GET
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Missing Authorization header"
  body: {"error":"invalid_token","error_description":"Missing Authorization header"}
11) 許可していない Host
  -> 403 application/json
  body: {"jsonrpc":"2.0","error":{"code":-32000,"message":"Invalid Host: evil.example.test"},"id":null}
12) トークン未設定のサーバーに、適当なトークンで
  -> 503 application/json
  body: {"error":"server_misconfigured"}
13) 短すぎるトークンを設定したサーバーに、そのトークンで
  -> 503 application/json
  body: {"error":"server_misconfigured"}
14) 空の Bearer
  -> 401 application/json
  WWW-Authenticate: Bearer error="invalid_token", error_description="Invalid Authorization header format, expected 'Bearer TOKEN'"
  body: {"error":"invalid_token","error_description":"Invalid Authorization header format, expected 'Bearer TOKEN'"}
OK
```

読み取れること: トークンなし、違うトークン、`Bearer` の付け忘れ、`x-api-key` だけ、空の Bearer は、どれも 401。正しいトークン（2つのどちらでも）は 200 で、本物のツール4つが返り、ツールも呼べます。許可していない Host は 403。トークンが未設定、または短すぎる設定のサーバーは、誰に対しても 503 で閉じます。

(2) 公式 SDK のクライアントを門番つきハンドラーに直結する（`node client-check.ts`）。クライアントの通信を横取りして、外に出さずに門番へ渡しています。

```text
A) 正しいトークン（従来の世代）: 接続できた / ツール 4 個 / 交渉した版 2025-11-25 / search の先頭: # 「Python リトライ」の検索結果（1 件中 1〜1 件目） ## 1. 指数バックオフ付きリトライデコレーター 
A2) 正しいトークン（新しい世代を交渉）: 接続できた / ツール 4 個 / 交渉した版 2026-07-28 / search の先頭: # 「Python リトライ」の検索結果（1 件中 1〜1 件目） ## 1. 指数バックオフ付きリトライデコレーター 
B2) トークンなし（新しい世代を交渉）: 接続できない -> SdkHttpError: Version negotiation failed: the server requires authorization (HTTP 401)
B) トークンなし: 接続できない -> SdkHttpError: Error POSTing to endpoint: {"error":"invalid_token","error_description":"Missing Authorization header"}
C) 違うトークン: 接続できない -> SdkHttpError: Error POSTing to endpoint: {"error":"invalid_token","error_description":"Invalid token"}
やり取りの記録:
  POST initialize proto=- -> 200
  POST notifications/initialized proto=2025-11-25 -> 202
  GET - proto=2025-11-25 -> 405
  POST tools/list proto=2025-11-25 -> 200
  POST tools/call proto=2025-11-25 -> 200
  POST server/discover proto=2026-07-28 -> 200
  POST tools/list proto=2026-07-28 -> 200
  POST tools/call proto=2026-07-28 -> 200
  POST server/discover proto=2026-07-28 -> 401
  POST initialize proto=- -> 401
  POST initialize proto=- -> 401
```

読み取れること: 従来の世代（2025-11-25）でも、新しい世代（2026-07-28）でも、正しいトークンならつながり、検索まで通ります。トークンが無い、または違う場合は、最初のやり取りで 401 になり、つながりません。

(3) SDK の検査部品の細かい挙動（`node sdk-notes.ts`）。

```text
期限（expiresAt）を返さない検査関数 -> 401 {"error":"invalid_token","error_description":"Token has no expiration time"}
期限が過去 -> 401 {"error":"invalid_token","error_description":"Token has expired"}
検査関数が想定外の例外を投げる -> 500 {"error":"server_error","error_description":"Internal Server Error"}
期限つきで返す検査関数 -> 通過（clientId=owner）
```

(4) 作業ツリーの写しで、門番を足した状態のビルドが通ること、関数に同梱されるファイルを追跡できること。`npm ci` と `npm run build`（索引の作成と `tsc` の型検査つきの変換）が通り、`dist/secure.js` ができました。そのうえで、Vercel が使う追跡ライブラリ（@vercel/nft 1.11.18）を単体で動かしました。

```text
追跡されたファイル: 241 個（自分のコード 20 個、依存パッケージ 3 個）
自分のコード:
  api/mcp.js
  dist/constants.js
  dist/corpus.js
  dist/generated/corpus.json
  dist/http.js
  dist/render/labels.js
  dist/render/markdown.js
  dist/search/engine.js
  dist/search/query.js
  dist/search/synonyms.js
  dist/search/tokenize.js
  dist/secure.js
  dist/server.js
  dist/tools/compare.js
  dist/tools/get.js
  dist/tools/list.js
  dist/tools/search.js
  dist/tools/shared.js
  dist/types.js
  package.json
依存パッケージ: @modelcontextprotocol/core, @modelcontextprotocol/server, zod
索引 dist/generated/corpus.json を含むか: true
警告: 0
```

読み取れること: 索引（`dist/generated/corpus.json`）は、入口から import をたどるだけで同梱の対象に入ります。依存は SDK の2パッケージと zod だけです。これは追跡ライブラリ単体での確認で、Vercel のビルド全体を動かしたものではありません。

(5) CPU 時間の目安（写しの `api/mcp.js` を読み込んで計測）。

```text
読み込み（冷えた起動に相当）: 経過 151 ms / CPU 198 ms
search 1回目: 200 / 返答 1512 文字
search 50 回の平均: 経過 2.5 ms / CPU 4.4 ms
tools/list 50 回の平均 CPU: 3.5 ms
メモリー (rss): 102 MB
```

(6) ツール定義の長さ（`node sizes.ts`）。

```text
サーバーの使い方の文（instructions）: 311 文字
codelibrary_search: 名前 18 文字 / 説明 533 文字 / title="CodeLibrary を検索" / readOnlyHint=true / 定義全体 1854 文字
codelibrary_get: 名前 15 文字 / 説明 252 文字 / title="CodeLibrary の文書を取得" / readOnlyHint=true / 定義全体 907 文字
codelibrary_list: 名前 16 文字 / 説明 186 文字 / title="CodeLibrary の一覧" / readOnlyHint=true / 定義全体 1170 文字
codelibrary_compare: 名前 19 文字 / 説明 285 文字 / title="CodeLibrary で言語を比較" / readOnlyHint=true / 定義全体 1092 文字
tools/list 全体: 5038 文字
```

### 8.6 採用するときに足すとよいもの

- 門番のテスト。`poc/check.ts` の内容を、`connector/test/` の `node --test` 形式に写せます（401、200、403、503 の各場合）。
- `connector/README.md` の「公開について」の節と、`docs/decisions.md` への決定の記録。

## 9. 確かめていないこと（まとめ）

公開の前後に、持ち主の環境で確かめる必要がある順に並べます。

1. 持ち主の claude.ai の追加画面に「Request headers」欄が出るか。出なければ c は使えません（2.3節）。
2. Vercel 上でのビルドが通るか。`vercel-build` スクリプトが関数の同梱より先に走るか、`public/` と `outputDirectory` の指定で静的配信が塞がるか（5.1節、5.3節）。手元での `vercel build` は、権限の判定で実行できませんでした。
3. 公開後に、索引やソースの URL が 404 になるか（7.1節の 3）。
4. Hobby で、Claude 名義のコミットを含む非公開リポジトリが自動でデプロイされるか。リポジトリが個人のものか、組織のものか（5.4節）。
5. claude.ai から実際につながるか。追加画面の自動判定の表示、接続に使われるプロトコルの世代、モバイルでの見え方（2章、7.2節）。
6. Vercel が関数に渡す Host ヘッダーの値（7.6節）。
7. 新しいプロジェクトの Deployment Protection の既定値（5.4節）。
8. `snippets/` だけを変えたコミットで再ビルドされるか（5.2節）。
9. Vercel 上での CPU 時間と、冷えた状態からの応答時間（5.5節は手元の計測）。
10. claude.ai 側の、ツールの個数と説明の長さの上限（文書に記載が見つかりませんでした）。
11. b（OAuth）を外部の認証サービスで組んだ場合に、claude.ai と実際につながるか。行数の見積もりも未検証です。
12. Cloudflare Workers の上で、このサーバーと門番が動くか。無料枠の商用利用の扱い（6章）。
13. レート制限と IP 制限のルールが、Hobby で意図どおりに書けるか（7.3節）。

調査の途中で気付いたこと（今回の範囲の外。指摘だけです）:

- 1回の返答の上限は 25,000 文字ですが、Claude Code の既定の上限は 25,000 トークンです。日本語は1文字が1トークンを超えることがあるので、上限いっぱいの返答は Claude Code ではファイルに保存される扱いになるかもしれません（エラーにはなりません）[未確認]。
- `connector/package.json` の `engines` は `>=22.18` です。Vercel では 26 系が選ばれます（5.1節）。手元と公開先で版をそろえるなら、どちらかに合わせる判断が要ります。

## 10. 出所（すべて 2026-12-01 JST に閲覧）

Claude（Anthropic）:

- カスタムコネクタの始め方（ヘルプセンター）: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- ディレクトリに無いコネクタを追加する: https://claude.com/docs/connectors/custom/add-unlisted
- Claude 向けの MCP サーバーを作る（通信方式、上限）: https://claude.com/docs/connectors/building
- コネクタの認証（認証の種類、OAuth の条件）: https://claude.com/docs/connectors/building/authentication
- コネクタをテストする: https://claude.com/docs/connectors/building/testing
- コネクタの不具合を調べる（URL の条件、転送、IPv4）: https://claude.com/docs/connectors/building/troubleshooting
- ディレクトリのコネクタとカスタムコネクタの違い: https://claude.com/docs/connectors/building/directory-vs-custom
- 掲載前の確認項目（ツール名の長さなど）: https://claude.com/docs/connectors/building/review-criteria
- コネクタを使い始める（アプリごとの対応）: https://claude.com/docs/connectors/getting-started
- Claude Code の MCP（ヘッダー、claude.ai のコネクタ、出力の上限）: https://code.claude.com/docs/en/mcp
- Anthropic の IP アドレス: https://platform.claude.com/docs/en/api/ip-addresses

MCP TypeScript SDK v2:

- 手元の型定義: `connector/node_modules/@modelcontextprotocol/server/dist/index.d.mts` と `createMcpHandler-*.d.mts`（2.4.0）
- 文書の索引: https://ts.sdk.modelcontextprotocol.io/v2/llms.txt
- 認可を必須にする: https://ts.sdk.modelcontextprotocol.io/v2/serving/authorization.md
- web 標準のランタイムで動かす: https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard.md

Vercel:

- Node.js ランタイム（`fetch` の export、TypeScript、ES モジュール）: https://vercel.com/docs/functions/runtimes/node-js
- Functions API（`fetch` Web Standard）: https://vercel.com/docs/functions/functions-api-reference
- Node.js の詳細設定（`vercel-build`）: https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration
- Node.js の版: https://vercel.com/docs/functions/runtimes/node-js/node-js-versions
- 関数の制限: https://vercel.com/docs/functions/limitations
- 関数の料金と Hobby の枠: https://vercel.com/docs/functions/usage-and-pricing
- Hobby プラン: https://vercel.com/docs/plans/hobby
- プランの概要（上限を超えたとき）: https://vercel.com/docs/plans
- 公正利用の指針（数値の表）: https://vercel.com/docs/limits/fair-use-guidelines
- 利用規約（Hobby は個人または非商用）: https://vercel.com/legal/terms
- ビルドの設定（Root Directory、出力ディレクトリ）: https://vercel.com/docs/builds/configure-a-build
- モノレポ: https://vercel.com/docs/monorepos
- vercel.json: https://vercel.com/docs/project-configuration/vercel-json
- Git 連携（非公開リポジトリ）: https://vercel.com/docs/git
- 共同作業の問題を調べる: https://vercel.com/docs/deployments/troubleshoot-project-collaboration
- Deployment Protection: https://vercel.com/docs/deployment-protection
- Vercel Authentication: https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication
- Protection Bypass for Automation: https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
- セキュリティの設定（ソースとログの保護）: https://vercel.com/docs/project-configuration/security-settings
- 環境変数: https://vercel.com/docs/environment-variables
- プロジェクトの管理（一時停止）: https://vercel.com/docs/projects/managing-projects
- 使用量の確認: https://vercel.com/docs/pricing/manage-and-optimize-usage
- ランタイムのログ: https://vercel.com/docs/logs/runtime
- レート制限: https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
- MCP サーバーを Vercel に載せる: https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel

Cloudflare:

- Workers の制限: https://developers.cloudflare.com/workers/platform/limits/
- Workers の料金: https://developers.cloudflare.com/workers/platform/pricing/
- Node.js 互換: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- リモート MCP サーバー: https://developers.cloudflare.com/agents/guides/remote-mcp-server/
- MCP の認可: https://developers.cloudflare.com/agents/model-context-protocol/authorization/

認証サービス（b の候補）:

- WorkOS AuthKit の MCP: https://workos.com/docs/authkit/mcp
- WorkOS の料金: https://workos.com/pricing
- Clerk の OAuth 実装: https://clerk.com/docs/guides/configure/auth-strategies/oauth/how-clerk-implements-oauth
- Stytch の MCP 認可: https://stytch.com/docs/connected-apps/guides/mcp-auth-overview

第三者の記事（Vercel の公正利用の指針の文言を引くもの。一次情報の本文を取得できなかったための補助）:

- https://justinmckelvey.com/blog/is-vercel-free
- https://zeroraised.com/blog/free-hosting-for-commercial-use
- https://devtoolpick.com/guides/vercel-hobby-plan-commercial-use/
- https://moststarred.com/learn/ship/vercel-hobby-plan-limits

手元で動かしたもの（scratchpad の中）:

- `deploy/poc/secure.ts`、`check.ts`、`client-check.ts`、`sdk-notes.ts`、`sizes.ts` と、それぞれの出力（`*.out.txt`）
- `deploy/vercel-try/repo/`（作業ツリーの写しに、門番と Vercel 用のファイルを足したもの）、`deploy/vercel-try/nft/trace.mjs`、`timing.mjs`
- `deploy/fetch/`（読んだ公式文書の写し）
