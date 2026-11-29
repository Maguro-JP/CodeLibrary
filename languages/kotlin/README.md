# Kotlin

- 対象: Kotlin 2.2（JVM） / 実行: `kotlinc basics.kt -include-runtime -d basics.jar && java -jar basics.jar`
- 用途: Android アプリ（公式推奨言語）、サーバーサイド（Spring Boot、Ktor）

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| 変数 | `val`（再代入不可）/ `var` | 基本は `val` |
| null 安全 | `String?` / `?.` / `?:` | null を持てる型を区別する。`?:` はエルビス演算子（null のときの既定値） |
| data class | `data class Item(val t: String)` | `copy` などを自動生成 |
| when | `when (x) { in 1..3 -> ... }` | 値を返す強力な分岐 |
| スマートキャスト | `if (s is Circle) s.r` | 判定後は自動でその型として扱える |
| ラムダ | `xs.map { it * 2 }` | 引数1つなら `it` で参照できる |
| 拡張関数 | `fun String.shout()` | 既存の型にメソッドを足す |
| sealed | `sealed interface Shape` | `when` の分岐漏れをコンパイラが検出 |

## つまずきやすい点
- `!!` は null なら例外で落ちる。`?.` や `?:` で書けないか先に考える。
- `listOf` は読み取り専用。変更するなら `mutableListOf`。

## 最新の流れ
- Kotlin 2 系で新コンパイラー（K2）が標準になり、ビルドが高速化した。
- 実際の開発は Gradle（ビルドツール）でプロジェクトを作る。非同期処理はコルーチン（kotlinx.coroutines）を使う。
