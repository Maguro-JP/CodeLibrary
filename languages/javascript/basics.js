// JavaScript basics (ES2024, Node 22). Run: node basics.js
const assert = (c, m = "assert failed") => { if (!c) throw new Error(m); };

// 1. Variables: const を基本、再代入が必要なときだけ let。var は使わない
const name = "Ada";
let count = 0;

// 2. Template literals
assert(`${name}!` === "Ada!");

// 3. Equality: 型変換しない === を使う
assert(0 == "0" && 0 !== "0");

// 4. Arrays & higher-order functions
const nums = [3, 1, 2];
const doubled = nums.map((n) => n * 2);
const evens = nums.filter((n) => n % 2 === 0);
const sum = nums.reduce((a, b) => a + b, 0);
assert(doubled.join() === "6,2,4" && evens.length === 1 && sum === 6);
assert(nums.toSorted().join() === "1,2,3" && nums[0] === 3); // 非破壊ソート (ES2023)

// 5. Objects, destructuring, spread
const user = { name, age: 36 };
const { age, ...rest } = user;
const updated = { ...user, age: 37 };
assert(age === 36 && rest.name === "Ada" && updated.age === 37);

// 6. Optional chaining / nullish coalescing
const cfg = { db: null };
assert(cfg.db?.host === undefined && (cfg.port ?? 8080) === 8080);

// 7. Functions & default params
function greet(who, greeting = "Hello") { return `${greeting}, ${who}!`; }
assert(greet("Bob") === "Hello, Bob!");

// 8. Classes (# は private フィールド)
class Counter {
  #value = 0;
  inc() { this.#value++; return this; }
  get value() { return this.#value; }
}
assert(new Counter().inc().inc().value === 2);

// 9. Map / Set / groupBy (ES2024)
const grouped = Object.groupBy(nums, (n) => (n % 2 ? "odd" : "even"));
assert(grouped.odd.length === 2 && new Set([1, 1, 2]).size === 2);

// 10. Errors & async/await
try { JSON.parse("{bad"); } catch (e) { count = e instanceof SyntaxError ? 1 : 0; }
assert(count === 1);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const results = await Promise.all([wait(1).then(() => "a"), "b"]);
  assert(results.join() === "a,b");
  console.log("OK");
})();
