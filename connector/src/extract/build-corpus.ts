/**
 * リポジトリ全体から蔵書（Corpus）を組み立てる。
 * 書式の崩れ、未検証のコード、ID の重複は problems に入れて返す。1件でもあれば索引は作らない。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readLedger, sha256Hex, type Ledger } from "../ledger.ts";
import { DOC_KINDS, isLanguageId, LANGUAGE_IDS } from "../types.ts";
import type { Corpus, Doc, DocKind, LanguageId, LanguageInfo, Verification } from "../types.ts";
import { extractBasics } from "./basics.ts";
import { extractReadme } from "./readme.ts";
import { extractSnippet } from "./snippet.ts";

/** 言語ごとの「探すときの言葉」のファイル名。languages/<言語>/ に置く。無くてもよい。 */
const SEARCH_TERMS_FILE = "search-terms.json";

/** 文書1件に必要な「探すときの言葉」の数（基本サンプルのファイル全体は除く）。 */
const MIN_SEARCH_TERMS = 5;

/** 言語ごとの、スニペットに使える拡張子。scripts/verify.sh は拡張子で実行方法を決めるので、言語と合わないものは載せない。 */
const SNIPPET_EXTENSIONS: Record<LanguageId, readonly string[]> = {
  python: ["py"],
  javascript: ["js", "mjs"],
  typescript: ["ts"],
  go: ["go"],
  rust: ["rs"],
  java: ["java"],
  sql: ["sql"],
  bash: ["sh"],
  cpp: ["cpp"],
  csharp: ["cs"],
  kotlin: ["kt"],
};

export interface BuildResult {
  corpus: Corpus;
  problems: string[];
}

export function buildCorpus(repoRoot: string): BuildResult {
  const problems: string[] = [];
  const docs: Doc[] = [];
  const infos: Omit<LanguageInfo, "counts">[] = [];
  const ledger = readLedger(repoRoot);

  // 新しい言語のフォルダーを足しただけでは載らない。黙って無視せず、直す場所を知らせる
  const languagesRoot = join(repoRoot, "languages");
  for (const entry of existsSync(languagesRoot) ? readdirSync(languagesRoot) : []) {
    if (statSync(join(languagesRoot, entry)).isDirectory() && !isLanguageId(entry)) {
      problems.push(`languages/${entry}/ は、コネクタがまだ知らない言語です。connector/src/types.ts の LANGUAGE_IDS、src/search/query.ts の言語名、src/render/labels.ts の FENCE に足してください`);
    }
  }

  for (const language of LANGUAGE_IDS) {
    const directory = `languages/${language}`;
    const readmePath = `${directory}/README.md`;
    if (!existsSync(join(repoRoot, readmePath))) {
      problems.push(`${readmePath} がありません`);
      continue;
    }
    const readme = extractReadme(language, readFileSync(join(repoRoot, readmePath), "utf8"), readmePath);
    problems.push(...readme.problems);
    docs.push(...readme.docs);
    infos.push(readme.info);

    const basicsFile = readdirSync(join(repoRoot, directory)).find((file) => /^basics\.[a-z0-9]+$/i.test(file));
    if (!basicsFile) {
      problems.push(`${directory}/ に basics.<拡張子> がありません`);
      continue;
    }
    const basicsPath = `${directory}/${basicsFile}`;
    const verification = verify(repoRoot, basicsPath, ledger, problems);
    if (!verification) continue;
    const basics = extractBasics({
      language,
      languageName: readme.info.name,
      version: readme.info.version,
      run: readme.info.run,
      runNote: readme.info.runNote,
      source: readFileSync(join(repoRoot, basicsPath), "utf8"),
      sourcePath: basicsPath,
      verification,
    });
    problems.push(...basics.problems);
    docs.push(...basics.docs);
  }

  const snippetsRoot = join(repoRoot, "snippets");
  const snippetDirectories = existsSync(snippetsRoot)
    ? readdirSync(snippetsRoot).filter((entry) => statSync(join(snippetsRoot, entry)).isDirectory())
    : [];
  for (const directory of snippetDirectories.sort()) {
    if (!isLanguageId(directory)) {
      problems.push(`snippets/${directory}/ は知らない言語です。フォルダー名は languages/ と同じ名前にします`);
      continue;
    }
    for (const file of readdirSync(join(snippetsRoot, directory)).sort()) {
      if (file.endsWith(".md")) continue;
      const snippetPath = `snippets/${directory}/${file}`;
      const extension = file.includes(".") ? file.slice(file.lastIndexOf(".") + 1) : "";
      if (!SNIPPET_EXTENSIONS[directory].includes(extension)) {
        problems.push(`${snippetPath} の拡張子は、${directory} のスニペットに使えません（使えるのは ${SNIPPET_EXTENSIONS[directory].join("、")}）`);
        continue;
      }
      const verification = verify(repoRoot, snippetPath, ledger, problems);
      if (!verification) continue;
      const snippet = extractSnippet({
        language: directory,
        name: file.replace(/\.[^.]+$/, ""),
        source: readFileSync(join(repoRoot, snippetPath), "utf8"),
        sourcePath: snippetPath,
        verification,
      });
      problems.push(...snippet.problems);
      if (snippet.doc) docs.push(snippet.doc);
    }
  }

  const seen = new Set<string>();
  for (const doc of docs) {
    if (seen.has(doc.id)) problems.push(`ID が重複しています: ${doc.id}（${doc.sourcePath}:${doc.startLine}）`);
    seen.add(doc.id);
  }

  for (const language of LANGUAGE_IDS) {
    const termsPath = `languages/${language}/${SEARCH_TERMS_FILE}`;
    if (!existsSync(join(repoRoot, termsPath))) continue;
    attachSearchTerms(readFileSync(join(repoRoot, termsPath), "utf8"), termsPath, language, docs, problems);
  }
  for (const doc of docs) {
    const isWholeFile = doc.kind === "basics" && !doc.codeIsExcerpt;
    if (!isWholeFile && doc.searchTerms.length < MIN_SEARCH_TERMS) {
      problems.push(`${doc.id} の「探すときの言葉」が足りません。languages/${doc.language}/${SEARCH_TERMS_FILE} に ${MIN_SEARCH_TERMS} 個以上書いてください`);
    }
  }

  docs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const languages = infos.map((info) => ({ ...info, counts: countByKind(docs.filter((doc) => doc.language === info.id)) }));
  return { corpus: { schemaVersion: 1, languages, docs }, problems };
}

