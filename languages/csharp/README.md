# C#

- 対象: C# 14 / .NET 10 LTS / 実行: `dotnet run basics.cs`（.NET 10 からプロジェクトファイル無しで1ファイルを実行できる）
- 用途: 業務システム、Windows アプリ、Unity でのゲーム開発、Web API（ASP.NET Core）

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| 型推論 | `var x = ...` | ローカル変数で使う |
| null 許容 | `string?` / `??` / `?.` | null になりうる型を明示し、コンパイラが警告する |
| コレクション式 | `List<int> xs = [1, 2];` | C# 12+ |
| LINQ | `xs.Where(...).Select(...)` | コレクションへの問い合わせを宣言的に書く |
| record | `record Item(string T, int P)` | 不変データ。`with` で一部だけ変えたコピーを作る |
| switch 式 | `s switch { Circle c => ..., _ => ... }` | パターンマッチ |
| プライマリコンストラクター | `class A(string owner)` | C# 12+。コンストラクターを短く書ける |
| 非同期 | `async` / `await` / `Task.WhenAll` | 待ち時間のある処理を止めずに書く |

## つまずきやすい点
- `async void` は例外を拾えない。イベントハンドラー以外では `async Task` を返す。
- LINQ は「遅延評価」（結果を使うまで実行されない）。何度も使うなら `.ToList()` で確定させる。

## 最新の流れ
- .NET は11月に年1回リリース。偶数版（8, 10）が LTS（長期サポート版）。新規は .NET 10。
