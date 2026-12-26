/**
 * 問いの解釈。問いを語に分け、言語名を見つけ、手がかりにならない語を外し、同義語を足す。
 */
import { isFrameworkId, isSubjectId, type SubjectId } from "../types.ts";
import { SYNONYM_GROUPS } from "./synonyms.ts";
import { ASCII_RUN, normalizeText, tokenize, tokenizeTerms, type Term } from "./tokenize.ts";

/** 言語を指す語（小文字にした、英数字のひとかたまり）。Map にしてあるのは、constructor のような語を言語名と取り違えないため。 */
const LANGUAGE_ALIASES = new Map<string, SubjectId>([
  ["python", "python"],
  ["python3", "python"],
  ["py", "python"],
  ["javascript", "javascript"],
  ["js", "javascript"],
  ["node", "javascript"],
  ["nodejs", "javascript"],
  ["node.js", "javascript"],
  ["typescript", "typescript"],
  ["ts", "typescript"],
  ["go", "go"],
  ["golang", "go"],
  ["rust", "rust"],
  ["rs", "rust"],
  ["java", "java"],
  ["sql", "sql"],
  ["sqlite", "sql"],
  ["postgres", "sql"],
  ["postgresql", "sql"],
  ["mysql", "sql"],
  ["bash", "bash"],
  ["shell", "bash"],
  ["sh", "bash"],
  ["cpp", "cpp"],
  ["csharp", "csharp"],
  ["dotnet", "csharp"],
  ["kotlin", "kotlin"],
  ["kt", "kotlin"],
  ["next.js", "nextjs"],
  ["tailwind", "tailwindcss"],
]);

/** 言語を指す日本語の呼び名。長いものから先に見る（「ジャバスクリプト」を「ジャバ」と取り違えないため）。 */
const JAPANESE_LANGUAGE_NAMES: readonly (readonly [string, SubjectId])[] = [
  ["シェルスクリプト", "bash"],
  ["ジャバスクリプト", "javascript"],
  ["タイプスクリプト", "typescript"],
  ["パイソン", "python"],
  ["コトリン", "kotlin"],
  ["シェル", "bash"],
  ["ジャバ", "java"],
];

/**
 * 問いによく付くが、内容の手がかりにならない英語の語（小文字の表記で比べる）。
 * for、if、while、this、new、not、as のように、言語のキーワードでもある語は入れない。
 */
const ENGLISH_STOP_WORDS = new Set(
  (
    "a an the of on at to by in from with without and or but it its my your our you we they me i " +
    "do does did can could should would will shall may might must have has had am are was were be been being is " +
    "how what why when where which who whose there here so than then too very just also any some all each every both " +
    "more most other another such only own same into out up down over under again between about after before during " +
    "use using used way ways get got want need like vs versus please tell show explain example examples " +
    "difference differences different one two"
  ).split(" "),
);

/** 問いによく付くが、内容の手がかりにならない日本語の語（トークンにしたあとの形で比べる）。 */
const JAPANESE_STOP_TOKENS = new Set(["理由", "方法", "場合", "意味", "問題", "必要", "違", "何", "時", "際", "方", "良", "聞", "教", "知"]);

/** フレームワークを名指しした問いでは、名前の一部（next/image の next）と版の番号は、どの文書にも当たるので手がかりにしない。 */
const FRAMEWORK_NOISE = /^(?:next|v?\d+(?:\.\d+)*)$/i;

/** 同義語として足した語の重み（問いにそのまま書かれた語は 1）。 */
const EXPANSION_WEIGHT = 0.6;

/** 問いの中の1語。 */
export interface QueryTerm extends Term {
  /**
   * 同義語による言い換え。1つの言い換えは、その語のトークンの組。
   * どれか1つの言い換えのトークンが全部そろって文書にあれば、この語は当たったものとして数える
   * （「ロック」の言い換えが「ブロック」の一部に当たる、といった取り違えを避けるため、全部そろうことを求める）。
   */
  alternatives: string[][];
}

export interface ParsedQuery {
  /** 問いに書かれた語（言語名と、手がかりにならない語を除く）。当たり具合（coverage）はこの語の単位で数える。 */
  terms: QueryTerm[];
  /** 順位付けに使うトークンと重み。問いの語のトークンに、同義語のトークンを足したもの。 */
  weights: Map<string, number>;
  /** 問いから読み取った言語。 */
  languages: SubjectId[];
}

