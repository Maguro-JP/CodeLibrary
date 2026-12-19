# Tailwind CSS v4 の @theme と、クラスの走査

- 日付: 2026-12-19
- 語: tailwind,theme,source

## 情報
- Tailwind CSS v4 は設定を CSS の `@theme` に書く。`--color-*` は `bg-*` `text-*` などのクラスと `:root` の CSS 変数になる（Context7 /tailwindlabs/tailwindcss.com、2026-12-19 に参照。手元の 4.3.5 で動かして確認）。
- 既定ではクラスを探すためにプロジェクトのファイルを自動で走査する。`@import "tailwindcss" source(none);` で止め、`@source "<パス>";` で対象を明示できる（同じ出所、動かして確認）。
<!-- 調べた事実と出所。1 行 1 件で、URL と見た日を書く。2 つ以上の出所で確かめたか、動かして確かめたかも書く -->

## 知識
- 検証用の文字列（試験コードの中のクラス名）があるディレクトリでは、自動走査がそれを拾い、使っていないクラスまで出力される。出力を試験で確かめるなら、走査対象を明示する。
- 前提: v4 系。v3 の tailwind.config.js の content とは書き方が違う。
<!-- 一般化した決まり。いつ使えるか、いつ使えないか（前提と限界）、なぜそうなるか。この件を知らない人が半年後に読んで使える形で -->

## アルゴリズム
1. input.css を `@import "tailwindcss" source(none);` で始める。
2. `@source` に、クラスを使う HTML だけを書く。
3. `@theme` に変数を書く。
4. ビルドし、出力に CSS 変数・使ったクラス・hover の変種があり、使っていないクラスが無いことを試験する。
- 費用: ビルド 1 回、数秒。
<!-- 入力、出力、手順（番号つき）、端の場合、費用（時間、回数、トークン）。頭の中の手順ではなく、機械が実行できる細かさで -->

## 技術
- 場所: `frameworks/tailwindcss/theme-variables/`（src/input.css、verify.mjs）
- テスト: `npm run verify`（ビルドして verify.mjs が最後に OK を出す）
<!-- 再利用できる形にした物の場所とテスト。関数、スクリプト、フック、スキルの決まりのどれか -->
<!-- - 場所: `path/to/file.py` の `function`  -->
<!-- - テスト: `path/to/test_file.py`  -->

## 実装
- 成果物 8 の 1 本目に当てた。source(none) を入れる前は「使っていない .bg-brand-700 が生成されています」で失敗し、入れた後は `npm run verify` が `OK` で終わった。
<!-- 今の作業のどこに当てたかと、動かした出力。出力はそのまま貼る -->
