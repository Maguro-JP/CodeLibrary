# CodeLibrary

プログラミング言語ごとの「使えるコード」を保管し、最新の書き方を学ぶためのリポジトリです。人が読んでも、AI が探しても目的のファイルにすぐ届く構造にしています。

![全言語の基本サンプルとスニペットを検証スクリプトで実行し、すべて PASS になって検証台帳に記録された画面](docs/images/verify-all-languages-pass.png)

## 主な機能
- AI から蔵書を引けるコネクタ（MCP サーバー）。実行して確かめたコードだけを、確かめた日と処理系の版つきで返す（[connector/](connector/README.md)）
- 主要11言語の早見表（各言語フォルダの README.md）
- そのまま実行できる基本サンプル（`basics.*`）。実行すると自己検証し、最後に `OK` を出力
- 全サンプルを一括で確かめる検証スクリプト（`scripts/verify.sh`）。通ったファイルは検証台帳に記録される
- 小さな実用コードの置き場（`snippets/`）

## 収録言語
| 言語 | 対象バージョン | 早見表 | サンプル |
|---|---|---|---|
| Python | 3.13 | [README](languages/python/README.md) | [basics.py](languages/python/basics.py) |
| JavaScript | ES2024 / Node 22 | [README](languages/javascript/README.md) | [basics.js](languages/javascript/basics.js) |
| TypeScript | 6 (strict) | [README](languages/typescript/README.md) | [basics.ts](languages/typescript/basics.ts) |
| Go | 1.24 | [README](languages/go/README.md) | [basics.go](languages/go/basics.go) |
| Rust | 1.97 / edition 2024 | [README](languages/rust/README.md) | [basics.rs](languages/rust/basics.rs) |
| Java | 21 LTS | [README](languages/java/README.md) | [Basics.java](languages/java/Basics.java) |
| SQL | 標準 SQL (SQLite) | [README](languages/sql/README.md) | [basics.sql](languages/sql/basics.sql) |
| Bash | 5.x | [README](languages/bash/README.md) | [basics.sh](languages/bash/basics.sh) |
| C++ | C++23 (GCC 13) | [README](languages/cpp/README.md) | [basics.cpp](languages/cpp/basics.cpp) |
| C# | C# 14 / .NET 10 LTS | [README](languages/csharp/README.md) | [basics.cs](languages/csharp/basics.cs) |
| Kotlin | 2.2 (JVM) | [README](languages/kotlin/README.md) | [basics.kt](languages/kotlin/basics.kt) |

各サンプルは同じ10項目前後（変数、制御構文、コレクション、関数、型・クラス、エラー処理、その言語らしい新機能）をそろえているので、言語間で見比べられます。

## 使い方の流れ
```mermaid
flowchart LR
  A[学びたい言語を選ぶ] --> B[languages/言語/README.md で要点を読む]
  B --> C[basics.* を実行・書き換えて試す]
  C --> D[使えるコードを snippets/ に保管]
  D --> E[scripts/verify.sh で壊れていないか確認]
  E --> F[コネクタが索引に載せ、AI から引ける]
```

## 動作環境
Python 3.13、Node.js 22（コネクタは 22.18 以上）、Go 1.24、Rust 1.97、Java 21、GCC 13、.NET 10、Kotlin 2.2 以上。TypeScript は `npx` で自動取得します（初回のみ通信が必要）。未導入の言語は検証時に SKIP と表示され、失敗扱いにはなりません。

## セットアップ
1. リポジトリを取得します。
   ```bash
   git clone <このリポジトリの URL>
   cd CodeLibrary
   ```
2. 全サンプルを検証します。
   ```bash
   bash scripts/verify.sh
   ```

## 使い方
```bash
python3 languages/python/basics.py   # 1言語だけ実行
bash scripts/verify.sh               # 全言語を検証
```

## 設定
環境変数はありません。

## ディレクトリ構成
```
languages/<言語>/   早見表 README.md、実行可能な basics.*、探すときの言葉 search-terms.json
snippets/<言語>/    小さな実用コード（用途・使い方を先頭コメントに記載）
frameworks/<名前>/  フレームワークの例（ファイル一式。ビルドして確かめる）
connector/          蔵書を AI から引くための MCP サーバー（検証台帳 verified.json を含む）
scripts/            検証スクリプト
docs/               決定記録（decisions.md）、コネクタの設計、比較の記録、画像
CLAUDE.md           AI 向けの構成ルール
```

## 開発者向け情報
- 言語を追加するときは `languages/<言語>/` に README.md と basics.* を置き、`scripts/verify.sh` とこの README の表に1行ずつ足します。
- 変更後は `bash scripts/verify.sh` が全て PASS になることを確認します。
- コネクタの検査は `cd connector && npm install && npm run check` です（詳しくは [connector/README.md](connector/README.md)）。

## ライセンス
未定です。
