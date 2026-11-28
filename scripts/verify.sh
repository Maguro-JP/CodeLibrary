#!/usr/bin/env bash
# 用途: languages/ 配下の全 basics サンプルを実行し、すべて "OK" で終わるか確かめる。
# 使い方: bash scripts/verify.sh
set -u
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail=0
run() { # $1=名前 $2..=コマンド
  local name="$1"; shift
  local out
  if out="$("$@" 2>&1)" && [ "$(printf '%s' "$out" | tail -n1)" = "OK" ]; then
    echo "PASS  $name"
  else
    echo "FAIL  $name"; printf '%s\n' "$out" | tail -n 5; fail=1
  fi
}
run python     python3 languages/python/basics.py
run javascript node languages/javascript/basics.js
run typescript bash -c "npx --yes -p typescript@6 tsc --strict --target es2022 --module nodenext --outDir '$tmp/ts' languages/typescript/basics.ts && node '$tmp/ts/basics.js'"
run go         go run languages/go/basics.go
run rust       bash -c "rustc --edition 2024 -o '$tmp/rs' languages/rust/basics.rs && '$tmp/rs'"
run java       java languages/java/Basics.java
run sql        python3 languages/sql/run.py languages/sql/basics.sql
run bash       bash languages/bash/basics.sh
run cpp        bash -c "g++ -std=c++23 -Wall -Wextra -Werror -o '$tmp/cpp' languages/cpp/basics.cpp && '$tmp/cpp'"
exit $fail
