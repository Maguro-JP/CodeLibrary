# CodeLibrary コネクタ（codelibrary-mcp-server）

CodeLibrary の「実行して確かめたコード」と早見表を、AI（Claude など）から引けるようにする MCP サーバーです。MCP は、AI に外部の道具を渡すための共通規格です。

![検索ツールの返答の例。最上位の1件に、検証した日と処理系の版、コードの全文が付いている](../docs/images/connector-search-result.png)

## 主な機能
- 検索（`codelibrary_search`）: 日本語、英語、API 名、演算子（`===`、`?.` など）で探せます。コードを持つ最初の1件は、コードの全文つきで返ります。
- 取得（`codelibrary_get`）、一覧（`codelibrary_list`）、言語どうしの比較（`codelibrary_compare`）。
- 返すコードは、実行して確かめたファイルのものだけです。返答に、確かめた日と処理系の版が付きます。基本サンプルの節は、確かめたファイルからの抜粋なので、単体では動かないことがあります（全体は ID から取れます）。
- はっきり当たる内容が無いときは、そう伝えたうえで、近い候補の要約だけを返します。作り話はしません。
- 外部のサービスを使いません。同じ問いには、いつも同じ結果を返します。

## 動作環境
- Node.js 22.18 以上（TypeScript のファイルをそのまま実行する機能を使うため）
- 依存するライブラリ: `@modelcontextprotocol/server`（MCP の公式 SDK、Apache-2.0）、`zod`（入力の検査、MIT）

## セットアップ
1. 依存を入れます。
   ```bash
   cd connector
   npm install
   ```
2. コードを変えたあとは、リポジトリのルートで検証を通します（検証台帳が更新されます）。
   ```bash
   bash scripts/verify.sh
   ```
3. 全部の検査をまとめて実行します。
   ```bash
   cd connector
   npm run check
   ```

## 使い方

### 手元の Claude Code から使う
`npm run build` のあと、MCP の設定（`.mcp.json` など）にこのサーバーを足します。パスは自分の環境に合わせてください。

```json
{
  "mcpServers": {
    "codelibrary": { "command": "node", "args": ["/path/to/CodeLibrary/connector/dist/stdio.js"] }
  }
}
```

### ツール
| ツール | 使う場面 | 主な引数 |
|---|---|---|
| `codelibrary_search` | 書き方やコードを探す | `query`（必須）、`language`、`kinds`、`limit`、`offset`、`include_code` |
| `codelibrary_get` | id を指定して全文を取る | `ids`（1〜5件） |
| `codelibrary_list` | 何があるかを眺める | `language`、`kind`、`limit`、`offset` |
| `codelibrary_compare` | 同じ題材を言語ごとに並べる | `query`（必須）、`languages` |

どのツールも `response_format` に `markdown`（既定）か `json` を指定できます。読むだけのツールで、何も書き換えません。

問いは、短いキーワード（言語名、API 名、題材の語を3〜5個）がいちばん確実です。言語名を入れると、その言語に絞られます。

## 設定
環境変数はありません。

## 仕組み
```mermaid
flowchart LR
  A[languages/ と snippets/] -->|bash scripts/verify.sh| B[検証台帳<br>verified.json]
  A --> C[索引の作成<br>npm run index]
  B --> C
  S[探すときの言葉<br>search-terms.json] --> C
  C --> D[索引<br>corpus.json]
  D --> E[検索エンジン]
  E --> F[4つのツール]
  F --> G[標準入出力<br>手元の AI]
  F --> H[HTTP<br>公開は未実施]
```

- 検証台帳には、実行して通ったファイルの内容のハッシュ（内容から計算する指紋）が入ります。索引を作るとき、今の内容のハッシュが台帳と違うコードが1つでもあれば、索引は作れません。これで「確かめていないコードを返す」ことを防ぎます。
- 検索は BM25F（語の珍しさと出現回数で順位を付ける、定番の方式）です。日本語は文字2つ組に、英語は単語に分け、同義語の辞書と「探すときの言葉」で言い換えを補います。

## ディレクトリ構成
```
connector/
  verified.json        検証台帳（verify.sh が更新する。手で書き換えない）
  src/extract/         早見表・基本サンプル・スニペットから文書を取り出す
  src/search/          トークン化、同義語、問いの解釈、検索エンジン
  src/tools/           4つのツール
  src/render/          返答の文面
  src/eval/            検索精度の測り方と合格ライン
  src/server.ts        サーバーの組み立て
  src/stdio.ts         標準入出力の入口
  src/http.ts          HTTP の入口（認証なし。公開するときは手前で認証する）
  eval/                評価セット（問いと正解）
  scripts/             台帳の更新、自己検査、比較用の計測
  test/                テスト
```

## 開発者向け情報
| コマンド | すること |
|---|---|
| `npm run index` | 索引を作る。書式の崩れや未検証のコードがあれば止まる |
| `npm run typecheck` | 型検査 |
| `npm test` | テスト |
| `npm run eval` | 評価セットで検索精度を測る。合格ラインを下回ると止まる（`-- --failures` で外れた問いを表示） |
| `npm run build` | 索引を作り、`dist/` に出力する |
| `npm run smoke` | ビルドしたサーバーを起動し、クライアントとしてつないで確かめる |
| `npm run bench` | Context7 との比較に使う10問を投げ、実測値を表にする |
| `npm run check` | 上の検査をまとめて実行する |

- 評価セットは3つあります。`queries.json` は検索を作った本人が書いた問い、`holdout.json` は別の作者が書いた問い、`holdout2.json` はさらに別の作者が書いた、実力の確認だけに使う問いです。
- 設計と目標は [docs/connector/design.md](../docs/connector/design.md)、Context7 との比較は [docs/benchmarks/](../docs/benchmarks/) にあります。

## 公開について
まだ外には公開していません。公開先と認証の方式は、これから決めます（選択肢は設計書にあります）。

## ライセンス
リポジトリ全体と同じです（未定）。
