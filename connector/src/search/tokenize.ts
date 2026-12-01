/**
 * 検索用のトークン化。文書と問いの両方に同じ処理を当てる。
 * - 英数字: 単語に分け、os.Root / groupBy / make_unique のような複合語は「全体」と「部品」の両方を出す
 * - 日本語: 文字の種類ごとに区切り、文字2つ組（bigram）に分ける。辞書が要らず、表記の一部が合えば当たる
 */

/** 英数字の並び。「.」「::」でつながった複合語（os.Root、std::views::transform）も1つとして拾う。 */
export const ASCII_RUN = /[A-Za-z0-9_]+(?:(?:\.|::)[A-Za-z0-9_]+)*/g;
/** ひらがな・カタカナ・漢字の並び。 */
const CJK_RUN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々]+/gu;
const HIRAGANA = /^\p{Script=Hiragana}$/u;
const HAN = /^\p{Script=Han}$/u;

/** 全角半角をそろえ、記号を含む言語名を単語に置き換える。大文字小文字はここでは変えない。 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/c\+\+/gi, " cpp ")
    .replace(/c#/gi, " csharp ")
    .replace(/\.net\b/gi, " dotnet ");
}

/** テキストをトークンの列にする。出現回数を数えるため、重複は残す。 */
export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  const tokens: string[] = [];
  for (const match of normalized.matchAll(ASCII_RUN)) tokens.push(...asciiTokens(match[0]));
  for (const match of normalized.matchAll(CJK_RUN)) tokens.push(...cjkTokens(match[0]));
  return tokens;
}

function asciiTokens(run: string): string[] {
  const tokens: string[] = [];
  const parts = run.split(/\.|::|_/).filter((part) => part !== "");
  if (parts.length > 1) tokens.push(run.toLowerCase());
  for (const part of parts) {
    tokens.push(part.toLowerCase());
    // camelCase と PascalCase を分ける（groupBy → group, by / HTTPServer → http, server）
    const words = part.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
    if (words.length > 1) tokens.push(...words.map((word) => word.toLowerCase()));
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
 * 日本語の並びを、文字の種類（漢字・カタカナ・ひらがな）ごとに区切ってからトークンにする。
 * - 漢字: 2文字組。1文字だけなら、その1文字（「書く」「書かない」「書き方」がどれも「書」で当たる）
 * - カタカナ: 2文字組と、語全体
 * - ひらがな: 使わない（助詞と活用がほとんどで、当たり外れの手がかりにならない）
 */
function cjkTokens(run: string): string[] {
  const groups: { script: Script; chars: string[] }[] = [];
  for (const char of run) {
    const script = scriptOf(char);
    const last = groups[groups.length - 1];
    if (last && last.script === script) last.chars.push(char);
    else groups.push({ script, chars: [char] });
  }

  const tokens: string[] = [];
  for (const { script, chars } of groups) {
    if (script === "hiragana") continue;
    if (chars.length >= 2) tokens.push(...bigrams(chars));
    else if (script === "han") tokens.push(chars[0] ?? "");
    // 語尾の長音の有無（サーバー / サーバ）で外れないよう、語全体のトークンは語尾の長音を外す
    if (script === "katakana" && chars.length >= 3) tokens.push(chars.join("").replace(/ー+$/, ""));
  }
  return tokens;
}

function bigrams(chars: string[]): string[] {
  const pairs: string[] = [];
  for (let index = 0; index < chars.length - 1; index += 1) pairs.push((chars[index] ?? "") + (chars[index + 1] ?? ""));
  return pairs;
}
