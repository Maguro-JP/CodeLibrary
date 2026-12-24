# CLAUDE.md

## 必ず最初に読むもの
- .claude/skills/work-style/SKILL.md（作業を引き受けたら、最初に読む）
- docs/decisions.md（決定と理由）
- .worklog/ の最新ファイル（git 管理外。あれば）

## 文体
- 日本語、です・ます調。太字（アスタリスク）は使わない。長音は付ける側にそろえる。

## このリポジトリの目的
プログラミング言語ごとの「使えるコード」を保管し、最新の書き方を学ぶ場所。人と AI の両方が探しやすい構造を保つ。

## 構成ルール（判定できる形）
- 言語は `languages/<言語名小文字>/` に置く。
- 各言語フォルダには必ず `README.md`（要点の早見表）と `basics.<拡張子>`（実行できる基本サンプル）を置く。
- `basics.*` は実行すると全行が正常終了し、最後に `OK` を出力する。
- `basics.*` の節は「コメント記号 + 番号 + 見出し」の行で始める（例: `// 3. Errors are values`）。番号は 1 から順に付ける。コネクタが節ごとに引くため。
- 言語をまたがない小さな実用コードは `snippets/<言語名>/<用途を表す英小文字とハイフン>.<拡張子>` に置く。
- スニペットの先頭コメントには次の行を必ず書く（索引と将来のコネクタが読むため）。
  - `title:` 一行の名前 / `tags:` カンマ区切り / `version:` 対象バージョン / `added:` 追加日 (JST, YYYY-MM-DD)
  - `用途:` 何に使うか / `使い方:` 呼び出し方
- スニペットは単体実行で自己検証し、最後に `OK` を出力する。`scripts/verify.sh` が自動で実行する。
- 新しいスニペットは既存（`snippets/` 配下）と用途が重複しないこと。
- フレームワークの例は `frameworks/<名前>/<題材>/` にファイル一式で置く（`package.json` は版を固定し、`verify.mjs` の先頭コメントにスニペットと同じ項目を書く）。探すときの言葉は `frameworks/<名前>/search-terms.json`。変えたら `bash scripts/verify.sh --frameworks` を通す。
- 新しい言語を足したら `scripts/verify.sh` の一覧と、ルート README の表を更新する。

## 検証
- `bash scripts/verify.sh` で全言語の basics とスニペットを実行する。変更後は必ず通すこと。
- 通ったファイルは検証台帳 `connector/verified.json` に記録される。台帳は手で書き換えない（コネクタは、台帳と内容が一致するコードだけを載せる）。

## コネクタ（connector/）
- 蔵書を AI から引くための MCP サーバー。設計と目標は `docs/connector/design.md`、今の成果物は `docs/reports/deliverables.md`。
- 変更後は `cd connector && npm run check` を通す（索引、型検査、テスト、検索精度の評価、ビルド、自己検査を順に実行する）。
- 文書（早見表の行、節、スニペット）を足したら、`languages/<言語>/search-terms.json` に、その文書の ID をキーにして「探すときの言葉」を5〜8個足す。本文に無い言い回し（自然な質問、英語、別名、症状）を書く。
- 検索の仕組み（`connector/src/search/`）を変えるときは、`npm run eval` の値を変更の前後で比べて報告する。
- `connector/eval/holdout2.json` は実力の確認用。この結果を見て検索の仕組みや「探すときの言葉」を調整しない（調整に使うのは queries.json と holdout.json）。
- コネクタの公開（デプロイ）と認証の方式は、人が決める。決まるまで外に公開しない。

## 用語
- サンプル: 実行できるコード。早見表: README 内の要点まとめ。
- 蔵書: languages/ と snippets/ の内容全体。文書: 蔵書を検索の単位に分けた1件。
- 検証台帳: 実行して確かめたファイルの記録（connector/verified.json）。索引: 蔵書から作る検索用のデータ。
- コネクタ: connector/ の MCP サーバー。探すときの言葉: search-terms.json に書く、検索用の言い換え。
