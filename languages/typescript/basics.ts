// TypeScript basics (TS 6, strict). Run: npx tsc --strict basics.ts && node basics.js
const assert = (c: boolean, m = "assert failed"): void => { if (!c) throw new Error(m); };

// 1. Type annotations (多くは推論されるので、境界=引数と戻り値に書く)
let title: string = "TS";
const ids: number[] = [1, 2, 3];

// 2. type と interface
type Id = string | number;               // union (どちらか)
interface User { id: Id; name: string; email?: string } // ? は省略可

const u: User = { id: 1, name: "Ada" };
assert(u.email === undefined);

// 3. Literal types & discriminated union (タグで分岐 → 漏れをコンパイラが検出)
type Shape =
  | { kind: "circle"; r: number }
  | { kind: "rect"; w: number; h: number };
function area(s: Shape): number {
  switch (s.kind) {
    case "circle": return Math.PI * s.r ** 2;
    case "rect": return s.w * s.h;
    default: { const never: never = s; return never; }
  }
}
assert(area({ kind: "rect", w: 2, h: 3 }) === 6);

// 4. Generics
function first<T>(xs: readonly T[]): T | undefined { return xs[0]; }
assert(first(ids) === 1);

// 5. Utility types
type UserPreview = Pick<User, "id" | "name">;
type PartialUser = Partial<User>;
const p: UserPreview = { id: "x", name: "B" };
const patch: PartialUser = { name: "C" };
assert(p.name === "B" && patch.id === undefined);

// 6. satisfies: 型チェックしつつ推論された具体的な型を保つ
const routes = { home: "/", about: "/about" } satisfies Record<string, string>;
assert(routes.about === "/about");

// 7. as const
const roles = ["admin", "user"] as const;
type Role = (typeof roles)[number]; // "admin" | "user"
const r: Role = "admin";
assert(roles.includes(r));

// 8. Narrowing (型の絞り込み)
function len(x: string | string[] | null): number {
  if (x === null) return 0;
  return typeof x === "string" ? x.length : x.length;
}
assert(len("abc") === 3 && len(null) === 0);

// 9. Classes
class Account {
  constructor(private readonly owner: string, public balance = 0) {}
  deposit(n: number): this { this.balance += n; return this; }
  get label(): string { return `${this.owner}:${this.balance}`; }
}
assert(new Account("Ada").deposit(5).label === "Ada:5");

// 10. unknown とエラー処理 (catch の e は unknown)
try { throw new Error("boom"); }
catch (e: unknown) { title = e instanceof Error ? e.message : "?"; }
assert(title === "boom");

console.log("OK");
