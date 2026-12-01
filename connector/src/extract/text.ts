/** 抽出で共通に使う、文字列の小さな道具。 */

/** ID に使う文字列を作る。日本語はそのまま残し、空白と区切りはハイフンにする。 */
export function slugify(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[\s/]+/g, "-")
    .replace(/[^\p{Letter}\p{Number}\-_.+#]/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** 見出し用に、最初の文（「。」まで）を取り出す。長すぎるときは切る。 */
export function firstSentence(text: string, maxLength = 48): string {
  const plain = text.replace(/`/g, "");
  const end = plain.indexOf("。");
  const sentence = end === -1 ? plain : plain.slice(0, end);
  return sentence.length > maxLength ? `${sentence.slice(0, maxLength)}…` : sentence;
}

/**
 * 1行目の字下げぶんを、全部の行から取り除く（関数の中から抜き出した節を読みやすくするため）。
 * 1行目より浅い行（関数を閉じる括弧など）は、持っている字下げだけを取り除く。
 */
export function dedent(lines: string[]): string[] {
  const indent = (lines[0] ?? "").match(/^[ \t]*/)?.[0].length ?? 0;
  return lines.map((line) => {
    const own = line.match(/^[ \t]*/)?.[0].length ?? 0;
    return line.slice(Math.min(indent, own));
  });
}

/** 末尾の空行を取り除く。 */
export function trimTrailingBlankLines(lines: string[]): string[] {
  let end = lines.length;
  while (end > 0 && (lines[end - 1] ?? "").trim() === "") end -= 1;
  return lines.slice(0, end);
}
