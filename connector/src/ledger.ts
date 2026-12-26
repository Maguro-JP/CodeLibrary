/**
 * 検証台帳（connector/verified.json）の読み書き。
 * 台帳は「どのファイルの、どの内容を、いつ、どの処理系で実行して確かめたか」の記録。
 * 索引は、今の内容のハッシュが台帳と一致するコードだけを載せる。
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Verification } from "./types.ts";

export interface Ledger {
  schemaVersion: 1;
  /** キーはリポジトリのルートからの相対パス。 */
  files: Record<string, Verification>;
}

/** リポジトリのルートからの相対パス。 */
export const LEDGER_PATH = "connector/verified.json";

export function sha256Hex(content: Buffer | string): string {
  return createHash("sha256").update(content).digest("hex");
}

/** ディレクトリ単位の記録で、中身に数えないもの（依存とビルドの出力、ビルドが書き出す型の定義。手元ごとに違うため） */
export const DIRECTORY_HASH_IGNORED = new Set(["node_modules", "dist", ".next", ".turbo", "next-env.d.ts"]);

/**
 * ディレクトリの中身を1つのハッシュにする。フレームワークの例は複数のファイルで1つなので、台帳にはディレクトリ単位で記録する。
 * 相対パスの順に「パスとファイルのハッシュ」を並べてハッシュするので、名前の変更・追加・削除でも値が変わる。
 */
export function hashDirectory(directory: string): string {
  return sha256Hex(listDirectoryFiles(directory).map((path) => `${path}\t${sha256Hex(readFileSync(join(directory, path)))}`).join("\n"));
}

/** ディレクトリの中のファイルを、相対パスの順に並べる（DIRECTORY_HASH_IGNORED は除く）。 */
export function listDirectoryFiles(directory: string): string[] {
  const paths: string[] = [];
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(directory, relative)).sort()) {
      if (DIRECTORY_HASH_IGNORED.has(name)) continue;
      const child = relative === "" ? name : `${relative}/${name}`;
      if (statSync(join(directory, child)).isDirectory()) walk(child);
      else paths.push(child);
    }
  };
  walk("");
  return paths;
}

/** ファイルならその中身の、ディレクトリなら hashDirectory のハッシュ。無ければ null */
export function hashPath(path: string): string | null {
  if (!existsSync(path)) return null;
  return statSync(path).isDirectory() ? hashDirectory(path) : sha256Hex(readFileSync(path));
}

export function emptyLedger(): Ledger {
  return { schemaVersion: 1, files: {} };
}

/** 台帳を読む。ファイルが無ければ空の台帳を返す。形が壊れていれば例外を投げる。 */
export function readLedger(repoRoot: string): Ledger {
  const path = join(repoRoot, LEDGER_PATH);
  if (!existsSync(path)) return emptyLedger();
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!isLedger(parsed)) {
    throw new Error(`${LEDGER_PATH} の形が正しくありません。bash scripts/verify.sh で作り直してください。`);
  }
  return parsed;
}

/** キーを並べ替えて書き出す（差分を小さく保つため）。 */
export function serializeLedger(ledger: Ledger): string {
  const files: Record<string, Verification> = {};
  for (const path of Object.keys(ledger.files).sort()) {
    const entry = ledger.files[path];
    if (entry) files[path] = { sha256: entry.sha256, verifiedAt: entry.verifiedAt, toolchain: entry.toolchain };
  }
  return `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`;
}

function isLedger(value: unknown): value is Ledger {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record["schemaVersion"] !== 1) return false;
  const files = record["files"];
  if (typeof files !== "object" || files === null) return false;
  return Object.values(files).every(isVerification);
}

function isVerification(value: unknown): value is Verification {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record["sha256"] === "string" &&
    typeof record["verifiedAt"] === "string" &&
    typeof record["toolchain"] === "string"
  );
}

/** scripts/verify.sh が出す結果の1行（どのファイルを、どのコマンドで実行して、どうなったか）。 */
export interface VerifyResult {
  status: "PASS" | "FAIL" | "SKIP";
  file: string;
  command: string;
}

export interface LedgerUpdate {
  added: number;
  removed: number;
  warnings: string[];
}

/** 台帳の更新に要る、外への問い合わせ。テストでは作り物に差し替える。 */
export interface LedgerEnvironment {
  /** ファイルの今の内容のハッシュ。ファイルが無ければ null。 */
  hashOf(file: string): string | null;
  /** 今日の日付（JST、YYYY-MM-DD）。 */
  today(): string;
  /** 実行に使ったコマンドから、処理系の版を引く。 */
  toolchainOf(command: string): string;
}

/** verify.sh の結果（タブ区切り: 状態、ファイル、コマンド）を読む。形の合わない行は捨てる。 */
export function parseVerifyResults(tsv: string): VerifyResult[] {
  const results: VerifyResult[] = [];
  for (const line of tsv.split("\n")) {
    const [status, file, command] = line.split("\t");
    if ((status === "PASS" || status === "FAIL" || status === "SKIP") && file && command) results.push({ status, file, command });
  }
  return results;
}

/**
 * verify.sh の結果を台帳に反映する（台帳を書き換える）。
 * - 通ったファイル: 内容が記録と同じなら、最初に確かめた記録を残す。違えば、今日の記録に置き換える
 * - 落ちたファイル: 内容が記録と違えば、記録を消す。同じなら記録は残し、注意を出す（処理系の版の違いの可能性があるため）
 * - 実行できなかったファイル（処理系が無い）: 何もしない
 * - 無くなったファイル: 記録を消す
 */
export function applyVerifyResults(ledger: Ledger, results: VerifyResult[], environment: LedgerEnvironment): LedgerUpdate {
  const update: LedgerUpdate = { added: 0, removed: 0, warnings: [] };
  for (const { status, file, command } of results) {
    const sha256 = environment.hashOf(file);
    if (sha256 === null) continue;
    const recorded = ledger.files[file];
    if (status === "PASS") {
      if (recorded?.sha256 === sha256) continue;
      ledger.files[file] = { sha256, verifiedAt: environment.today(), toolchain: environment.toolchainOf(command) };
      update.added += 1;
    } else if (status === "FAIL" && recorded) {
      if (recorded.sha256 === sha256) {
        update.warnings.push(`${file} は台帳の記録と同じ内容ですが、この環境では失敗しました（処理系の版の違いか、台帳を手で書き足した可能性）。`);
      } else {
        delete ledger.files[file];
        update.removed += 1;
      }
    }
  }
  for (const file of Object.keys(ledger.files)) {
    if (environment.hashOf(file) === null) {
      delete ledger.files[file];
      update.removed += 1;
    }
  }
  return update;
}
