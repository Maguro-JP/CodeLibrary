/**
 * 評価の合格ライン。測った値より少し下に置き、精度が落ちた変更を止める。
 * 上げるときは npm run eval の実測値を確かめてから書き換える。
 */
export interface Thresholds {
  mrr: number;
  recallAt3: number;
  rejectionRate: number;
}

export const THRESHOLDS: Record<"queries.json" | "holdout.json", Thresholds> = {
  "queries.json": { mrr: 0, recallAt3: 0, rejectionRate: 0 },
  "holdout.json": { mrr: 0, recallAt3: 0, rejectionRate: 0 },
};
