/**
 * languages/<言語>/README.md（早見表）から、言語の概要と文書を取り出す。
 * 書式が決まりから外れている行は problems に入れて返す（索引の作成を止めるため）。
 */
import type { Doc, LanguageId, LanguageInfo } from "../types.ts";
import { firstSentence, slugify } from "./text.ts";

export interface ReadmeExtraction {
  info: Omit<LanguageInfo, "counts">;
  docs: Doc[];
  problems: string[];
}

const TABLE_HEADER = ["項目", "書き方", "補足"];
const CHEATSHEET_HEADING = "要点";
const PITFALL_HEADING = "つまずきやすい点";
/** つまずきやすい点を探すときに使われそうな語。見出しがひらがな中心で検索に掛かりにくいため、タグで補う。 */
const PITFALL_TAGS = ["注意点", "落とし穴", "pitfall", "gotcha"];

export function extractReadme(language: LanguageId, markdown: string, sourcePath: string): ReadmeExtraction {
  const lines = markdown.split("\n");
  const problems: string[] = [];
  const docs: Doc[] = [];
  const at = (index: number): string => `${sourcePath}:${index + 1}`;

  let name = "";
  let version = "";
  let run = "";
  let runNote = "";
  let purpose = "";
  let heading = "";
  let tableRow = 0; // 見出し行を0として数える、表の中での行番号
  const ordinals = new Map<string, number>();

  const makeDoc = (partial: Pick<Doc, "id" | "kind" | "title" | "summary" | "syntax">, index: number): Doc => ({
    ...partial,
    language,
    usage: "",
    code: "",
    files: [],
    codeIsExcerpt: false,
    parentId: "",
    tags: partial.kind === "pitfall" ? PITFALL_TAGS : [],
    searchTerms: [],
    version,
    added: "",
    sourcePath,
    startLine: index + 1,
    endLine: index + 1,
    verification: null,
  });

  lines.forEach((line, index) => {
    const text = line.trim();
    if (text === "") return;

    if (text.startsWith("# ")) {
      name = text.slice(2).trim();
      return;
    }
    if (text.startsWith("## ")) {
      heading = text.slice(3).trim();
      tableRow = 0;
      return;
    }

    if (heading === "") {
      // 冒頭の概要。「- 対象: … / 実行: `コマンド`」と「- 用途: …」の2行
      const target = text.match(/^- 対象:\s*(.+?)\s*\/\s*実行:\s*(.+)$/);
      const use = text.match(/^- 用途:\s*(.+)$/);
      if (target) {
        version = target[1] ?? "";
        const command = (target[2] ?? "").match(/^`([^`]+)`\s*(.*)$/);
        run = command?.[1] ?? "";
        runNote = (command?.[2] ?? "").replace(/^[（(]/, "").replace(/[）)]$/, "");
        if (run === "") problems.push(`${at(index)} 実行コマンドは \`…\` で囲んで書きます`);
      } else if (use) {
        purpose = use[1] ?? "";
      } else {
        problems.push(`${at(index)} 冒頭には「- 対象: … / 実行: \`…\`」と「- 用途: …」だけを書きます`);
      }
      return;
    }

    if (heading === CHEATSHEET_HEADING) {
      if (!text.startsWith("|")) {
        problems.push(`${at(index)} 「${CHEATSHEET_HEADING}」の節は表だけにします`);
        return;
      }
      const cells = splitTableRow(text);
      if (tableRow === 0) {
        if (cells.join("|") !== TABLE_HEADER.join("|")) {
          problems.push(`${at(index)} 表の見出しは「| ${TABLE_HEADER.join(" | ")} |」にします`);
        }
      } else if (tableRow >= 2) {
        const [item, syntax, note] = cells;
        if (cells.length !== 3 || !item || !syntax || !note) {
          problems.push(`${at(index)} 表の行は3列（項目・書き方・補足）で、空の列を作りません`);
        } else {
          const title = item.replace(/`/g, "");
          docs.push(makeDoc({ id: `${language}/cheatsheet/${slugify(title)}`, kind: "cheatsheet", title, summary: note, syntax }, index));
        }
      }
      tableRow += 1;
      return;
    }

    // それ以外の節は箇条書き。1項目を1文書にする
    if (!text.startsWith("- ")) {
      problems.push(`${at(index)} 「${heading}」の節は「- 」で始まる箇条書きにします`);
      return;
    }
    const body = text.slice(2).trim();
    const kind = heading === PITFALL_HEADING ? "pitfall" : "note";
    const ordinal = (ordinals.get(kind) ?? 0) + 1;
    ordinals.set(kind, ordinal);
    const title = kind === "pitfall" ? firstSentence(body) : `${heading}: ${firstSentence(body)}`;
    docs.push(makeDoc({ id: `${language}/${kind}/${ordinal}`, kind, title, summary: body, syntax: "" }, index));
  });

  if (name === "") problems.push(`${sourcePath} 1行目に「# 言語名」が必要です`);
  if (version === "") problems.push(`${sourcePath} 冒頭に「- 対象: … / 実行: \`…\`」が必要です`);
  if (purpose === "") problems.push(`${sourcePath} 冒頭に「- 用途: …」が必要です`);
  if (!docs.some((doc) => doc.kind === "cheatsheet")) problems.push(`${sourcePath} 「## ${CHEATSHEET_HEADING}」の表が必要です`);

  return { info: { id: language, name, version, purpose, run, runNote }, docs, problems };
}

/** 表の1行を列に分ける。「\|」は列の区切りではなく、文字としての「|」。 */
function splitTableRow(row: string): string[] {
  const inner = row.replace(/^\|/, "").replace(/\|$/, "");
  return inner.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}
