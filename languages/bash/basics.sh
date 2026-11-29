#!/usr/bin/env bash
# Bash basics (5.x). Run: bash basics.sh
# 安全設定: エラーで停止 / 未定義変数でエラー / パイプ途中の失敗も検知
set -euo pipefail

check() { if ! eval "$1"; then echo "FAIL: $1" >&2; exit 1; fi; }

# 1. 変数 (= の前後に空白を入れない)。展開は必ず "" で囲む
name="Ada"
greeting="Hello, ${name}!"
check '[[ "$greeting" == "Hello, Ada!" ]]'

# 2. 既定値
check '[[ "${UNSET_VAR:-default}" == "default" ]]'

# 3. コマンド置換と算術
count=$(printf 'a\nb\nc\n' | wc -l)
check '(( count == 3 ))'
check '(( (2 + 3) * 4 == 20 ))'

# 4. 配列と連想配列
nums=(3 1 2)
check '[[ ${#nums[@]} -eq 3 && ${nums[0]} -eq 3 ]]'
declare -A stock=([pen]=5)
check '[[ ${stock[pen]} -eq 5 ]]'

# 5. ループと条件
sum=0
for n in "${nums[@]}"; do
  if (( n % 2 == 1 )); then sum=$((sum + n)); fi
done
check '(( sum == 4 ))'

# 6. 関数 (戻り値は標準出力で返すのが定石)
upper() { printf '%s' "${1^^}"; }
check '[[ "$(upper abc)" == "ABC" ]]'

# 7. 文字列操作
file="report.final.txt"
check '[[ "${file%.*}" == "report.final" && "${file##*.}" == "txt" ]]'

# 8. case
kind() { case "$1" in *.sh) echo script ;; *.md) echo doc ;; *) echo other ;; esac; }
check '[[ "$(kind a.md)" == "doc" ]]'

# 9. 一時ファイルと後始末 (trap で終了時に必ず削除)
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
printf 'x=1\ny=2\n' > "$tmp"
check '[[ "$(grep -c = "$tmp")" -eq 2 ]]'

# 10. 失敗を許容したいコマンドは || で受ける
missing=$(ls /no/such/dir 2>/dev/null || echo none)
check '[[ "$missing" == "none" ]]'

echo "OK"
