#!/usr/bin/env bash
# 用途: languages/ 配下の全 basics サンプルを実行し、すべて "OK" で終わるか確かめる。
# 使い方: bash scripts/verify.sh
set -u
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail=0
export DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
run() { # $1=名前 $2=必要なコマンド $3..=実行するコマンド
  local name="$1" need="$2"; shift 2
  if ! command -v "$need" >/dev/null; then echo "SKIP  $name ($need が未導入)"; return; fi
  local out
  if out="$("$@" 2>&1)" && [ "$(printf '%s' "$out" | tail -n1)" = "OK" ]; then
    echo "PASS  $name"
  else
    echo "FAIL  $name"; printf '%s\n' "$out" | tail -n 5; fail=1
  fi
}
run python     python3 python3 languages/python/basics.py
run javascript node node languages/javascript/basics.js
run typescript npx bash -c "npx --yes -p typescript@6 tsc --strict --target es2022 --module nodenext --outDir '$tmp/ts' languages/typescript/basics.ts && node '$tmp/ts/basics.js'"
run go         go go run languages/go/basics.go
run rust       rustc bash -c "rustc --edition 2024 -o '$tmp/rs' languages/rust/basics.rs && '$tmp/rs'"
run java       java java languages/java/Basics.java
run sql        python3 python3 languages/sql/run.py languages/sql/basics.sql
run bash       bash bash languages/bash/basics.sh
run cpp        g++ bash -c "g++ -std=c++23 -Wall -Wextra -Werror -o '$tmp/cpp' languages/cpp/basics.cpp && '$tmp/cpp'"
run csharp     dotnet bash -c "dotnet run languages/csharp/basics.cs"
run kotlin     kotlinc bash -c "kotlinc languages/kotlin/basics.kt -include-runtime -d '$tmp/kt.jar' 2>/dev/null && java -jar '$tmp/kt.jar' 2>/dev/null"
# snippets: 拡張子ごとの実行方法。未対応の拡張子はここに足す
for f in snippets/*/*.*; do
  [ -e "$f" ] || continue
  case "$f" in
    *.py) run "$f" python3 python3 "$f" ;;
    *.js|*.mjs) run "$f" node node "$f" ;;
    *.sh) run "$f" bash bash "$f" ;;
    *.go) run "$f" go go run "$f" ;;
    *.ts) run "$f" node node --experimental-strip-types "$f" ;;
    *.rs) run "$f" rustc bash -c "rustc --edition 2024 -o '$tmp/snip' '$f' && '$tmp/snip'" ;;
    *.cpp) run "$f" g++ bash -c "g++ -std=c++23 -Wall -Wextra -Werror -o '$tmp/snip' '$f' && '$tmp/snip'" ;;
    *.java) run "$f" java java "$f" ;;
    *.cs) run "$f" dotnet dotnet run "$f" ;;
    *.md) ;;
    *) echo "FAIL  $f (verify.sh に実行方法が未登録)"; fail=1 ;;
  esac
done
exit $fail
