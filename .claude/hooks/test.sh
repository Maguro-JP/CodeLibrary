#!/usr/bin/env bash
# 止まる前に走るテスト
# 落ちたら exit 2 で止め、出力を Claude に返す。通れば黙る。
# コマンドは bootstrap.sh が推定した。違っていればここを直す。
set -uo pipefail
input="$(cat)"
# 自分が止めた直後の再実行では走らない（無限ループ防止）
if python3 -c 'import json, sys; sys.exit(0 if json.load(sys.stdin.buffer).get("stop_hook_active") else 1)' <<<"$input" 2>/dev/null; then exit 0; fi  # no-fake: ignore（読めない入力では、Traceback を出さずに、いつも通り走る）
cd "$(git rev-parse --show-toplevel)"
# このリポジトリの検証は scripts/verify.sh（CLAUDE.md「検証」）。コンパイルと npx の取得があって時間がかかるので、
# サンプルか検証の道具（languages/、snippets/、scripts/）を変えたときだけ流す。変えていないのに毎回待たせない
base="$(git rev-parse -q --verify origin/main 2>/dev/null || echo HEAD)"
changed="$( { git diff --name-only "$base"...HEAD 2>/dev/null; git diff --name-only HEAD; git ls-files --others --exclude-standard; } \
  | grep -E '^(languages|snippets|scripts)/' | head -n 1)"
[ -z "$changed" ] && exit 0
# README の「動作環境」は Python 3.13 以上。python3 が古い機械（クラウドのコンテナは 3.11）では、新しい書き方のサンプルが
# 版の違いだけで落ちる。そこでサンプルを古い書き方に直させないよう、足りる版の python が入っていれば、それを python3 として使う
min="$(grep -oE 'Python 3\.[0-9]+' README.md 2>/dev/null | head -n 1 | grep -oE '[0-9]+$')"
need="import sys; sys.exit(0 if sys.version_info >= (3, ${min:-13}) else 1)"
old=""
if ! python3 -c "$need" 2>/dev/null; then
  old="$(python3 -V 2>&1)"
  for p in $(compgen -c python3. | grep -E '^python3\.[0-9]+$' | sort -u | sort -t. -k2 -n -r); do
    if "$p" -c "$need" 2>/dev/null; then
      shim="$(mktemp -d)"; ln -s "$(command -v "$p")" "$shim/python3"
      PATH="$shim:$PATH"; trap 'rm -rf "$shim"' EXIT; old=""
      break
    fi
  done
fi
out="$(bash scripts/verify.sh 2>&1)"; code=$?
if [ "$code" -ne 0 ] || printf '%s\n' "$out" | grep -q '^FAIL'; then
  echo "scripts/verify.sh が落ちた。FAIL の行を直してから終える:" >&2
  printf '%s\n' "$out" | grep -A 5 '^FAIL' | head -n 30 >&2
  [ -n "$old" ] && echo "python3 は $old で、README の必要な版（3.${min:-13} 以上）より古い。サンプルを古い書き方に直さず、新しい Python を入れる" >&2
  exit 2
fi
exit 0
