// title: Set の集合演算で作る、2つの一覧の同期計画（追加・更新・削除）
// tags: sync, diff, upsert, reconcile, Set.difference, Set.intersection, iterator-helpers
// version: ES2025 / Node.js 22+
// added: 2026-12-23
// 用途: 「今ある一覧」を「あるべき一覧」に合わせるとき（マスターの取り込み、DB と外部サービスの同期、設定の反映など）に、追加・更新・削除だけを洗い出す。取得の失敗で空の一覧が来て全件を消す事故も、削除の上限で止める。
// 使い方: const plan = planSync(current, desired, { key: (x) => x.id, maxDeleteRatio: 0.3 }); plan.create / plan.update / plan.remove を順に適用する。単体実行（node sync-plan.mjs）で動作確認できる。
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

/** 一覧をキー引きの Map にする。キーの欠落と重複は、黙って上書きせずエラーにする。 */
function indexBy(items, key, label) {
  const map = new Map();
  for (const item of items) {
    const k = key(item);
    if (k === undefined || k === null) throw new TypeError(`${label}: キーの無い要素があります`);
    if (map.has(k)) throw new Error(`${label}: キー ${String(k)} が重複しています`);
    map.set(k, item);
  }
  return map;
}

/**
 * current を desired に合わせるための計画を返す（入力は書き換えない）。
 * - key: 要素を見分ける値を返す関数。DB は数値、CSV は文字列のように型が違うと別物になるので、ここでそろえる
 * - equal: 変更の有無の判定。更新日時などを無視したいときに差し替える
 * - maxDeleteRatio: 削除してよい割合（0〜1）。超えたら例外にする。既定の 1 は無制限
 */
export function planSync(current, desired, { key, equal = isDeepStrictEqual, maxDeleteRatio = 1 }) {
  if (!(maxDeleteRatio >= 0 && maxDeleteRatio <= 1)) {
    throw new RangeError("maxDeleteRatio は 0〜1 で指定してください");
  }
  const before = indexBy(current, key, "current");
  const after = indexBy(desired, key, "desired");
  const beforeKeys = new Set(before.keys());
  const afterKeys = new Set(after.keys());

  // ES2025: 差集合と積集合がメソッド1つで書ける。配列の filter + includes と違い、件数が増えても遅くなりにくい
  const removed = beforeKeys.difference(afterKeys);
  if (removed.size > before.size * maxDeleteRatio) {
    throw new Error(`削除が多すぎます: ${before.size} 件中 ${removed.size} 件（上限 ${maxDeleteRatio * 100}%）`);
  }

  // ES2025: イテレーターのまま map / filter をつなぐと、途中の配列を作らずに済む
  const update = beforeKeys
    .intersection(afterKeys)
    .values()
    .map((k) => ({ before: before.get(k), after: after.get(k) }))
    .filter((pair) => !equal(pair.before, pair.after))
    .toArray();

  return {
    create: afterKeys.difference(beforeKeys).values().map((k) => after.get(k)).toArray(),
    update,
    remove: removed.values().map((k) => before.get(k)).toArray(),
    unchanged: before.size - removed.size - update.length,
  };
}

// --- 自己検証 ---
const key = (x) => x.id;
const current = [
  { id: 1, name: "りんご", price: 100 },
  { id: 2, name: "みかん", price: 80 },
  { id: 3, name: "ぶどう", price: 300 },
];
const desired = [
  { id: 4, name: "もも", price: 250 },
  { id: 2, price: 90, name: "みかん" }, // 値段だけ変更
  { id: 1, price: 100, name: "りんご" }, // プロパティの順番だけが違う（変更なし）
];
const snapshot = structuredClone({ current, desired });

// 1. 追加・更新・削除に分かれ、入力は変わらない
const plan = planSync(current, desired, { key });
assert.deepEqual(plan, {
  create: [desired[0]],
  update: [{ before: current[1], after: desired[1] }],
  remove: [current[2]],
  unchanged: 1,
});
assert.deepEqual({ current, desired }, snapshot);

// 2. 計画を適用すると desired と一致し、もう一度計画を作ると空になる
const db = new Map(current.map((x) => [x.id, x]));
for (const x of plan.remove) db.delete(x.id);
for (const x of plan.create) db.set(x.id, x);
for (const { after } of plan.update) db.set(after.id, after);
const again = planSync([...db.values()], desired, { key });
assert.deepEqual(again, { create: [], update: [], remove: [], unchanged: 3 });

// 3. 空の一覧が来ても全件削除しない。上限ちょうどは通る
assert.throws(() => planSync(current, [], { key, maxDeleteRatio: 0.5 }), /3 件中 3 件/);
assert.equal(planSync(current, current.slice(0, 2), { key, maxDeleteRatio: 1 / 3 }).remove.length, 1);
assert.equal(planSync([], desired, { key, maxDeleteRatio: 0 }).create.length, 3); // 初回の取り込み

// 4. 比較の差し替え、キーの重複と欠落
const sameName = (a, b) => a.name === b.name;
assert.equal(planSync(current, desired, { key, equal: sameName }).update.length, 0);
assert.throws(() => planSync(current, [desired[0], desired[0]], { key }), /キー 4 が重複/);
assert.throws(() => planSync([{ name: "id なし" }], desired, { key }), /キーの無い要素/);

console.log(`追加 ${plan.create.length} / 更新 ${plan.update.length} / 削除 ${plan.remove.length} / 変更なし ${plan.unchanged}`);
console.log("OK");
