/** 索引（npm run index が作る src/generated/corpus.json）を読み込み、検索エンジンを1つだけ用意する。 */
import generated from "./generated/corpus.json" with { type: "json" };
import { createEngine, type Engine } from "./search/engine.ts";
import type { Corpus } from "./types.ts";

/** 索引は起動時に1回だけ読み、すべての接続で共有する（読むだけなので共有して安全）。 */
export const defaultEngine: Engine = createEngine(generated as unknown as Corpus);
