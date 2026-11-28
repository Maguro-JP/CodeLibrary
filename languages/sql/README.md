# SQL

- 対象: 標準 SQL（SQLite で検証） / 実行: `python3 run.py basics.sql`
- 用途: データベースの検索・集計・更新

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| 検索 | `SELECT ... FROM ... WHERE ... ORDER BY ... LIMIT` | 書く順と実行順は異なる（FROM → WHERE → GROUP BY → SELECT → ORDER BY） |
| NULL 判定 | `IS NULL` | `= NULL` は常に不成立 |
| 集計 | `GROUP BY` + `HAVING` | `WHERE` は集計前、`HAVING` は集計後の絞り込み |
| 結合 | `JOIN` / `LEFT JOIN` | LEFT は相手が無い行も残す |
| CTE | `WITH t AS (...) SELECT ...` | サブクエリに名前を付けて読みやすく |
| ウィンドウ関数 | `RANK() OVER (PARTITION BY ...)` | 行をまとめずに順位・累計を出す |
| 条件 | `CASE WHEN ... THEN ... END` | SQL 内の if |

## つまずきやすい点
- `UPDATE` / `DELETE` に `WHERE` を付け忘れると全行が対象になる。先に同じ条件で `SELECT` して件数を確かめる。
- 値を文字列連結でクエリに埋め込まない（SQL インジェクション）。必ずプレースホルダー（`?`）を使う。

## 方言の違い
- 自動採番: SQLite `INTEGER PRIMARY KEY` / PostgreSQL `GENERATED ALWAYS AS IDENTITY` / MySQL `AUTO_INCREMENT`。
- `run.py` の `-- expect:` は、このリポジトリ独自の検証用コメント。
