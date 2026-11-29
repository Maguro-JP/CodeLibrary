# TypeScript

- 対象: TypeScript 6 / strict モード / 実行: `npx tsc --strict basics.ts && node basics.js`
- 用途: JavaScript に型を付けたもの。大きめの Web アプリ、Node.js

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| 型注釈 | `let x: string` | 推論が効くので、関数の引数と戻り値に書けば十分なことが多い |
| ユニオン型 | `string \| number` | 「どれか」を表す |
| 判別可能ユニオン | `{ kind: "a" } \| { kind: "b" }` | `switch` の漏れを `never` で検出できる |
| ジェネリクス | `function f<T>(x: T)` | 型を引数のように渡す |
| ユーティリティ型 | `Partial` `Pick` `Omit` `Record` | 既存の型から派生させる |
| satisfies | `obj satisfies T` | 型チェックしつつ具体的な型を残す |
| as const | `[...] as const` | 値をリテラル型として固定 |
| unknown | `catch (e: unknown)` | `any` より安全。使う前に絞り込みが必要 |

## つまずきやすい点
- `any` を使うと型チェックが止まる。迷ったら `unknown`。
- 型は実行時には消える。外部入力（API の応答など）は実行時に検証する（zod などを使う）。

## 最新の流れ
- `strict: true` が前提。Node.js 22.18+ は型注釈を取り除いて `.ts` を直接実行できる。
