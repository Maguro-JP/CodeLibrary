/**
 * 用途: 評価セットで検索精度を測り、合格ラインを下回ったら終了コード 1 で止まる（精度の退行を見つけるため）。
 * 使い方: npm run eval            合格ラインと比べる
 *         npm run eval -- --all   すべての問いの結果を表示する
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../extract/build-corpus.ts";
import { createEngine } from "../search/engine.ts";
import { evaluate, type EvalCase } from "./metrics.ts";
import { THRESHOLDS } from "./thresholds.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const showAll = process.argv.includes("--all");

const { corpus, problems } = buildCorpus(repoRoot);
if (problems.length > 0) {
  console.error(`蔵書を組み立てられません（${problems.length} 件）。先に npm run index を通してください。`);
  process.exit(1);
}

const failures: string[] = [];
for (const [name, file] of [["評価セット", "queries.json"], ["別の作者による評価セット", "holdout.json"]] as const) {
  const cases = JSON.parse(readFileSync(join(here, "..", "..", "eval", file), "utf8")) as EvalCase[];
  const summary = evaluate(createEngine(corpus), cases);
  const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
  console.log(`${name}（${file}）: 当たるべき問い ${summary.positives} 問、答えが無いはずの問い ${summary.negatives} 問`);
  console.log(`  MRR ${summary.mrr.toFixed(3)} / recall@1 ${percent(summary.recallAt1)} / recall@3 ${percent(summary.recallAt3)} / 答えられると判定 ${percent(summary.answeredRate)} / 棄却率 ${percent(summary.rejectionRate)}`);

  for (const result of summary.cases) {
    const isPositive = result.expect.length > 0;
    const ok = isPositive ? result.rank >= 1 && result.rank <= 3 : !result.answerable;
    if (ok && !showAll) continue;
    const mark = ok ? "ok  " : "NG  ";
    const detail = isPositive ? `順位 ${result.rank || "圏外"}` : result.answerable ? "答えられると誤判定" : "該当なし";
    console.log(`  ${mark}${result.q} → ${detail} [${result.top.join(", ")}]`);
  }

  const limits = THRESHOLDS[file];
  if (summary.mrr < limits.mrr) failures.push(`${file}: MRR ${summary.mrr.toFixed(3)} < ${limits.mrr}`);
  if (summary.recallAt3 < limits.recallAt3) failures.push(`${file}: recall@3 ${summary.recallAt3.toFixed(3)} < ${limits.recallAt3}`);
  if (summary.rejectionRate < limits.rejectionRate) failures.push(`${file}: 棄却率 ${summary.rejectionRate.toFixed(3)} < ${limits.rejectionRate}`);
}

if (failures.length > 0) {
  console.error(`合格ラインを下回りました:\n${failures.map((line) => `  - ${line}`).join("\n")}`);
  process.exit(1);
}
console.log("評価: 合格ラインを満たしています");
