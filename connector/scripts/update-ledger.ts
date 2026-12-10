/**
 * 用途: scripts/verify.sh の結果を検証台帳（connector/verified.json）に反映する。
 * 使い方: node connector/scripts/update-ledger.ts <結果の TSV>
 *   TSV の1行は「PASS|FAIL|SKIP <タブ> ファイルの相対パス <タブ> 実行に使ったコマンド」。
 *   verify.sh が自動で呼ぶ。手で呼ぶ必要はない。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findStaleEntries, LEDGER_PATH, readLedger, serializeLedger, sha256Hex } from "../src/ledger.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** コマンド名から、版を表示させる引数を引く。 */
const VERSION_ARGS: Record<string, string[]> = {
  go: ["version"],
  java: ["-version"],
  kotlinc: ["-version"],
};

const versionCache = new Map<string, string>();

/** 処理系の版を1行で返す。取れなければコマンド名だけを返す。 */
function toolchainOf(command: string): string {
  const cached = versionCache.get(command);
  if (cached !== undefined) return cached;
  const name = basename(command);
  let version = name;
  try {
    if (name === "npx") {
      // TypeScript のサンプルは verify.sh が typescript@6 を指定してコンパイルし、node で実行する
      version = `typescript@6 / node ${execFileSync("node", ["--version"], { encoding: "utf8" }).trim()}`;
    } else {
      const args = VERSION_ARGS[name] ?? ["--version"];
      // java と kotlinc は版を標準エラーに出すので、両方を1つにまとめて読む
      const output = execFileSync("bash", ["-c", '"$0" "$@" 2>&1', command, ...args], { encoding: "utf8" });
      const line = output
        .split("\n")
        .map((text) => text.trim())
        .find((text) => text !== "" && !text.startsWith("Picked up"));
      if (line) {
        const text = line.replace(/^info:\s*/, "");
        // 版の数字だけを出す処理系（dotnet など）は、コマンド名を前に付ける
        version = /^\d/.test(text) ? `${name} ${text}` : text;
      }
    }
  } catch {
    // 版が取れなくても台帳の更新は続ける
  }
  versionCache.set(command, version);
  return version;
}

function todayInJst(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
}

function main(): void {
  const resultsPath = process.argv[2];
  if (!resultsPath) {
    console.error("使い方: node connector/scripts/update-ledger.ts <結果の TSV>");
    process.exit(2);
  }

  const ledger = readLedger(repoRoot);
  const before = serializeLedger(ledger);
  let added = 0;
  let removed = 0;
  // 今回の実行で版が取れたファイルの、今の処理系の版（鮮度の判定に使う）
  const currentToolchains = new Map<string, string>();

  for (const line of readFileSync(resultsPath, "utf8").split("\n")) {
    if (line.trim() === "") continue;
    const [status, file, command] = line.split("\t");
    if (!status || !file || !command) continue;
    const absolute = join(repoRoot, file);
    if (!existsSync(absolute)) continue;
    const sha256 = sha256Hex(readFileSync(absolute));
    const recorded = ledger.files[file];

    if (status === "PASS") {
      const toolchain = toolchainOf(command);
      // 版が取れなかったときは、コマンド名だけが返るので比べない
      if (toolchain !== basename(command)) currentToolchains.set(file, toolchain);
      if (recorded?.sha256 === sha256) continue; // 内容が同じなら、最初に確かめた記録を残す
      ledger.files[file] = { sha256, verifiedAt: todayInJst(), toolchain };
      added += 1;
    } else if (status === "FAIL" && recorded) {
      if (recorded.sha256 === sha256) {
        console.error(`注意  ${file} は台帳の記録と同じ内容ですが、この環境では失敗しました（処理系の版の違いの可能性）。`);
      } else {
        delete ledger.files[file];
        removed += 1;
      }
    }
  }

  // 消されたファイルの記録は残さない
  for (const file of Object.keys(ledger.files)) {
    if (!existsSync(join(repoRoot, file))) {
      delete ledger.files[file];
      removed += 1;
    }
  }

  const after = serializeLedger(ledger);
  if (after !== before) writeFileSync(join(repoRoot, LEDGER_PATH), after);
  const total = Object.keys(ledger.files).length;
  console.log(`台帳  ${LEDGER_PATH}: 記録 ${total} 件（新規・更新 ${added}、削除 ${removed}）`);

  // 鮮度切れ: 処理系の版が上がった、または確かめてから日数が経ったファイルを、古い順に出す
  const stale = findStaleEntries(ledger, todayInJst(), currentToolchains);
  if (stale.length > 0) {
    console.log("鮮度切れ  次のファイルは再検証してください（確かめた日の古い順）:");
    for (const entry of stale) {
      const version =
        entry.currentToolchain === null
          ? ""
          : `、処理系の版が変わりました（${entry.recordedToolchain} → ${entry.currentToolchain}）`;
      console.log(`  ${entry.path}: ${entry.verifiedAt} に確認（${entry.ageDays} 日前）${version}`);
    }
  }
}

main();
