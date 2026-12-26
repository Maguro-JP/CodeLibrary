import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyVerifyResults, hashDirectory, hashPath, parseVerifyResults, type Ledger, type LedgerEnvironment } from "../src/ledger.ts";

/** ファイルの内容を「パス → ハッシュ」で持つ、作り物の環境。 */
function environment(hashes: Record<string, string>): LedgerEnvironment {
  return { hashOf: (file) => hashes[file] ?? null, today: () => "2026-12-05", toolchainOf: (command) => `${command} 1.0` };
}

const recorded = (sha256: string) => ({ sha256, verifiedAt: "2026-12-01", toolchain: "old 0.9" });

test("台帳: verify.sh の結果を読む。形の合わない行は捨てる", () => {
  const results = parseVerifyResults("PASS\ta.py\tpython3\nFAIL\tb.go\tgo\nSKIP\tc.kt\tkotlinc\n\nこわれた行\nDONE\td.rs\trustc\n");
  assert.deepEqual(results.map((result) => `${result.status} ${result.file} ${result.command}`), ["PASS a.py python3", "FAIL b.go go", "SKIP c.kt kotlinc"]);
});

test("台帳: 通ったファイルは記録する。内容が同じなら、最初に確かめた記録を残す", () => {
  const ledger: Ledger = { schemaVersion: 1, files: { "same.py": recorded("h1"), "changed.py": recorded("old") } };
  const update = applyVerifyResults(
    ledger,
    parseVerifyResults("PASS\tsame.py\tpython3\nPASS\tchanged.py\tpython3\nPASS\tnew.go\tgo\n"),
    environment({ "same.py": "h1", "changed.py": "h2", "new.go": "h3" }),
  );
  assert.deepEqual(update, { added: 2, removed: 0, warnings: [] });
  assert.deepEqual(ledger.files["same.py"], recorded("h1"));
  assert.deepEqual(ledger.files["changed.py"], { sha256: "h2", verifiedAt: "2026-12-05", toolchain: "python3 1.0" });
  assert.deepEqual(ledger.files["new.go"], { sha256: "h3", verifiedAt: "2026-12-05", toolchain: "go 1.0" });
});

test("台帳: 落ちたファイルは、内容が変わっていれば記録を消す。記録の無いファイルは足さない", () => {
  const ledger: Ledger = { schemaVersion: 1, files: { "broken.py": recorded("old") } };
  const update = applyVerifyResults(ledger, parseVerifyResults("FAIL\tbroken.py\tpython3\nFAIL\tnever.py\tpython3\n"), environment({ "broken.py": "new", "never.py": "x" }));
  assert.deepEqual(update, { added: 0, removed: 1, warnings: [] });
  assert.deepEqual(ledger.files, {});
});

test("台帳: 記録と同じ内容のまま落ちたファイルは、記録を残して注意を出す（手で書き足した記録もここで見つかる）", () => {
  const ledger: Ledger = { schemaVersion: 1, files: { "handwritten.py": recorded("h1") } };
  const update = applyVerifyResults(ledger, parseVerifyResults("FAIL\thandwritten.py\tpython3\n"), environment({ "handwritten.py": "h1" }));
  assert.equal(update.removed, 0);
  assert.equal(update.warnings.length, 1);
  assert.match(update.warnings[0] ?? "", /handwritten\.py は台帳の記録と同じ内容ですが、この環境では失敗しました/);
  assert.deepEqual(ledger.files["handwritten.py"], recorded("h1"));
});

test("台帳: 実行できなかったファイルは変えない。無くなったファイルの記録は消す", () => {
  const ledger: Ledger = { schemaVersion: 1, files: { "skipped.kt": recorded("h1"), "deleted.py": recorded("h2") } };
  const update = applyVerifyResults(ledger, parseVerifyResults("SKIP\tskipped.kt\tkotlinc\n"), environment({ "skipped.kt": "changed" }));
  assert.deepEqual(update, { added: 0, removed: 1, warnings: [] });
  assert.deepEqual(Object.keys(ledger.files), ["skipped.kt"]);
  assert.deepEqual(ledger.files["skipped.kt"], recorded("h1"));
});

test("台帳: ディレクトリのハッシュは、中身・名前の変更で変わり、node_modules と dist では変わらない", () => {
  const root = mkdtempSync(join(tmpdir(), "ledger-dir-"));
  try {
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "package.json"), "{}");
    writeFileSync(join(root, "src", "input.css"), "a");
    const first = hashDirectory(root);
    assert.equal(hashPath(root), first);
    assert.equal(hashPath(join(root, "無い")), null);

    mkdirSync(join(root, "node_modules"));
    writeFileSync(join(root, "node_modules", "x.js"), "x");
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist", "output.css"), "y");
    assert.equal(hashDirectory(root), first, "依存とビルドの出力は数えない");

    writeFileSync(join(root, "src", "input.css"), "b");
    const changed = hashDirectory(root);
    assert.notEqual(changed, first, "中身が変われば値も変わる");

    renameSync(join(root, "src", "input.css"), join(root, "src", "main.css"));
    assert.notEqual(hashDirectory(root), changed, "名前が変われば値も変わる");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