export function parseQuery(query: string): ParsedQuery {
  // 「Tailwind CSS」は2語で1つの名前。css だけが残ると、名前の一部が内容の語として当たってしまう
  const normalized = normalizeText(query).replace(/\btailwind\s+css\b/gi, "tailwindcss");
  const languages = new Set<SubjectId>();
  // 言語名は、分解する前の語全体で見分ける（JavaScript を java と script に分けてから見ると Java と取り違える）
  let withoutLanguages = normalized.replace(ASCII_RUN, (run) => {
    const word = run.toLowerCase();
    const language = LANGUAGE_ALIASES.get(word) ?? (isSubjectId(word) ? word : undefined);
    if (language === undefined) return run;
    languages.add(language);
    return " ";
  });
  for (const [name, language] of JAPANESE_LANGUAGE_NAMES) {
    if (!withoutLanguages.includes(name)) continue;
    languages.add(language);
    withoutLanguages = withoutLanguages.replaceAll(name, " ");
  }

  let terms: QueryTerm[] = [];
  const dropped: QueryTerm[] = [];
  const seen = new Set<string>();
  const namesFramework = [...languages].some(isFrameworkId);
  for (const term of tokenizeTerms(withoutLanguages)) {
    const key = term.tokens.join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const isStopWord =
      (term.kind === "ascii" && ENGLISH_STOP_WORDS.has(term.raw.toLowerCase())) ||
      (term.kind === "ascii" && namesFramework && FRAMEWORK_NOISE.test(term.raw)) ||
      (term.kind === "cjk" && term.tokens.every((token) => JAPANESE_STOP_TOKENS.has(token)));
    (isStopWord ? dropped : terms).push({ ...term, alternatives: [] });
  }
  // 「Kotlin when」「SQL WITH」のように、外した語しか残らない問いは、その語が題材そのもの。外さずに使う
  if (terms.length === 0) terms = dropped;

  const weights = new Map<string, number>();
  for (const term of terms) for (const token of term.tokens) weights.set(token, 1);

  const haystack = normalized.toLowerCase();
  const katakanaWords = new Set((normalized.match(KATAKANA_RUN) ?? []).map(trimLongVowel));
  const expansions: string[][] = [];
  for (const group of SYNONYM_GROUPS) {
    const present = group.filter((word) => containsWord(haystack, katakanaWords, word));
    if (present.length === 0) continue;
    const presentTokens = new Set(present.flatMap((word) => tokenize(word)));
    const expansionWords = group
      .filter((word) => !present.includes(word))
      .map((word) => tokenize(word))
      .filter((tokens) => tokens.length > 0);
    expansions.push(...expansionWords);
    for (const token of expansionWords.flat()) {
      if (!weights.has(token)) weights.set(token, EXPANSION_WEIGHT);
    }
    for (const term of terms) {
      // std::mutex や lock_guard のような複合語は、中に同義語（mutex、lock）を含んでいても別の物を指す。
      // 言い換えで当たったことにするのは、英数字なら単独の語だけ、日本語ならその語を含む並びだけにする
      // （file-based のようにハイフンでつないだだけの語は、ふつうの英語なので言い換えを使う）
      const isIdentifier = term.kind === "ascii" && /[._:]|[a-z][A-Z]/.test(term.raw);
      // カタカナ語は、同義語と語全体が同じときだけ言い換えを使う（「パスワード」を「パス」の言い換えで当てない）
      const matches = KATAKANA_ONLY.test(term.raw)
        ? present.some((word) => trimLongVowel(word) === trimLongVowel(term.raw))
        : term.tokens.some((token) => presentTokens.has(token));
      if (!isIdentifier && matches) term.alternatives.push(...expansionWords);
    }
  }

  // ひらがなだけの語（「つまずき」など）は語にならない。同義語が見つかっていれば、それを問いの語として扱う
  if (terms.length === 0 && expansions.length > 0) {
    for (const tokens of expansions) {
      for (const token of tokens) weights.set(token, 1);
      terms.push({ kind: "ascii", raw: tokens.join(" "), tokens, alternatives: expansions });
    }
  }

  return { terms, weights, languages: [...languages] };
}

const KATAKANA_RUN = /[\p{Script=Katakana}ー]+/gu;
const KATAKANA_ONLY = /^[\p{Script=Katakana}ー]+$/u;

/** 語尾の長音を外す（サーバー と サーバ を同じ語として扱うため）。 */
function trimLongVowel(word: string): string {
  return word.replace(/ー+$/, "");
}

/**
 * 問いに語が含まれるか。
 * - 英数字の語: 単語の境界で見る
 * - カタカナだけの語: 問いの中のカタカナ語と、語全体が同じときだけ（「グループ」の中の「ループ」を拾わない）
 * - それ以外の日本語: 部分一致（「排他制御」の中の「排他」を拾う）
 */
function containsWord(haystack: string, katakanaWords: Set<string>, word: string): boolean {
  const needle = word.toLowerCase();
  if (/^[a-z0-9 ]+$/.test(needle)) {
    return new RegExp(`(?<![a-z0-9])${needle.replace(/ /g, "[ _-]?")}(?![a-z0-9])`).test(haystack);
  }
  if (KATAKANA_ONLY.test(word)) return katakanaWords.has(trimLongVowel(word));
  return haystack.includes(needle);
}
