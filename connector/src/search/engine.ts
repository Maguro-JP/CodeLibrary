/**
 * 検索エンジン。蔵書をメモリーに載せ、BM25F（項目ごとに重みを付けた BM25）で順位を付ける。
 * 外部サービスも埋め込みモデルも使わないので、同じ問いには必ず同じ結果を返す。
 */
import type { Corpus, Doc, DocKind, LanguageId } from "../types.ts";
import { parseQuery } from "./query.ts";
import { tokenize } from "./tokenize.ts";

export interface SearchOptions {
  query: string;
  /** 言語で絞り込む。絞り込まないときは null。 */
  language: LanguageId | null;
  /** 種類で絞り込む。絞り込まないときは null。 */
  kinds: readonly DocKind[] | null;
  limit: number;
  offset: number;
}

export interface SearchHit {
  doc: Doc;
  score: number;
  /** 問いの語のうち、この文書に当たった割合（珍しい語ほど重く数える）。0〜1。 */
  coverage: number;
}

/** 順位付けの途中で使う、当たった語つきの候補。 */
interface Candidate extends SearchHit {
  covered: Set<string>;
}

interface RankedQuery {
  candidates: Candidate[];
  coverageOf: (tokens: Iterable<string>) => number;
  detectedLanguages: LanguageId[];
}

export interface SearchResult {
  hits: SearchHit[];
  /** 絞り込みと足切りのあとに残った件数（ページ分けの前）。 */
  total: number;
  /** 問いに答えられる内容が見つかったか。false のとき hits は「近いが当たりとは言えない候補」。 */
  answerable: boolean;
  /** 問いから読み取った言語。 */
  detectedLanguages: LanguageId[];
}

export interface Engine {
  corpus: Corpus;
  search(options: SearchOptions): SearchResult;
  /** 「答えられるか」の判定と足切りをせずに、当たった文書を順位どおりに全部返す（精度を調べるためのもの）。 */
  rank(options: Pick<SearchOptions, "query" | "language" | "kinds">): SearchHit[];
  get(id: string): Doc | null;
}

type Field = "title" | "tags" | "syntax" | "summary" | "code";

/** 項目ごとの重みと、長さの補正の強さ（b）。値は npm run eval の結果を見て決めた。 */
const FIELDS: Record<Field, { weight: number; b: number }> = {
  title: { weight: 3.0, b: 0.4 },
  tags: { weight: 2.5, b: 0.3 },
  syntax: { weight: 2.0, b: 0.4 },
  summary: { weight: 1.5, b: 0.6 },
  code: { weight: 0.6, b: 0.75 },
};
const FIELD_NAMES = Object.keys(FIELDS) as Field[];
const K1 = 1.2;

/**
 * 「答えられる」とみなす、問いの語に当たった割合の下限。
 * 最上位の文書と、同じ言語で上位に並ぶ文書を合わせて、この割合以上に当たっていればよい
 * （「satisfies と判別可能ユニオン」のように、1つの問いが2つの題材にまたがることがあるため）。
 */
export const ANSWERABLE_COVERAGE = 0.42;
/** 合わせて数えるとき、最上位の文書だけで最低限当たっているべき割合。 */
const MIN_TOP_COVERAGE = 0.25;
/** 合わせて数える文書の数（最上位を含む）と、探す範囲（上位何件まで）。 */
const UNION_SIZE = 3;
const UNION_WINDOW = 5;
/** 答えられるとき、この割合に届かない文書は結果から外す。 */
const MIN_COVERAGE = 0.25;
/** 答えられないときに「近い候補」として見せる最大件数。 */
const MAX_WEAK_HITS = 3;
/** 実行して確かめたコードを持つ文書を少し優先する。 */
const KIND_PRIOR: Record<DocKind, number> = { snippet: 1.15, basics: 1.05, cheatsheet: 1.0, pitfall: 0.95, note: 0.9 };

interface IndexedDoc {
  doc: Doc;
  /** 項目ごとの、トークンの出現回数。 */
  frequencies: Record<Field, Map<string, number>>;
  lengths: Record<Field, number>;
  /** どの項目かを問わず、この文書に現れるトークン。 */
  vocabulary: Set<string>;
}

