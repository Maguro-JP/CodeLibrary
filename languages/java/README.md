# Java

- 対象: Java 21 LTS / 実行: `java Basics.java`（単一ファイルはコンパイル不要）
- 用途: 業務システム、Android、大規模バックエンド

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| 型推論 | `var x = ...` | ローカル変数のみ |
| record | `record Item(String t, int p)` | 不変データクラス。getter 等を自動生成 |
| sealed | `sealed interface S permits A, B` | 継承できる型を限定 |
| switch 式 | `switch (s) { case A a -> ... }` | パターンマッチ。record の分解もできる |
| コレクション | `List.of(...)` / `HashMap` | `List.of` は変更不可 |
| Stream | `list.stream().map().toList()` | 宣言的な集計 |
| ラムダ | `x -> x * 2` | 関数型インターフェースに渡す |
| テキストブロック | `"""..."""` | 複数行文字列 |

## つまずきやすい点
- 文字列の比較は `==` ではなく `equals`。
- `Optional` は戻り値に使う。フィールドや引数には使わない。

## 最新の流れ
- LTS（長期サポート版）は 21 と 25。新規は 25 も選択肢。仮想スレッドで大量の並行処理が簡単になった。
