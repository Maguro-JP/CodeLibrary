// title: satisfies と判別可能ユニオンで、書き忘れをコンパイルエラーにする
// tags: satisfies, discriminated-union, exhaustiveness, never, Record, as-const, ts-expect-error
// version: TypeScript 5.0+（strict。検証は TypeScript 6）
// added: 2026-12-13
// 用途: 状態や種類ごとの処理・設定表を書くとき、種類を1つ足したら、直すべき所がすべてコンパイルエラーで分かるようにする。switch の case の書き忘れ、設定表のキーの書き忘れ、値の型違いを、実行前に見つける。
// 使い方: Shape を自分の種類（注文の状態、イベントなど）に置き換え、switch の最後に assertNever を、設定表に satisfies Record<種類, 値の型> を付ける。単体実行（tsc --strict でコンパイルして node で実行）で動作確認できる。

// 1. 判別可能ユニオン: 共通の「タグ」（ここでは kind）の値で、どの形かを見分けられるユニオン型
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number }
  | { kind: "rect"; width: number; height: number };

type ShapeKind = Shape["kind"]; // "circle" | "square" | "rect"

// 2. 網羅性チェック: すべての case を書くと、default に来る値の型は never（ありえない値）になる。
//    種類を足して case を書き忘れると、never ではない値を渡すことになり、コンパイルエラーになる。
function assertNever(value: never): never {
  throw new Error(`想定していない値です: ${JSON.stringify(value)}`);
}

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2; // この中では shape は circle の形に絞り込まれている
    case "square":
      return shape.side ** 2;
    case "rect":
      return shape.width * shape.height;
    default:
      return assertNever(shape);
  }
}

// 書き忘れたときの例。@ts-expect-error は「次の行はエラーになるはず」という印で、
// エラーにならなければ逆にコンパイルが失敗する。だから、この行は「本当に検出される」ことの確認になる。
function areaMissingRect(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "square":
      return shape.side ** 2;
    default:
      // @ts-expect-error rect の case が無いので、shape は never ではない
      return assertNever(shape);
  }
}

// 3. satisfies: 「この型に合っているか」を検査しつつ、変数の型は書いた値そのもの（より具体的な型）のまま残す。
//    Record<ShapeKind, ...> に合わせるので、キーを1つ書き忘れても、余計なキーを書いてもエラーになる。
const labels = {
  circle: { name: "円", corners: 0 },
  square: { name: "正方形", corners: 4 },
  rect: { name: "長方形", corners: 4 },
} as const satisfies Record<ShapeKind, { name: string; corners: number }>;

// as const と組み合わせると、値の型が文字列ではなく "円" のようなリテラル型のまま残る
const circleName: "円" = labels.circle.name;

// 型注釈（: Record<...>）で書くと、検査は同じだが、値の型が string に広がってしまう
const labelsAnnotated: Record<ShapeKind, { name: string; corners: number }> = labels;
// @ts-expect-error 型注釈を付けた変数からは、"円" というリテラル型が失われている
const circleNameLost: "円" = labelsAnnotated.circle.name;

// キーの書き忘れは satisfies が検出する
const labelsMissing = {
  circle: { name: "円", corners: 0 },
  square: { name: "正方形", corners: 4 },
// @ts-expect-error rect のキーが無い
} satisfies Record<ShapeKind, { name: string; corners: number }>;

// 4. 種類ごとの処理を表で持つ形。関数の引数は、キーに合った形に自動で絞り込まれる。
const perimeterOf = {
  circle: (shape) => 2 * Math.PI * shape.radius,
  square: (shape) => 4 * shape.side,
  rect: (shape) => 2 * (shape.width + shape.height),
} satisfies { [K in ShapeKind]: (shape: Extract<Shape, { kind: K }>) => number };

function perimeter<K extends ShapeKind>(shape: Extract<Shape, { kind: K }>): number {
  // 表から関数を取り出す。K ごとの対応はコンパイラが追い切れないので、ここだけ型を広げて呼ぶ
  const handler = perimeterOf[shape.kind] as (shape: Shape) => number;
  return handler(shape);
}

// 動作確認
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

const shapes: Shape[] = [
  { kind: "circle", radius: 1 },
  { kind: "square", side: 2 },
  { kind: "rect", width: 2, height: 3 },
];

check(Math.abs(area(shapes[0]!) - Math.PI) < 1e-9, "円の面積");
check(area(shapes[1]!) === 4, "正方形の面積");
check(area(shapes[2]!) === 6, "長方形の面積");
check(perimeter({ kind: "rect", width: 2, height: 3 }) === 10, "長方形の周の長さ");
check(shapes.map((shape) => labels[shape.kind].name).join(",") === "円,正方形,長方形", "表示名");
check(circleName === "円" && circleNameLost === "円", "satisfies と型注釈で、値そのものは同じ");
check(Object.keys(labelsMissing).length === 2, "書き忘れた表は2件しかない");

// 型を無視して想定外の値が来たときは、assertNever が実行時にも止める
let caught = "";
try {
  areaMissingRect({ kind: "rect", width: 1, height: 1 });
} catch (error) {
  caught = error instanceof Error ? error.message : String(error);
}
check(caught.startsWith("想定していない値です"), "書き忘れた case は実行時に例外になる");

console.log("OK");
