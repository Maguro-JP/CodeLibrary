/**
 * 評価の合格ライン。測った値より少し下に置き、精度が落ちた変更を止める。
 * 上げるときは npm run eval の実測値を確かめてから書き換える。
 *
 * 評価セットは3つある。
 * - queries.json: 検索を作った本人が書いた問い。仕組みの調整に使った（この値は高く出る）
 * - holdout.json: 別の作者が、検索の仕組みを見ずに書いた問い。最初の実測のあと、仕組みの調整にも使った
 * - holdout2.json: さらに別の作者が書いた問い。調整には使わず、実力の確認だけに使う
 */
export interface Thresholds {
  mrr: number;
  recallAt3: number;
  shownAt3: number;
  rejectionRate: number;
}

export const EVAL_FILES = ["queries.json", "holdout.json", "holdout2.json"] as const;
export type EvalFile = (typeof EVAL_FILES)[number];

export const THRESHOLDS: Record<EvalFile, Thresholds> = {
  // 2026-12-01 の実測: MRR 0.992 / recall@3 100% / 提示率 100% / 棄却率 100%
  "queries.json": { mrr: 0.95, recallAt3: 0.97, shownAt3: 0.97, rejectionRate: 0.93 },
  // 2026-12-01 の実測: MRR 0.911 / recall@3 93.3% / 提示率 95.6% / 棄却率 100%
  "holdout.json": { mrr: 0.85, recallAt3: 0.88, shownAt3: 0.9, rejectionRate: 0.93 },
  // 2026-12-01 の実測: MRR 0.763 / recall@3 82.0% / 提示率 96.0% / 棄却率 90.0%
  "holdout2.json": { mrr: 0.7, recallAt3: 0.76, shownAt3: 0.9, rejectionRate: 0.85 },
};
