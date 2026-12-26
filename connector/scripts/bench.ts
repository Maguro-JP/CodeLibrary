/**
 * 用途: Context7 との比較に使う10問を、このコネクタに投げて実測値を表にする。
 * 使い方: npm run bench                      表を表示する
 *         npm run bench -- --save <フォルダー>   返答の全文も、問いごとのファイルに保存する（別の役割に判定してもらうため）
 *   各問いを codelibrary_search に既定の引数で1回だけ投げ、返答の文字数や、検証済みコードの有無を数える。
 *   Context7 側の値は docs/benchmarks/ の記録を見る（同じ問いを同じ文面で投げたもの）。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { buildCorpus } from "../src/extract/build-corpus.ts";
import { createEngine } from "../src/search/engine.ts";
import { createServerFor } from "../src/server.ts";

export const QUESTIONS: readonly (readonly [string, string])[] = [
  ["a", "Go: safe file access preventing path traversal with os.Root"],
  ["b", "Python: retry decorator with exponential backoff"],
  ["c", "TypeScript: satisfies operator and exhaustive check of discriminated union"],
  ["d", "Rust: error handling with the ? operator and a custom error type"],
  ["e", "Next.js 16: Cache Components and the use cache directive"],
  ["f", "Tailwind CSS v4: theme variables with @theme"],
  ["g", "Kotlin の sealed interface と when の網羅性"],
  ["h", "SQL: window function for running total per group (SQLite or PostgreSQL)"],
  ["i", "C#: .NET 10 file-based apps, dotnet run app.cs"],
  ["j", "Bash: safe temporary file cleanup with trap"],
];

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { corpus, problems } = buildCorpus(repoRoot);
if (problems.length > 0) {
  console.error("蔵書を組み立てられません。先に npm run index を通してください。");
  process.exit(1);
}
const engine = createEngine(corpus);
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
await createServerFor(engine).connect(serverTransport);
const client = new Client({ name: "bench", version: "1.0.0" });
await client.connect(clientTransport);

const median = (values: number[]): number => {
  const sorted = [...values].sort((x, y) => x - y);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

const saveIndex = process.argv.indexOf("--save");
const saveDirectory = saveIndex === -1 ? undefined : process.argv[saveIndex + 1];
if (saveDirectory !== undefined) mkdirSync(saveDirectory, { recursive: true });

console.log("| 記号 | 問い | 呼び出し回数 | 判定 | 最上位の文書 | 文字数 | 返答に入ったコード | 対象バージョン |");
console.log("|---|---|---|---|---|---|---|---|");
const answeredLengths: number[] = [];
let answered = 0;
for (const [mark, question] of QUESTIONS) {
  const result = await client.callTool({ name: "codelibrary_search", arguments: { query: question } });
  const text = (result.content as { text?: string }[])[0]?.text ?? "";
  if (saveDirectory !== undefined) writeFileSync(join(saveDirectory, `${mark}.txt`), `${text}\n`);
  const { hits, answerable } = engine.search({ query: question, language: null, kinds: null, limit: 5, offset: 0 });
  const top = answerable ? hits[0]?.doc : undefined;
  // 返答には、コードを持つ最初の1件のコードが入る（最上位が早見表の行なら、2件目以降のコードになる）
  const coded = answerable ? hits.find((hit) => hit.doc.code !== "")?.doc : undefined;
  if (top) {
    answered += 1;
    answeredLengths.push(text.length);
  }
  const code = !top ? "—" : !coded ? "無し（説明文だけ）" : coded.codeIsExcerpt ? `\`${coded.parentId}\`（実行済みの完全なプログラム。\`${coded.id}\` を含む全体）` : `\`${coded.id}\`（実行済みの完全なプログラム）`;
  console.log(`| ${mark} | ${question} | 1 | ${top ? "答えた" : "はっきり当たる内容は無いと返した"} | ${top ? `\`${top.id}\`` : "—"} | ${text.length} | ${code} | ${top?.version ?? "—"} |`);
}
console.log("");
console.log(`答えた問い: ${answered} / ${QUESTIONS.length}。答えた問いの文字数: 中央値 ${median(answeredLengths)}、最大 ${Math.max(...answeredLengths)}。呼び出しは全部で ${QUESTIONS.length} 回。`);
await client.close();
