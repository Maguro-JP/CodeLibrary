/**
 * 用途: リポジトリの内容から索引（src/generated/corpus.json）を作る。
 * 使い方: npm run index
 *   書式の崩れや未検証のコードが1件でもあれば、内容を表示して終了コード 1 で止まる。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "./extract/build-corpus.ts";
import { DOC_KINDS } from "./types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const outputPath = join(here, "generated", "corpus.json");

const { corpus, problems } = buildCorpus(repoRoot);
if (problems.length > 0) {
  console.error(`索引を作れません。直す所が ${problems.length} 件あります:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(corpus)}\n`);

const byKind = DOC_KINDS.map((kind) => `${kind} ${corpus.docs.filter((doc) => doc.kind === kind).length}`).join(" / ");
const verified = corpus.docs.filter((doc) => doc.code !== "").length;
console.log(`索引: ${corpus.docs.length} 件（${byKind}）、言語とフレームワーク ${corpus.languages.length} 種、実行して確かめたコード ${verified} 件`);
