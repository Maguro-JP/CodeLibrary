/**
 * リポジトリ全体から蔵書（Corpus）を組み立てる。
 * 書式の崩れ、未検証のコード、ID の重複は problems に入れて返す。1件でもあれば索引は作らない。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readLedger, sha256Hex, type Ledger } from "../ledger.ts";
import { DOC_KINDS, isLanguageId, LANGUAGE_IDS } from "../types.ts";
import type { Corpus, Doc, DocKind, LanguageInfo, Verification } from "../types.ts";
import { extractBasics } from "./basics.ts";
import { extractReadme } from "./readme.ts";
import { extractSnippet } from "./snippet.ts";

export interface BuildResult {
  corpus: Corpus;
  problems: string[];
}

export function buildCorpus(repoRoot: string): BuildResult {
  const problems: string[] = [];
  const docs: Doc[] = [];
  const infos: Omit<LanguageInfo, "counts">[] = [];
  const ledger = readLedger(repoRoot);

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

  docs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const languages = infos.map((info) => ({ ...info, counts: countByKind(docs.filter((doc) => doc.language === info.id)) }));
  return { corpus: { schemaVersion: 1, languages, docs }, problems };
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
