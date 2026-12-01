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
