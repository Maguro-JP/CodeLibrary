#!/usr/bin/env bash
# 用途: languages/ の基本サンプルと snippets/ のスニペットを全部実行し、すべて "OK" で終わるか確かめる。
#       通ったファイルは検証台帳（connector/verified.json）に記録される。
#       コネクタの索引は、この台帳と内容が一致するコードだけを載せる。
# 使い方: bash scripts/verify.sh [--frameworks]
#   --frameworks を付けると frameworks/<名前>/<題材>/ の例もビルドして確かめる（台帳への記録はまだしない）
set -u
with_frameworks=0; [ "${1:-}" = "--frameworks" ] && with_frameworks=1
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail=0
results="$tmp/results.tsv"; : > "$results"
export DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
# python3 が古い版を指す環境があるため、新しい版を優先して使う
PY="$(command -v python3.13 || command -v python3.12 || command -v python3 || echo python3)"

run() { # $1=対象ファイル $2=必要なコマンド $3..=実行するコマンド
  local file="$1" need="$2"; shift 2
  if ! command -v "$need" >/dev/null; then
    echo "SKIP  $file ($need が未導入)"
    printf 'SKIP\t%s\t%s\n' "$file" "$need" >> "$results"
    return
  fi
  local out
  if out="$("$@" 2>&1)" && [ "$(printf '%s' "$out" | tail -n1)" = "OK" ]; then
    echo "PASS  $file"
    printf 'PASS\t%s\t%s\n' "$file" "$need" >> "$results"
  else
    echo "FAIL  $file"; printf '%s\n' "$out" | tail -n 5; fail=1
    printf 'FAIL\t%s\t%s\n' "$file" "$need" >> "$results"
  fi
}

# 基本サンプル。新しい言語を足したら、ここに1行足す
run languages/python/basics.py      "$PY"   "$PY" languages/python/basics.py
run languages/javascript/basics.js  node    node languages/javascript/basics.js
run languages/typescript/basics.ts  npx     bash -c "npx --yes -p typescript@6 tsc --strict --target es2022 --module nodenext --outDir '$tmp/ts' languages/typescript/basics.ts && node '$tmp/ts/basics.js'"
run languages/go/basics.go          go      go run languages/go/basics.go
run languages/rust/basics.rs        rustc   bash -c "rustc --edition 2024 -o '$tmp/rs' languages/rust/basics.rs && '$tmp/rs'"
run languages/java/Basics.java      java    java languages/java/Basics.java
run languages/sql/basics.sql        "$PY"   "$PY" languages/sql/run.py languages/sql/basics.sql
run languages/bash/basics.sh        bash    bash languages/bash/basics.sh
run languages/cpp/basics.cpp        g++     bash -c "g++ -std=c++23 -Wall -Wextra -Werror -o '$tmp/cpp' languages/cpp/basics.cpp && '$tmp/cpp'"
run languages/csharp/basics.cs      dotnet  bash -c "dotnet run languages/csharp/basics.cs"
run languages/kotlin/basics.kt      kotlinc bash -c "kotlinc languages/kotlin/basics.kt -include-runtime -d '$tmp/kt.jar' 2>/dev/null && java -jar '$tmp/kt.jar' 2>/dev/null"

# スニペット。拡張子ごとの実行方法。未対応の拡張子はここに足す
for f in snippets/*/*.*; do
  [ -e "$f" ] || continue
  case "$f" in
    *.py) run "$f" "$PY" "$PY" "$f" ;;
    *.js|*.mjs) run "$f" node node "$f" ;;
    # スニペットが set -e を書き忘れても、途中の失敗を拾えるようにオプションを付けて実行する
    *.sh) run "$f" bash bash -euo pipefail "$f" ;;
    *.go) run "$f" go go run "$f" ;;
    *.ts) run "$f" npx bash -c "npx --yes -p typescript@6 tsc --strict --target es2022 --module nodenext --outDir '$tmp/snip-ts' '$f' && node '$tmp/snip-ts/$(basename "${f%.ts}").js'" ;;
    *.rs) run "$f" rustc bash -c "rustc --edition 2024 -o '$tmp/snip' '$f' && '$tmp/snip'" ;;
    *.cpp) run "$f" g++ bash -c "g++ -std=c++23 -Wall -Wextra -Werror -o '$tmp/snip' '$f' && '$tmp/snip'" ;;
    *.java) run "$f" java java "$f" ;;
    *.cs) run "$f" dotnet dotnet run "$f" ;;
    *.kt) run "$f" kotlinc bash -c "kotlinc '$f' -include-runtime -d '$tmp/snip.jar' 2>/dev/null && java -jar '$tmp/snip.jar' 2>/dev/null" ;;
    *.sql) run "$f" "$PY" "$PY" languages/sql/run.py "$f" ;;
    *.md) ;;
    *) echo "FAIL  $f (verify.sh に実行方法が未登録)"; fail=1 ;;
  esac
done

# フレームワークの例。依存の取得は外部への通信になるため自動では行わず、
# node_modules が無い例は SKIP にする。台帳はファイル単位なので、ここの結果はまだ記録しない
if [ "$with_frameworks" = 1 ]; then
  for d in frameworks/*/*/; do
    [ -f "$d/package.json" ] || continue
    d="${d%/}"
    if [ ! -d "$d/node_modules" ]; then echo "SKIP  $d (node_modules が無い。先に依存を入れる)"; continue; fi
    if out="$(cd "$d" && npm run --silent verify 2>&1)" && [ "$(printf '%s' "$out" | tail -n1)" = "OK" ]; then
      echo "PASS  $d"
    else
      echo "FAIL  $d"; printf '%s\n' "$out" | tail -n 5; fail=1
    fi
  done
fi

# 検証台帳の更新。TypeScript をそのまま実行できる Node（22.18 以上）があるときだけ行う
if command -v node >/dev/null && node -e 'process.exit(process.features.typescript ? 0 : 1)' 2>/dev/null; then
  node connector/scripts/update-ledger.ts "$results" || fail=1
else
  echo "NOTE  Node 22.18 以上が無いため、検証台帳（connector/verified.json）は更新していません"
fi
exit $fail