export function createEngine(corpus: Corpus): Engine {
  const indexed = corpus.docs.map(indexDoc);
  const byId = new Map(corpus.docs.map((doc) => [doc.id, doc]));
  const documentCount = indexed.length;

  const documentFrequency = new Map<string, number>();
  for (const entry of indexed) {
    for (const token of entry.vocabulary) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
  }
  const averageLength = Object.fromEntries(
    FIELD_NAMES.map((field) => [field, indexed.reduce((sum, entry) => sum + entry.lengths[field], 0) / Math.max(documentCount, 1)]),
  ) as Record<Field, number>;

  /** 珍しい語ほど大きい値。蔵書に無い語は最大の値になる。 */
  const idf = (token: string): number => {
    const frequency = documentFrequency.get(token) ?? 0;
    return Math.log(1 + (documentCount - frequency + 0.5) / (frequency + 0.5));
  };

  const rankCandidates = (options: Pick<SearchOptions, "query" | "language" | "kinds">): RankedQuery => {
    const parsed = parseQuery(options.query);
    // os.root のような複合語は、部品（os、root）も問いの語に入っている。蔵書に無い複合語まで数えると、
    // 1つの語を二重に「当たらなかった」と数えてしまうので、当たり具合の計算からは外す
    const counted = parsed.original.filter((token) => !(/[._:]/.test(token) && !documentFrequency.has(token)));
    const totalWeight = counted.reduce((sum, token) => sum + idf(token), 0);
    if (totalWeight === 0) return { candidates: [], coverageOf: () => 0, detectedLanguages: parsed.languages };
    const coverageOf = (tokens: Iterable<string>): number => [...tokens].reduce((sum, token) => sum + idf(token), 0) / totalWeight;

    // 言語は、引数で指定されていればそれに、無ければ問いから読み取った言語に絞る。
    // 言語を名指しした問いに、別の言語の文書を返すと誤りのもとになるため、当たりが無くても他の言語には広げない
    const languages = options.language !== null ? [options.language] : parsed.languages;

    const candidates: Candidate[] = [];
    for (const entry of indexed) {
      const { doc } = entry;
      if (languages.length > 0 && !languages.includes(doc.language)) continue;
      if (options.kinds !== null && !options.kinds.includes(doc.kind)) continue;

      let score = 0;
      for (const [token, queryWeight] of parsed.weights) {
        let frequency = 0;
        for (const field of FIELD_NAMES) {
          const count = entry.frequencies[field].get(token);
          if (count === undefined) continue;
          const { weight, b } = FIELDS[field];
          const average = averageLength[field];
          const lengthNorm = average > 0 ? 1 - b + (b * entry.lengths[field]) / average : 1;
          frequency += (weight * count) / lengthNorm;
        }
        if (frequency > 0) score += queryWeight * idf(token) * (frequency / (K1 + frequency));
      }
      if (score === 0) continue;

      const covered = new Set<string>();
      for (const token of counted) {
        const hit = entry.vocabulary.has(token) || [...(parsed.alternatives.get(token) ?? [])].some((alt) => entry.vocabulary.has(alt));
        if (hit) covered.add(token);
      }
      const coverage = coverageOf(covered);
      candidates.push({ doc, score: score * KIND_PRIOR[doc.kind] * (0.5 + 0.5 * coverage), coverage, covered });
    }
    candidates.sort((a, b) => b.score - a.score || (a.doc.id < b.doc.id ? -1 : 1));
    return { candidates, coverageOf, detectedLanguages: parsed.languages };
  };

  const search = (options: SearchOptions): SearchResult => {
    const { candidates, coverageOf, detectedLanguages } = rankCandidates(options);
    const answerable = isAnswerable(candidates, coverageOf);
    const kept = answerable ? candidates.filter((hit) => hit.coverage >= MIN_COVERAGE) : candidates.slice(0, MAX_WEAK_HITS);
    return {
      hits: kept.slice(options.offset, options.offset + options.limit).map(({ doc, score, coverage }) => ({ doc, score, coverage })),
      total: kept.length,
      answerable,
      detectedLanguages,
    };
  };

  const rank: Engine["rank"] = (options) => rankCandidates(options).candidates.map(({ doc, score, coverage }) => ({ doc, score, coverage }));

  return { corpus, search, rank, get: (id) => byId.get(id) ?? null };
}

/**
 * 問いに答えられる内容があるか。最上位の文書に、同じ言語で上位に並ぶ文書を足して、
 * 問いの語に当たった割合が下限に届くかで決める。別の言語の文書は足さない
 * （ばらばらの文書が、ありふれた語に1つずつ当たっただけの場合を「答えられる」としないため）。
 */
function isAnswerable(candidates: Candidate[], coverageOf: (tokens: Iterable<string>) => number): boolean {
  const top = candidates[0];
  if (top === undefined || top.coverage < MIN_TOP_COVERAGE) return false;
  const union = new Set(top.covered);
  let used = 1;
  for (const candidate of candidates.slice(1, UNION_WINDOW)) {
    if (used >= UNION_SIZE) break;
    if (candidate.doc.language !== top.doc.language) continue;
    for (const token of candidate.covered) union.add(token);
    used += 1;
  }
  return coverageOf(union) >= ANSWERABLE_COVERAGE;
}

function indexDoc(doc: Doc): IndexedDoc {
  // ファイル全体の基本サンプルは、中身で引くと全部の問いに当たってしまう。見出しと説明だけで引き、中身は節の側で引く
  const isWholeFile = doc.kind === "basics" && !doc.codeIsExcerpt;
  const texts: Record<Field, string> = {
    title: doc.title,
    tags: doc.tags.join(" "),
    syntax: doc.syntax,
    summary: `${doc.summary} ${doc.usage}`,
    code: isWholeFile ? "" : doc.code,
  };
  const frequencies = {} as Record<Field, Map<string, number>>;
  const lengths = {} as Record<Field, number>;
  const vocabulary = new Set<string>();
  for (const field of FIELD_NAMES) {
    const counts = new Map<string, number>();
    const tokens = tokenize(texts[field]);
    for (const token of tokens) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
      vocabulary.add(token);
    }
    frequencies[field] = counts;
    lengths[field] = tokens.length;
  }
  return { doc, frequencies, lengths, vocabulary };
}
