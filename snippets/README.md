# snippets

言語ごとの小さな実用コード置き場です。書式は CLAUDE.md の「構成ルール」に従います（先頭コメントに title / tags / version / added / 用途 / 使い方）。各ファイルは単体で実行でき、最後に `OK` を出力します。足したら `languages/<言語>/search-terms.json` に「探すときの言葉」も足します。

| ファイル | 内容 |
|---|---|
| [python/retry.py](python/retry.py) | 指数バックオフ付きリトライデコレーター |
| [go/safe-root-fs.go](go/safe-root-fs.go) | os.Root（Go 1.24）でパストラバーサルとシンボリックリンクによる脱出を防ぐファイル読み書き |
| [python/bounded-concurrency.py](python/bounded-concurrency.py) | asyncio の TaskGroup で、同時に動かす数と全体の時間に上限を付けて一括実行する |
| [rust/custom-error.rs](rust/custom-error.rs) | 外部クレート無しの独自エラー型。? 演算子で返し、原因をたどれる |
| [sql/running-total-per-group.sql](sql/running-total-per-group.sql) | SUM OVER と PARTITION BY でグループごとの累計を出す |
| [typescript/satisfies-exhaustive.ts](typescript/satisfies-exhaustive.ts) | satisfies と判別可能ユニオンで、書き忘れをコンパイルエラーにする |
| [javascript/sync-plan.mjs](javascript/sync-plan.mjs) | Set の集合演算（ES2025）で2つの一覧を比べ、追加・更新・削除の計画を作る（全件削除の事故を防ぐ上限つき） |
| [cpp/expected-pipeline.cpp](cpp/expected-pipeline.cpp) | std::expected（C++23）で、例外を使わずに失敗の理由つきで処理をつなぐ |
| [csharp/single-flight-cache.cs](csharp/single-flight-cache.cs) | 同じキーへの同時の読み込みを1回にまとめる、期限つきの非同期キャッシュ |
| [java/token-bucket.java](java/token-bucket.java) | トークンバケットで呼び出しの回数を抑える（ロックなし。断るときは、通るまでの待ち時間を返す） |
