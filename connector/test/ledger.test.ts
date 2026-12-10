import assert from "node:assert/strict";
import { test } from "node:test";
import { findStaleEntries, STALE_DAYS } from "../src/ledger.ts";
import type { Ledger } from "../src/ledger.ts";

const TODAY = "2026-12-10";

const ledger: Ledger = {
  schemaVersion: 1,
  files: {
    "languages/python/basics.py": { sha256: "a", verifiedAt: "2026-12-01", toolchain: "Python 3.13.18" },
    "languages/go/basics.go": { sha256: "b", verifiedAt: "2026-11-01", toolchain: "go version go1.24.7" },
    "languages/rust/basics.rs": { sha256: "c", verifiedAt: "2026-12-09", toolchain: "rustc 1.97.0" },
  },
};

test("鮮度切れ: 確かめてから日数が経ったものだけを、古い順に返す", () => {
  const stale = findStaleEntries(ledger, TODAY, new Map());
  assert.deepEqual(stale.map((entry) => entry.path), ["languages/go/basics.go"]);
  assert.equal(stale[0]?.ageDays, 39);
  assert.equal(stale[0]?.currentToolchain, null, "版が取れていなければ版は比べない");
});

test("鮮度切れ: 処理系の版が記録と違うと、日数に関係なく返し、今の版を付ける", () => {
  const stale = findStaleEntries(ledger, TODAY, new Map([
    ["languages/python/basics.py", "Python 3.14.0"],
    ["languages/rust/basics.rs", "rustc 1.97.0"],
  ]));
  assert.deepEqual(stale.map((entry) => entry.path), ["languages/go/basics.go", "languages/python/basics.py"]);
  assert.equal(stale[1]?.currentToolchain, "Python 3.14.0");
  assert.equal(stale[1]?.recordedToolchain, "Python 3.13.18");
});

test("鮮度切れ: 日数の境目は STALE_DAYS（30 日）で、同じ版なら返さない", () => {
  assert.equal(STALE_DAYS, 30);
  const edge: Ledger = {
    schemaVersion: 1,
    files: {
      "a.py": { sha256: "x", verifiedAt: "2026-11-10", toolchain: "t" },
      "b.py": { sha256: "x", verifiedAt: "2026-11-11", toolchain: "t" },
    },
  };
  assert.deepEqual(findStaleEntries(edge, TODAY, new Map([["b.py", "t"]])).map((entry) => entry.path), ["a.py"]);
});
