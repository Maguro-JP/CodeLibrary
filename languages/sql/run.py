"""SQL サンプル実行器。用途: .sql をインメモリ SQLite で実行し、`-- expect:` 行の期待値と照合する。
使い方: python3 run.py basics.sql
書式: クエリの直前に `-- expect: <1行目をカンマ区切り>` を書くと、その結果の先頭行と比較する。"""
import sqlite3, sys

def main(path: str) -> None:
    conn = sqlite3.connect(":memory:")
    expect = None
    buf = []
    for line in open(path, encoding="utf-8"):
        s = line.strip()
        if s.startswith("-- expect:"):
            expect = s.removeprefix("-- expect:").strip()
            continue
        if s.startswith("--") or not s:
            continue
        buf.append(line)
        if s.endswith(";"):
            sql = "".join(buf); buf = []
            rows = conn.execute(sql).fetchall()
            if expect is not None:
                got = ",".join(str(v) for v in rows[0]) if rows else ""
                if got != expect:
                    raise SystemExit(f"FAIL: expected {expect!r} got {got!r}\n{sql}")
                expect = None
    print("OK")

main(sys.argv[1])
