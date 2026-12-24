import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { extractBasics } from "../src/extract/basics.ts";
import { buildCorpus } from "../src/extract/build-corpus.ts";
import { extractReadme } from "../src/extract/readme.ts";
import { extractSnippet } from "../src/extract/snippet.ts";
import { hashDirectory, LEDGER_PATH, serializeLedger, sha256Hex, type Ledger } from "../src/ledger.ts";
import { LANGUAGE_IDS, SUBJECT_IDS } from "../src/types.ts";

const VERIFICATION = { sha256: "x", verifiedAt: "2026-12-01", toolchain: "test" };

const README = `# Go

- 対象: Go 1.24 / 実行: \`go run basics.go\`
- 用途: Web API、CLI ツール

## 要点
| 項目 | 書き方 | 補足 |
|---|---|---|
| ユニオン型 | \`string \\| number\` | 「どれか」を表す |
| マップ | \`v, ok := m[k]\` | \`ok\` で存在確認 |

## つまずきやすい点
- 未使用の変数はコンパイルエラー。import も同じ。

## 最新の流れ
- 整形は \`gofmt\` が唯一の正解。
`;

test("早見表: 概要、表の行、箇条書きを取り出す", () => {
  const { info, docs, problems } = extractReadme("go", README, "languages/go/README.md");
  assert.deepEqual(problems, []);
  assert.deepEqual(info, { id: "go", name: "Go", version: "Go 1.24", purpose: "Web API、CLI ツール", run: "go run basics.go", runNote: "" });
  assert.deepEqual(docs.map((doc) => doc.id), ["go/cheatsheet/ユニオン型", "go/cheatsheet/マップ", "go/pitfall/1", "go/note/1"]);
  const union = docs[0];
  assert.equal(union?.syntax, "`string | number`", "\\| は列の区切りではなく文字として扱う");
  assert.equal(union?.summary, "「どれか」を表す");
  assert.equal(union?.startLine, 9);
  assert.equal(docs[2]?.title, "未使用の変数はコンパイルエラー");
  assert.equal(docs[3]?.title, "最新の流れ: 整形は gofmt が唯一の正解");
  assert.ok(docs.every((doc) => doc.code === "" && doc.verification === null), "説明文は検証の対象外");
});

test("早見表: 決まりから外れた書式は problems に入る", () => {
  const broken = README.replace("| 項目 | 書き方 | 補足 |", "| 名前 | 例 | 説明 |").replace("- 未使用の変数", "未使用の変数");
  const { problems } = extractReadme("go", broken, "languages/go/README.md");
  assert.equal(problems.length, 2);
  assert.match(problems[0] ?? "", /README\.md:7 表の見出し/);
  assert.match(problems[1] ?? "", /README\.md:13 .*箇条書き/);
});

test("基本サンプル: ファイル全体と、番号つきの節に分ける", () => {
  const source = ["// Go basics", "package main", "", "// 1. Struct", "type Item struct{}", "", "func main() {", "\t// 2. Loop", "\tfor {", "\t}", "}", ""].join("\n");
  const { docs, problems } = extractBasics({ language: "go", languageName: "Go", version: "Go 1.24", run: "go run basics.go", runNote: "補足", source, sourcePath: "languages/go/basics.go", verification: VERIFICATION });
  assert.deepEqual(problems, []);
  assert.deepEqual(docs.map((doc) => doc.id), ["go/basics", "go/basics/1", "go/basics/2"]);
  assert.equal(docs[0]?.codeIsExcerpt, false);
  assert.match(docs[0]?.summary ?? "", /実行: `go run basics\.go`（補足）$/);
  assert.equal(docs[1]?.code, "// 1. Struct\ntype Item struct{}\n\nfunc main() {");
  assert.equal(docs[2]?.code, "// 2. Loop\nfor {\n}\n}", "節の字下げを外す。関数を閉じる括弧は行頭のまま");
  assert.equal(docs[2]?.parentId, "go/basics");
  assert.deepEqual([docs[2]?.startLine, docs[2]?.endLine], [8, 11]);
  assert.ok(docs.every((doc) => doc.verification === VERIFICATION));
});

test("基本サンプル: 関数の中の節は字下げを外す", () => {
  const source = ["def main():", "    # 1. Loop", "    for n in nums:", "        total += n", "", "    # 2. End", "    print('OK')"].join("\n");
  const { docs } = extractBasics({ language: "python", languageName: "Python", version: "3.13", run: "", runNote: "", source, sourcePath: "languages/python/basics.py", verification: VERIFICATION });
  assert.equal(docs[1]?.code, "# 1. Loop\nfor n in nums:\n    total += n");
});