/**
 * 探すときの言葉（search-terms.json）を文書に付ける。形は { "文書の ID": ["言葉", …] }。
 * ID が実在しない、別の言語を指している、言葉が空、は problems に入れる（文書の名前を変えたときに気づけるように）。
 */
function attachSearchTerms(json: string, path: string, language: string, docs: Doc[], problems: string[]): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    problems.push(`${path} が JSON として読めません`);
    return;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    problems.push(`${path} は { "文書の ID": ["言葉", …] } の形にします`);
    return;
  }
  const byId = new Map(docs.map((doc) => [doc.id, doc]));
  for (const [id, terms] of Object.entries(parsed)) {
    const doc = byId.get(id);
    if (!doc || doc.language !== language) {
      problems.push(`${path} の「${id}」に当たる文書が、この言語にありません`);
      continue;
    }
    if (!Array.isArray(terms) || terms.length === 0 || !terms.every((term) => typeof term === "string" && term.trim() !== "")) {
      problems.push(`${path} の「${id}」は、空でない文字列の配列にします`);
      continue;
    }
    doc.searchTerms = terms.map((term: string) => term.trim());
  }
}

/** 今のファイル内容が検証台帳の記録と一致するか確かめる。一致しなければ problems に入れて null を返す。 */
function verify(repoRoot: string, path: string, ledger: Ledger, problems: string[]): Verification | null {
  const entry = ledger.files[path];
  if (!entry) {
    problems.push(`${path} は未検証です。bash scripts/verify.sh を実行してください`);
    return null;
  }
  if (entry.sha256 !== sha256Hex(readFileSync(join(repoRoot, path)))) {
    problems.push(`${path} は検証したあとに変更されています。bash scripts/verify.sh を実行してください`);
    return null;
  }
  return entry;
}

function countByKind(docs: Doc[]): Record<DocKind, number> {
  const counts = Object.fromEntries(DOC_KINDS.map((kind) => [kind, 0])) as Record<DocKind, number>;
  for (const doc of docs) counts[doc.kind] += 1;
  return counts;
}
