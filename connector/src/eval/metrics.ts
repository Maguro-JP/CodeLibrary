/**
 * 検索精度の測り方。評価セット（eval/queries.json）の各問いを検索し、指標にまとめる。
 * - MRR: 正解が何位に出たかの逆数の平均（1位なら 1、2位なら 0.5、10位までに無ければ 0）
 * - recall@k: 上位 k 件に正解が1つでも入った問いの割合
 * - 棄却率: 答えが無いはずの問いに「該当なし」と返せた割合
 */
import type { Engine } from "../search/engine.ts";

export interface EvalCase {
  q: string;
  /** 正解の文書 ID（どれか1つが出ればよい）。空なら「答えが無いはずの問い」。 */
  expect: string[];
}

export interface CaseResult {
  q: string;
  expect: string[];
  /** 正解が最初に出た順位（1始まり）。上位10件に無ければ 0。 */
  rank: number;
  answerable: boolean;
  top: string[];
}

export interface EvalSummary {
  positives: number;
  negatives: number;
  mrr: number;
  recallAt1: number;
  recallAt3: number;
  /** 当たるべき問いのうち、「答えられる」と判定できた割合。 */
  answeredRate: number;
  /** 答えが無いはずの問いのうち、「該当なし」と判定できた割合。 */
  rejectionRate: number;
  cases: CaseResult[];
}

const DEPTH = 10;

export function evaluate(engine: Engine, cases: EvalCase[]): EvalSummary {
  const results: CaseResult[] = cases.map((item) => {
    const result = engine.search({ query: item.q, language: null, kinds: null, limit: DEPTH, offset: 0 });
    const top = result.hits.map((hit) => hit.doc.id);
    const rank = result.answerable ? top.findIndex((id) => item.expect.includes(id)) + 1 : 0;
    return { q: item.q, expect: item.expect, rank, answerable: result.answerable, top: top.slice(0, 3) };
  });

  const positives = results.filter((result) => result.expect.length > 0);
  const negatives = results.filter((result) => result.expect.length === 0);
  const ratio = (count: number, total: number): number => (total === 0 ? 1 : count / total);

  return {
    positives: positives.length,
    negatives: negatives.length,
    mrr: ratio(positives.reduce((sum, result) => sum + (result.rank > 0 ? 1 / result.rank : 0), 0), positives.length),
    recallAt1: ratio(positives.filter((result) => result.rank === 1).length, positives.length),
    recallAt3: ratio(positives.filter((result) => result.rank >= 1 && result.rank <= 3).length, positives.length),
    answeredRate: ratio(positives.filter((result) => result.answerable).length, positives.length),
    rejectionRate: ratio(negatives.filter((result) => !result.answerable).length, negatives.length),
    cases: results,
  };
}
