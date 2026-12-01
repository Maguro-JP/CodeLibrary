# snippets

言語ごとの小さな実用コード置き場です。書式は CLAUDE.md の「構成ルール」に従います（先頭コメントに title / tags / version / added / 用途 / 使い方）。各ファイルは単体で実行でき、最後に `OK` を出力します。足したら `languages/<言語>/search-terms.json` に「探すときの言葉」も足します。

| ファイル | 内容 |
|---|---|
| [python/retry.py](python/retry.py) | 指数バックオフ付きリトライデコレーター |
| [go/safe-root-fs.go](go/safe-root-fs.go) | os.Root（Go 1.24）でパストラバーサルとシンボリックリンクによる脱出を防ぐファイル読み書き |
