// title: Tailwind CSS v4 の @theme で、色とフォントのテーマ変数を定義する
// tags: tailwindcss, @theme, theme variables, @source, css-first, design tokens
// version: Tailwind CSS 4.3.5
// added: 2026-12-19
// 用途: tailwind.config.js を使わず、CSS の @theme に --color-brand-500 や --font-display を書いて、bg-brand-500 や font-display のクラスを増やす。同じ値を var(--color-brand-500) でも使える。@source で走査するファイルを絞り、使ったクラスだけを出力する。
// 使い方: src/input.css の @theme に変数を足し、HTML でクラスを使う。npm ci && npm run verify で、生成された CSS に変数とクラスが入っていることを確かめる（最後に OK を出す）。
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
