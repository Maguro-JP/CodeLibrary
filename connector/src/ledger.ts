/**
 * 検証台帳（connector/verified.json）の読み書き。
 * 台帳は「どのファイルの、どの内容を、いつ、どの処理系で実行して確かめたか」の記録。
 * 索引は、今の内容のハッシュが台帳と一致するコードだけを載せる。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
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

/** 確かめてからこの日数が経ったファイルは、再検証を促す（鮮度切れ）。 */
export const STALE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface StaleEntry {
  path: string;
  verifiedAt: string;
  ageDays: number;
  recordedToolchain: string;
  /** 今の処理系の版が記録と違うときだけ、その版。違わなければ null。 */
  currentToolchain: string | null;
}

/**
 * 再検証が要るファイルを、確かめた日の古い順に返す。
 * 対象は、確かめてから STALE_DAYS 日以上経ったものと、今の処理系の版が記録と違うもの。
 * currentToolchains には、今回の実行で版が取れたファイルだけを入れる（取れなければ版は比べない）。
 * today は "YYYY-MM-DD"（JST）。
 */
export function findStaleEntries(
  ledger: Ledger,
  today: string,
  currentToolchains: ReadonlyMap<string, string>,
): StaleEntry[] {
  const todayMs = Date.parse(today);
  const stale: StaleEntry[] = [];
  for (const [path, entry] of Object.entries(ledger.files)) {
    const ageDays = Math.floor((todayMs - Date.parse(entry.verifiedAt)) / DAY_MS);
    const current = currentToolchains.get(path);
    const versionChanged = current !== undefined && current !== entry.toolchain;
    if (!versionChanged && !(ageDays >= STALE_DAYS)) continue;
    stale.push({
      path,
      verifiedAt: entry.verifiedAt,
      ageDays,
      recordedToolchain: entry.toolchain,
      currentToolchain: versionChanged ? current : null,
    });
  }
  return stale.sort((a, b) => a.verifiedAt.localeCompare(b.verifiedAt) || a.path.localeCompare(b.path));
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
