/**
 * scripts/verify.sh が使う実行方法の試験。
 * 途中で失敗したサンプルや、実行されなかった文が「通った」と記録されないことを確かめる。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** 一時ファイルに内容を書き、コマンドに渡して実行する。 */
function runWithFile(command: string, args: string[], fileName: string, content: string): { status: number | null; output: string } {
  const directory = mkdtempSync(join(tmpdir(), "verify-runners-"));
  try {
    const path = join(directory, fileName);
    writeFileSync(path, content);
    const result = spawnSync(command, [...args, path], { encoding: "utf8" });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const runSql = (content: string) => runWithFile("python3", [join(repoRoot, "languages/sql/run.py")], "sample.sql", content);

test("SQL の実行器: 正しい SQL は OK で終わる", () => {
  const result = runSql("CREATE TABLE t (n INTEGER);\nINSERT INTO t VALUES (1), (2);\n-- expect: 3\nSELECT SUM(n) FROM t;\n");
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /OK\s*$/);
});

test("SQL の実行器: 最後の文にセミコロンが無いと失敗する（実行されないまま通さない）", () => {
  const result = runSql("CREATE TABLE t (n INTEGER);\n-- expect: 99\nSELECT no_such_column FROM t\n");
  assert.notEqual(result.status, 0);
  assert.match(result.output, /セミコロン/);
});

test("SQL の実行器: expect のあとにクエリが無いと失敗する", () => {
  const result = runSql("CREATE TABLE t (n INTEGER);\n-- expect: 1\n");
  assert.notEqual(result.status, 0);
  assert.match(result.output, /expect/);
});

test("bash のスニペット: verify.sh の実行方法では、途中の失敗が拾われる", () => {
  const verifyScript = readFileSync(join(repoRoot, "scripts/verify.sh"), "utf8");
  const line = verifyScript.split("\n").find((text) => text.trimStart().startsWith("*.sh)"));
  assert.ok(line, "verify.sh に *.sh の行がありません");
  const flags = line.match(/run "\$f" bash bash (.*?)"\$f"/)?.[1]?.trim().split(/\s+/).filter((flag) => flag !== "") ?? [];
  const result = runWithFile("bash", flags, "sample.sh", "false\necho OK\n");
  assert.notEqual(result.status, 0, "途中で false が失敗しても OK で終わっています");
});