test("基本サンプル: 節の番号が飛んでいる、節が無い、は problems に入る", () => {
  const input = { language: "go" as const, languageName: "Go", version: "", run: "", runNote: "", sourcePath: "languages/go/basics.go", verification: VERIFICATION };
  assert.match(extractBasics({ ...input, source: "// 1. A\n// 3. B\n" }).problems[0] ?? "", /basics\.go:2 節の番号/);
  assert.match(extractBasics({ ...input, source: "package main\n" }).problems[0] ?? "", /節が1つもありません/);
});

test("スニペット: コメントの書き方が違っても先頭の情報を読む", () => {
  const body = ["title: リトライ", "tags: retry, network", "version: Python 3.12+", "added: 2026-11-28", "用途: 再試行する。", "使い方: @retry を付ける。"];
  const variants = {
    slash: [...body.map((line) => `// ${line}`), "package main"].join("\n"),
    hash: ["#!/usr/bin/env bash", ...body.map((line) => `# ${line}`), "echo OK"].join("\n"),
    docstring: [`"""${body[0]}`, ...body.slice(1, 5), `${body[5]}"""`, "import time"].join("\n"),
  };
  for (const [name, source] of Object.entries(variants)) {
    const { doc, problems } = extractSnippet({ language: "python", name: "retry", source, sourcePath: "snippets/python/retry.py", verification: VERIFICATION });
    assert.deepEqual(problems, [], name);
    assert.equal(doc?.id, "python/snippet/retry", name);
    assert.equal(doc?.title, "リトライ", name);
    assert.deepEqual(doc?.tags, ["retry", "network"], name);
    assert.equal(doc?.usage, "@retry を付ける。", name);
    assert.equal(doc?.code, source, name);
  }
});

test("スニペット: 必須の情報が欠けている、日付の形が違う、は problems に入る", () => {
  const source = "// title: X\n// tags: a\n// version: Go 1.24+\n// added: 2026/12/01\n// 用途: 何か\npackage main\n";
  const { doc, problems } = extractSnippet({ language: "go", name: "Bad_Name", source, sourcePath: "snippets/go/Bad_Name.go", verification: VERIFICATION });
  assert.equal(doc, null);
  assert.equal(problems.length, 3);
  assert.match(problems.join("\n"), /使い方/);
  assert.match(problems.join("\n"), /YYYY-MM-DD/);
  assert.match(problems.join("\n"), /英小文字/);
});

/** 11言語ぶんの最小のリポジトリを一時フォルダーに作る。 */
function makeFixtureRepo(): { root: string; ledger: Ledger } {
  const root = mkdtempSync(join(tmpdir(), "codelibrary-fixture-"));
  const ledger: Ledger = { schemaVersion: 1, files: {} };
  const write = (path: string, content: string, record: boolean): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
    if (record) ledger.files[path] = { sha256: sha256Hex(content), verifiedAt: "2026-12-01", toolchain: "test" };
  };
  for (const language of LANGUAGE_IDS) {
    write(`languages/${language}/README.md`, README.replace("# Go", `# ${language}`), false);
    write(`languages/${language}/basics.txt`, "// 1. Section\nOK\n", true);
  }
  write("snippets/go/sample.go", "// title: T\n// tags: a\n// version: V\n// added: 2026-12-01\n// 用途: U\n// 使い方: H\n", true);
  for (const language of LANGUAGE_IDS) {
    const ids = ["cheatsheet/ユニオン型", "cheatsheet/マップ", "pitfall/1", "note/1", "basics/1", ...(language === "go" ? ["snippet/sample"] : [])];
    write(`languages/${language}/search-terms.json`, JSON.stringify(Object.fromEntries(ids.map((id) => [`${language}/${id}`, ["言葉1", "言葉2", "言葉3", "言葉4", "言葉5"]]))), false);
  }
  write("snippets/README.md", "# snippets\n", false);
  mkdirSync(join(root, "connector"), { recursive: true });
  writeFileSync(join(root, LEDGER_PATH), serializeLedger(ledger));
  return { root, ledger };
}

