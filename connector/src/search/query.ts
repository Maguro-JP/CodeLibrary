/**
 * 問いの解釈。問いをトークンにし、言語名を見つけ、同義語を足す。
 */
import { isLanguageId, type LanguageId } from "../types.ts";
import { SYNONYM_GROUPS } from "./synonyms.ts";
import { ASCII_RUN, normalizeText, tokenize } from "./tokenize.ts";

/** 言語を指す語（小文字にした、英数字のひとかたまり）。 */
const LANGUAGE_ALIASES: Record<string, LanguageId> = {
  python: "python",
  python3: "python",
  py: "python",
  javascript: "javascript",
  js: "javascript",
  node: "javascript",
  nodejs: "javascript",
  "node.js": "javascript",
  typescript: "typescript",
  ts: "typescript",
  go: "go",
  golang: "go",
  rust: "rust",
  rs: "rust",
  java: "java",
  sql: "sql",
  sqlite: "sql",
  postgres: "sql",
  postgresql: "sql",
  mysql: "sql",
  bash: "bash",
  shell: "bash",
  sh: "bash",
  cpp: "cpp",
  csharp: "csharp",
  dotnet: "csharp",
  kotlin: "kotlin",
  kt: "kotlin",
};

/** 問いによく付くが、内容の手がかりにならない語（トークン化したあとの形）。 */
const STOP_TOKENS = new Set(["理由", "方法", "場合", "意味", "違", "何", "時", "際", "with", "and", "the", "for", "how", "to", "of", "in", "on"]);

/** 同義語として足した語の重み（問いにそのまま書かれた語は 1）。 */
const EXPANSION_WEIGHT = 0.6;

export interface ParsedQuery {
  /** 問いに書かれた語（言語名を除く、重複なし）。当たり具合（coverage）の分母になる。 */
  original: string[];
  /** 順位付けに使う語と重み。original に同義語を足したもの。 */
  weights: Map<string, number>;
  /** 問いの語から、その言い換え（同義語のトークン）を引く。 */
  alternatives: Map<string, Set<string>>;
  /** 問いから読み取った言語。 */
  languages: LanguageId[];
}

export function parseQuery(query: string): ParsedQuery {
  const normalized = normalizeText(query);
  const languages = new Set<LanguageId>();
  // 言語名は、分解する前の語全体で見分ける（JavaScript を java と script に分けてから見ると Java と取り違える）
  const withoutLanguages = normalized.replace(ASCII_RUN, (run) => {
    const word = run.toLowerCase();
    const language = LANGUAGE_ALIASES[word] ?? (isLanguageId(word) ? word : undefined);
    if (language === undefined) return run;
    languages.add(language);
    return " ";
  });

  const original: string[] = [];
  for (const token of tokenize(withoutLanguages)) {
    if (!STOP_TOKENS.has(token) && !original.includes(token)) original.push(token);
  }

  const weights = new Map<string, number>(original.map((token) => [token, 1]));
  const alternatives = new Map<string, Set<string>>();
  const haystack = normalized.toLowerCase();

  for (const group of SYNONYM_GROUPS) {
    const present = group.filter((term) => containsTerm(haystack, term));
    if (present.length === 0) continue;
    const presentTokens = new Set(present.flatMap((term) => tokenize(term)));
    const expansionTokens = group.filter((term) => !present.includes(term)).flatMap((term) => tokenize(term));
    for (const token of expansionTokens) {
      if (!weights.has(token)) weights.set(token, EXPANSION_WEIGHT);
    }
    // 言い換えのどれかが文書にあれば、問いの語が当たったものとして数える
    for (const token of presentTokens) {
      if (!original.includes(token)) continue;
      const known = alternatives.get(token) ?? new Set<string>();
      for (const expansion of expansionTokens) known.add(expansion);
      alternatives.set(token, known);
    }
  }

  // ひらがなだけの語（「つまずき」など）はトークンにならない。同義語が見つかっていれば、それを問いの語として扱う
  if (original.length === 0) {
    for (const token of weights.keys()) {
      weights.set(token, 1);
      original.push(token);
    }
  }

  return { original, weights, alternatives, languages: [...languages] };
}

/** 問いに語が含まれるか。英数字の語は単語の境界で、日本語の語は部分一致で見る。 */
function containsTerm(haystack: string, term: string): boolean {
  const needle = term.toLowerCase();
  if (/^[a-z0-9 ]+$/.test(needle)) {
    return new RegExp(`(?<![a-z0-9])${needle.replace(/ /g, "[ _-]?")}(?![a-z0-9])`).test(haystack);
  }
  return haystack.includes(needle);
}
