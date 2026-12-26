/**
 * 検索用のトークン化。文書と問いの両方に同じ処理を当てる。
 * テキストを「語」（Term）に分け、語ごとに検索用のトークンを作る。
 * - 英数字の語: os.Root / groupBy / make_unique / f-string のような複合語は「全体」と「部品」の両方を出す。
 *   英単語は語尾をそろえる（sorting / sorted / sorts → sort）
 * - 日本語の語: 漢字の並び、カタカナの並びをそれぞれ1語とし、文字2つ組（bigram）に分ける。
 *   辞書が要らず、表記の一部が合えば当たる。ひらがなは使わない
 * - 記号の語: ==、===、!!、?.、:= のような、2文字以上の演算子
 */

export type TermKind = "ascii" | "cjk" | "symbol";

/** 1つの語と、その検索用トークン。 */
export interface Term {
  kind: TermKind;
  /** 元の表記（全角半角をそろえたあと）。 */
  raw: string;
  /** 検索用のトークン。複合語やカタカナ語は、全体と部品の両方が入る。 */
  tokens: string[];
}

/** 英数字の並び。「.」「::」「-」でつながった複合語（os.Root、std::views::transform、f-string）も1つとして拾う。 */
export const ASCII_RUN = /[A-Za-z0-9_]+(?:(?:\.|::|-)[A-Za-z0-9_]+)*/g;
/** ひらがな・カタカナ・漢字の並び。 */
const CJK_RUN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々]+/gu;
/** 2文字以上の演算子。 */
const SYMBOL_RUN = /[=!?<>&|:+\-*%^~@.]{2,}/g;
/** 演算子ではなく、区切りや省略として使われる並び（...、--、**、::）。 */
const PUNCTUATION_ONLY = /^[.\-*:]+$/;
const HIRAGANA = /^\p{Script=Hiragana}$/u;
const HAN = /^\p{Script=Han}$/u;

/** 全角半角をそろえ、記号を含む言語名を単語に置き換える。大文字小文字はここでは変えない。 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/c\+\+/gi, " cpp ")
    .replace(/c#/gi, " csharp ")
    .replace(/(?<![A-Za-z0-9_])\.net\b/gi, " dotnet ");
}

/** テキストを語の列にする。トークンが1つも作れない語（1文字の英字、ひらがなだけの並び）は含めない。 */
export function tokenizeTerms(text: string): Term[] {
  const normalized = normalizeText(text);
  const terms: Term[] = [];
  for (const match of normalized.matchAll(ASCII_RUN)) {
    const tokens = asciiTokens(match[0]);
    if (tokens.length > 0) terms.push({ kind: "ascii", raw: match[0], tokens });
  }
  for (const match of normalized.matchAll(CJK_RUN)) terms.push(...cjkTerms(match[0]));
  for (const match of normalized.matchAll(SYMBOL_RUN)) {
    if (!PUNCTUATION_ONLY.test(match[0])) terms.push({ kind: "symbol", raw: match[0], tokens: [match[0]] });
  }
  return terms;
}

/** テキストをトークンの列にする。出現回数を数えるため、重複は残す。 */
export function tokenize(text: string): string[] {
  return tokenizeTerms(text).flatMap((term) => term.tokens);
}

/**
 * 英単語の語尾をそろえる（複数形、-ing、-ed、-ly、語末の e）。
 * 辞書を使わない簡単な規則なので、できる形は単語として正しいとは限らない（value → valu）。
 * 文書と問いに同じ規則を当てるので、同じ語どうしは同じ形になる。
 */
export function stem(word: string): string {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return word;
  let stemmed = word;
  if (stemmed.endsWith("ies") && stemmed.length > 4) stemmed = `${stemmed.slice(0, -3)}y`;
  else if (stemmed.endsWith("sses")) stemmed = stemmed.slice(0, -2);
  else if (stemmed.endsWith("s") && !/(ss|us|is)$/.test(stemmed)) stemmed = stemmed.slice(0, -1);

  if (stemmed.endsWith("ly") && stemmed.length > 5) stemmed = stemmed.slice(0, -2);
  if (stemmed.endsWith("ing") && stemmed.length > 5) stemmed = stripSuffix(stemmed, 3);
  else if (stemmed.endsWith("ed") && stemmed.length > 4) stemmed = stripSuffix(stemmed, 2);
  if (stemmed.endsWith("e") && stemmed.length > 4) stemmed = stemmed.slice(0, -1);
  return stemmed;
}

/** 語尾を外す。残りに母音が無いとき（string → str）は外さない。重なった子音（running → runn）は1つにする。 */
function stripSuffix(word: string, length: number): string {
  const base = word.slice(0, -length);
  if (!/[aeiouy]/.test(base)) return word;
  return /([^aeioulsz])\1$/.test(base) ? base.slice(0, -1) : base;
}

function asciiTokens(run: string): string[] {
  const tokens: string[] = [];
  const parts = run.split(/\.|::|_|-/).filter((part) => part !== "");
  if (parts.length > 1) tokens.push(run.toLowerCase());
  for (const part of parts) {
    tokens.push(stem(part.toLowerCase()));
    // camelCase と PascalCase を分ける（groupBy → group, by / HTTPServer → http, server）
    const words = part.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
    if (words.length > 1) tokens.push(...words.map((word) => stem(word.toLowerCase())));
  }
  // 1文字のトークン（T、x、数字1桁）は手がかりにならないので捨てる
  return tokens.filter((token) => token.length >= 2);
}

type Script = "han" | "katakana" | "hiragana";

function scriptOf(char: string): Script {
  if (HIRAGANA.test(char)) return "hiragana";
  if (HAN.test(char) || char === "々") return "han";
  return "katakana"; // カタカナと長音「ー」
}

/**
 * 日本語の並びを、文字の種類（漢字・カタカナ・ひらがな）ごとに区切り、それぞれを1語にする。
 * - 漢字: 2文字組。1文字だけなら、その1文字（「書く」「書かない」「書き方」がどれも「書」で当たる）
 * - カタカナ: 2文字組と、語全体
 * - ひらがな: 使わない（助詞と活用がほとんどで、当たり外れの手がかりにならない）
 */
function cjkTerms(run: string): Term[] {
  const groups: { script: Script; chars: string[] }[] = [];
  for (const char of run) {
    const script = scriptOf(char);
    const last = groups[groups.length - 1];
    if (last && last.script === script) last.chars.push(char);
    else groups.push({ script, chars: [char] });
  }

  const terms: Term[] = [];
  for (const { script, chars } of groups) {
    if (script === "hiragana") continue;
    const tokens: string[] = [];
    if (chars.length >= 2) tokens.push(...bigrams(chars));
    else if (script === "han") tokens.push(chars[0] ?? "");
    // 語尾の長音の有無（サーバー / サーバ）で外れないよう、語全体のトークンは語尾の長音を外す
    if (script === "katakana" && chars.length >= 3) tokens.push(chars.join("").replace(/ー+$/, ""));
    if (tokens.length > 0) terms.push({ kind: "cjk", raw: chars.join(""), tokens });
  }
  return terms;
}

function bigrams(chars: string[]): string[] {
  const pairs: string[] = [];
  for (let index = 0; index < chars.length - 1; index += 1) pairs.push((chars[index] ?? "") + (chars[index + 1] ?? ""));
  return pairs;
}