test("蔵書: 検証台帳と一致するコードだけが載る", () => {
  const { root, ledger } = makeFixtureRepo();
  try {
    const ok = buildCorpus(root);
    assert.deepEqual(ok.problems, []);
    assert.equal(ok.corpus.languages.length, LANGUAGE_IDS.length);
    assert.equal(ok.corpus.docs.filter((doc) => doc.kind === "snippet").length, 1);
    assert.deepEqual(ok.corpus.languages.find((info) => info.id === "go")?.counts, { cheatsheet: 2, pitfall: 1, note: 1, basics: 2, snippet: 1, framework: 0 });

    // 検証のあとで内容を変えると、索引は作れない
    writeFileSync(join(root, "snippets/go/sample.go"), "// changed\n");
    assert.match(buildCorpus(root).problems.join("\n"), /snippets\/go\/sample\.go は検証したあとに変更されています/);

    // 探すときの言葉が、実在しない文書を指していても、足りなくても、索引は作れない
    writeFileSync(join(root, "languages/sql/search-terms.json"), JSON.stringify({ "sql/cheatsheet/無い文書": ["言葉"], "sql/pitfall/1": ["言葉1"] }));
    const termProblems = buildCorpus(root).problems.join("\n");
    assert.match(termProblems, /search-terms\.json の「sql\/cheatsheet\/無い文書」に当たる文書が、この言語にありません/);
    assert.match(termProblems, /sql\/pitfall\/1 の「探すときの言葉」が足りません/);

    // 台帳に記録が無いファイルも、索引は作れない
    delete ledger.files["languages/rust/basics.txt"];
    writeFileSync(join(root, LEDGER_PATH), serializeLedger(ledger));
    assert.match(buildCorpus(root).problems.join("\n"), /languages\/rust\/basics\.txt は未検証です/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("蔵書: フレームワークの例は、検証済みのディレクトリ一式で1件になる", () => {
  const { root, ledger } = makeFixtureRepo();
  try {
    const sourcePath = "frameworks/tailwindcss/sample";
    const directory = join(root, sourcePath);
    mkdirSync(join(directory, "src"), { recursive: true });
    mkdirSync(join(directory, "node_modules"), { recursive: true });
    writeFileSync(join(directory, "node_modules/ignored.js"), "x");
    writeFileSync(join(directory, "package-lock.json"), "{}\n");
    writeFileSync(join(directory, "src/input.css"), "@theme {}\n");
    writeFileSync(join(directory, "verify.mjs"), "// title: T\n// tags: a\n// version: V\n// added: 2026-12-01\n// 用途: U\n// 使い方: H\n");
    writeFileSync(join(root, "frameworks/tailwindcss/search-terms.json"), JSON.stringify({ "tailwindcss/framework/sample": ["1", "2", "3", "4", "5"] }));
    assert.match(buildCorpus(root).problems.join("\n"), /sample は未検証です。bash scripts\/verify\.sh --frameworks/);

    ledger.files[sourcePath] = { sha256: hashDirectory(directory), verifiedAt: "2026-12-01", toolchain: "test" };
    writeFileSync(join(root, LEDGER_PATH), serializeLedger(ledger));
    const { corpus, problems } = buildCorpus(root);
    assert.deepEqual(problems, []);
    const doc = corpus.docs.find((item) => item.kind === "framework");
    assert.equal(doc?.id, "tailwindcss/framework/sample");
    assert.deepEqual(doc?.files.map((file) => file.path), ["src/input.css", "verify.mjs"], "依存とロックファイルは載せない");
    assert.equal(corpus.languages.find((info) => info.id === "tailwindcss")?.counts.framework, 1);

    // 一式のどのファイルを変えても、確かめ直すまで載らない
    writeFileSync(join(directory, "src/input.css"), "@theme { --color-a: red; }\n");
    assert.match(buildCorpus(root).problems.join("\n"), /sample は検証したあとに変更されています/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("蔵書: 実際のリポジトリから問題なく作れ、コードはすべて検証の記録を持つ", () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const { corpus, problems } = buildCorpus(repoRoot);
  assert.deepEqual(problems, []);
  assert.equal(corpus.languages.length, SUBJECT_IDS.length);
  const withCode = corpus.docs.filter((doc) => doc.code !== "");
  assert.ok(withCode.length >= LANGUAGE_IDS.length * 5, "基本サンプルの節が取り出せている");
  for (const doc of withCode) {
    assert.match(doc.verification?.sha256 ?? "", /^[0-9a-f]{64}$/, doc.id);
    assert.match(doc.verification?.verifiedAt ?? "", /^\d{4}-\d{2}-\d{2}$/, doc.id);
  }
  for (const doc of corpus.docs.filter((item) => item.code === "")) assert.equal(doc.verification, null, doc.id);
  assert.equal(new Set(corpus.docs.map((doc) => doc.id)).size, corpus.docs.length, "ID は重複しない");
});
