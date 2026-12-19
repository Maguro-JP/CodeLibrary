// 用途: ビルドで生成された CSS に、@theme で定義した変数と、それに対応するクラスが入っていることを確かめる。
// 使い方: npm ci && npm run verify（最後に OK を出す）
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./dist/output.css", import.meta.url), "utf8");

function check(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
}

// 1. テーマ変数が、普通の CSS 変数としても出力される
check(/--color-brand-500:\s*oklch\(0\.63 0\.24 29\)/.test(css), "--color-brand-500 が CSS 変数として出ていません");
check(/--font-display:\s*"Inter"/.test(css), "--font-display が CSS 変数として出ていません");

// 2. index.html で使ったクラスが生成され、変数を参照している
check(/\.bg-brand-500\s*\{[^}]*var\(--color-brand-500\)/.test(css), ".bg-brand-500 が生成されていません");
check(/\.text-brand-700\s*\{[^}]*var\(--color-brand-700\)/.test(css), ".text-brand-700 が生成されていません");
check(/\.font-display\s*\{[^}]*var\(--font-display\)/.test(css), ".font-display が生成されていません");
check(/hover\\:bg-brand-700/.test(css), "hover:bg-brand-700 が生成されていません");

// 3. 使っていないクラスは生成されない（必要な分だけ出力される）
check(!/(^|[^:])\.bg-brand-700\s*\{/m.test(css.replace(/hover\\:bg-brand-700/g, "")), "使っていない .bg-brand-700 が生成されています");

console.log("OK");
