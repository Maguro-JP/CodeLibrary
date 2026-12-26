/**
 * 用途: 評価セットで検索精度を測り、合格ラインを下回ったら終了コード 1 で止まる（精度の退行を見つけるため）。
 * 使い方: npm run eval                 合格ラインと比べる（数字だけ表示）
 *         npm run eval -- --failures   外れた問いも表示する
 *         npm run eval -- --all        すべての問いの結果を表示する
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../extract/build-corpus.ts";
import { createEngine } from "../search/engine.ts";
import { evaluate, type EvalCase } from "./metrics.ts";
import { EVAL_FILES, THRESHOLDS } from "./thresholds.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const showAll = process.argv.includes("--all");
const showFailures = process.argv.includes("--failures");

const { corpus, problems } = buildCorpus(repoRoot);
if (problems.length > 0) {
  console.error(`蔵書を組み立てられません（${problems.length} 件）。先に npm run index を通してください。`);
  process.exit(1);
}

/** 実力の確認だけに使う評価セット。問いごとの結果は表示しない。 */
const CONFIRMATION_ONLY = "holdout2.json";

const failures: string[] = [];
const engine = createEngine(corpus);
const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

for (const file of EVAL_FILES) {
  const path = join(here, "..", "..", "eval", file);
  if (!existsSync(path)) {
    console.log(`${file}: ファイルが無いので飛ばします`);
    continue;
  }
  const cases = JSON.parse(readFileSync(path, "utf8")) as EvalCase[];
  const summary = evaluate(engine, cases);
  console.log(`${file}: 当たるべき問い ${summary.positives} 問、答えが無いはずの問い ${summary.negatives} 問`);
  console.log(
    `  1回で正解（recall@3） ${percent(summary.recallAt3)} / recall@1 ${percent(summary.recallAt1)} / MRR ${summary.mrr.toFixed(3)} / 候補も含めた提示率 ${percent(summary.shownAt3)} / 棄却率 ${percent(summary.rejectionRate)}`,
  );

  // 確認用の評価セットは、外れた問いの中身を見ると調整に使ってしまう。数字だけを出す
  for (const result of file === CONFIRMATION_ONLY ? [] : summary.cases) {
    const isPositive = result.expect.length > 0;
    const ok = isPositive ? result.rank >= 1 && result.rank <= 3 : !result.answerable;
    if (ok && !showAll) continue;
    if (!ok && !showAll && !showFailures) continue;
    const mark = ok ? "ok  " : "NG  ";
    const detail = !isPositive
      ? result.answerable ? "答えられると誤判定" : "見つからないと判定"
      : result.rank > 0 ? `順位 ${result.rank}` : result.shownRank > 0 ? `候補として ${result.shownRank} 番目` : "圏外";
    console.log(`  ${mark}${result.q} → ${detail} [${result.top.join(", ")}]`);
  }

  const limits = THRESHOLDS[file];
  const checks: [string, number, number][] = [
    ["MRR", summary.mrr, limits.mrr],
    ["recall@3", summary.recallAt3, limits.recallAt3],
    ["提示率", summary.shownAt3, limits.shownAt3],
    ["棄却率", summary.rejectionRate, limits.rejectionRate],
  ];
  for (const [name, value, limit] of checks) {
    if (value < limit) failures.push(`${file}: ${name} ${value.toFixed(3)} < ${limit}`);
  }
}

if (failures.length > 0) {
  console.error(`合格ラインを下回りました:\n${failures.map((line) => `  - ${line}`).join("\n")}`);
  process.exit(1);
}
console.log("評価: 合格ラインを満たしています");
