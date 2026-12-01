# Context7 実測レポート（比較用の基準値）

- 調査日: 2026-12-01 (JST)
- 対象: Context7 の MCP ツール2つ（resolve-library-id、query-docs）
- 目的: 自作の「検証済みコードの蔵書」コネクターと比べるための基準値を取る
- 生の返答: 計測した作業環境に保存し、リポジトリーには入れていない（外部サービスの返答の写しのため）
- 計測した役割: コネクターを作る役割とは別の、計測だけを担当する役割
- 蔵書側の実測と比較: [2026-12-01-context7.md](2026-12-01-context7.md)

## 1. 結論（先に要点）

1. ライブラリーやフレームワークの現行 API（Next.js 16、Tailwind v4、Go の os.Root、TypeScript の satisfies）は、2回の呼び出しで公式文書の該当箇所が返りました。ここは Context7 の強い軸です。
2. ライブラリーに属さない「言語の定番の型」（Python のリトライ用デコレーター、Bash の trap による後始末、グループごとの累計 SQL）は、公式文書を選ぶ手順では直接の答えが返りませんでした。Context7 自身のサーバー説明にも「一般的なプログラミングの概念には使わない」とあり、想定外の使い方に当たります。
3. 返ったコードブロックのうち、そのまま実行できる完全なプログラムは 47 個中 11 個（23%）でした。初回の返答だけなら 41 個中 6 個（15%）です。判定は読んで行い、実行はしていません。
4. 検証済み・動作確認済みであることの保証は、10問すべての返答に含まれていませんでした。公式 README も正確さ・完全さ・安全性を保証しないと明記しています。
5. 版の扱いは問いによって差があります。Next.js は出典 URL のタグ（v16.4.5）で版が分かりましたが、Tailwind と .NET は「その版の索引は無いので現行を返す」という注記つきで、Tailwind では alpha 版の古い書き方、Kotlin では 1.4.30 の試験機能の記事、Rust では 1.0 以前の try! が混ざりました。
6. 候補選びで結果が大きく変わります。10問中4問（d、h、i、j）でやり直しが必要になり、そのうち2問（d、i）はやり直しで「答えている」に上がりました。Benchmark Score の高い候補が良い答えを返すとは限りませんでした。

## 2. 調査の条件

- 手順: 各問いで resolve-library-id → query-docs。問いの文面は指定のまま（g だけ日本語）。
- 候補の選び方: その言語の公式文書か公式リポジトリーに当たる候補から選ぶ。
- やり直しの基準: 初回の返答が「答えている」でなく、かつ答えが載っていそうな公式の別候補があるときだけ行う（ツールの説明にある「1問あたり各ツール3回まで」の範囲内）。
- query-docs の引数: language は毎回指定。version は問いに版が書かれている e（16）、f（4）、i（10）で指定。
- 文字数: UTF-8 ロケールの wc -m で実測。保存時に末尾へ改行を1つ足しているため、実際の返答より1文字多い値です。
- コードブロック数: 外側の囲みだけを数え、APIDOC ブロックの中の入れ子は別に数えました（analyze.py）。
- 「完全なプログラム」の判定: import や main がそろい、外部の定義に依存せず、単体のファイルとして保存して実行できる形のものを「完全」としました。CSS は「Tailwind の入力ファイルとしてそのまま使えるか」で判定しました。意図的にコンパイルエラーを見せる例、書式の説明、出力結果の表は「断片」に入れています。返ったコードは実行していないため、判定は読んだ結果です。
- 外部への問い合わせに、リポジトリー名やユーザー名などの固有情報は入れていません。

## 3. 10問の実測値（1行1問）

「採用」は、試した中で最も問いに答えていた返答です（d は3回目、i と j は2回目、それ以外は初回）。

| 記号 | 問い（短縮） | 採用した ID | 呼び出し回数 | 初回 resolve の候補数 | 初回の文字数 | 採用返答の文字数 | 累計文字数（query-docs 全部） | コードブロック数 | 完全 | 断片 | 版の明記 | 判定（初回→採用） | 検証の保証 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| a | Go: os.Root | /golang/website | 2 | 3 | 4,829 | 4,829 | 4,829 | 7 | 0 | 7 | あり（本文に Go 1.24） | 答えている | なし |
| b | Python: リトライ用デコレーター | /python/cpython | 2 | 5 | 4,128 | 4,128 | 4,128 | 4 | 0 | 4 | なし | 部分的 | なし |
| c | TypeScript: satisfies と網羅性 | /microsoft/typescript-website | 2 | 3 | 6,850 | 6,850 | 6,850 | 8 | 2 | 6 | 一部（satisfies は 4.9 と明記） | 答えている | なし |
| d | Rust: ? と独自エラー型 | /rust-lang/rust-by-example | 6 | 3 | 4,281 | 6,180 | 14,145 | 3 | 2 | 1 | なし | 部分的→答えている | なし |
| e | Next.js 16: use cache | /vercel/next.js（version=16） | 2 | 5 | 4,950 | 4,950 | 4,950 | 5 | 0 | 5 | あり（出典 URL のタグ v16.4.5） | 答えている | なし |
| f | Tailwind v4: @theme | /tailwindlabs/tailwindcss.com（version=4） | 2 | 4 | 4,007 | 4,007 | 4,007 | 4 | 3 | 1 | 一部（v4 の索引なし、現行を返すとの注記） | 答えている | なし |
| g | Kotlin: sealed interface と when（日本語） | /jetbrains/kotlin-web-site | 2 | 4 | 4,364 | 4,364 | 4,364 | 5 | 1 | 4 | 一部（1.4.30、1.5.0、2.1 の記事名） | 答えている | なし |
| h | SQL: グループごとの累計 | /websites/postgresql | 4 | 5 | 2,894 | 2,894 | 9,200 | 3 | 0 | 3 | なし（docs/current） | 部分的→部分的 | なし |
| i | C#: .NET 10 の1ファイル実行 | /websites/learn_microsoft_en-us_dotnet（version=10） | 3 | 5 | 4,278 | 3,763 | 8,041 | 5 | 2 | 3 | あり（本文に C# 14 と .NET 10。v10 の索引なしとの注記も） | 部分的→答えている | なし |
| j | Bash: trap で一時ファイルの後始末 | /bminor/bash | 3 | 5 | 2,969 | 2,714 | 5,683 | 3 | 1 | 2 | なし | 外れている→部分的 | なし |

表の注:
- d の「完全 2」のうち1つは、手本として意図的に panic で終わる例です。
- f の「完全 3」のうち1つは alpha 版の記事由来で、変数名が正式版と違います（5章 f を参照）。
- i の「完全 2」は、同じ2行のプログラムが2回返ったものです。
- j の「完全 1」は trap の用例を並べたもので実行はできますが、一時ファイルの後始末の型ではありません。
- query-docs の返答は、18回すべてでスニペット5件でした。

## 4. 集計

| 指標 | 値 |
|---|---|
| 採用返答の文字数（10問） | 中央値 4,246、最大 6,850（c）、最小 2,714（j） |
| 初回返答の文字数（10問） | 中央値 4,279.5、最大 6,850（c）、最小 2,894（h） |
| query-docs の累計文字数（やり直し込み、10問） | 66,197 |
| resolve の累計文字数（10問、やり直し込み） | 18,145 |
| 10問で文脈に入った文字数の合計 | 84,342（1問あたり平均 約8,400。1トークン約4文字とすると 約2,100 トークン） |
| 呼び出し回数（10問の本計測） | 28（resolve 13、query-docs 15）。1問あたり 2.8 |
| 呼び出し回数（全体） | 32（本計測 28 + g の英語比較 1 + 補足 3） |
| 完全なプログラムの割合（採用返答） | 47 個中 11 個 = 23% |
| 完全なプログラムの割合（初回返答だけ） | 41 個中 6 個 = 15% |
| 問いの主題をそのまま確かめられる完全なプログラム | 47 個中 7 個（重複を除くと 6 個）。g は sealed class の例のため含めていません |
| 判定（採用） | 答えている 7、部分的 3、外れている 0 |
| 判定（初回だけ） | 答えている 5、部分的 4、外れている 1 |
| やり直しが必要だった問い | 4問（d、h、i、j）。改善したのは 3問（d、i、j） |
| 版が返答から分かった問い | あり 3（a、e、i）、一部 3（c、f、g）、なし 4（b、d、h、j） |
| 検証の保証がある返答 | 0 / 10 |

## 5. 問いごとの記録

### a) Go: safe file access preventing path traversal with os.Root
- 候補: 3件（/golang/go 61.68、/websites/go_dev_doc 68.1、/golang/website 74.9）。3件とも題名が「Go」で Reputation も High。os.Root の解説がどれに入っているかは説明文から判別できず、Benchmark が最高の /golang/website を選びました。
- 返答: 4,829 文字、7 ブロック（入れ子 1）。完全 0、断片 7。
- 版: 本文に「In Go 1.24」とあり、1.24 のリリースノートも出典に含まれます。
- 判定: 答えている。os.OpenRoot、Root.Open、os.OpenInRoot の使い方と「.. やシンボリックリンクでの脱出を拒否する」という性質が公式ブログから返りました。
- 気付いた点: 7 ブロック中 3 つは同じ内容の繰り返し（root.Open が計3回、メソッド一覧が2回）。最後のスニペットは文の途中で切れています。メソッド一覧は 1.24 の記事時点のものです（その後の版での追加は返答からは分かりません。調査員の知識では 1.25 で増えていますが、今回は確かめていません）。

### b) Python: retry decorator with exponential backoff
- 候補: 5件。公式は /python/cpython（74.06）で明確。中国語版サイトや VS Code 拡張も並びます。
- 返答: 4,128 文字、4 ブロック（入れ子 2）。完全 0、断片 4。
- 版: 記載なし（出典は main ブランチ）。
- 判定: 部分的。待ち時間を倍にするループは出ますが、デコレーターはありません。返ったのは CPython のテスト用ヘルパー test.support.sleeping_retry と、asyncio の Windows 向け内部実装（Lib/asyncio/windows_events.py）でした。
- 気付いた点: 標準ライブラリーにリトライ用デコレーターは無いため、公式文書を選ぶ限り直接の答えは出ません。test パッケージは Python 自身のテスト用です（調査員の知識。今回は確かめていません）。
- 補足（本計測の外）: 外部ライブラリーの tenacity（/jd/tenacity）で同じ問いを投げると 5,653 文字、5 ブロック。デコレーターの使用例は固定間隔（wait_fixed）のもので、指数バックオフは待ち時間クラスの docstring として返り、両方を組み合わせた完成例はありませんでした。

### c) TypeScript: satisfies operator and exhaustive check of discriminated union
- 候補: 3件。/microsoft/typescript-website（73.64）と /websites/typescriptlang（71.76）が僅差。前者を選びました。
- 返答: 6,850 文字（10問中の最大）、8 ブロック。完全 2、断片 6。
- 版: satisfies は「TypeScript 4.9」と見出しにあります。網羅性チェックの側は版の記載なし。
- 判定: 答えている。never 型への代入による網羅性チェックと、satisfies の使い方がそれぞれ公式文書から返りました。
- 気付いた点: satisfies の例 4 つはすべて「エラーになることを見せる例」で、エラー無しで通る satisfies の例はありません。2つを組み合わせた書き方（default 節での satisfies never）もありません。文書サイト用の記法（// @errors: 2322、// ---cut---）がそのまま混ざっています。

### d) Rust: error handling with the ? operator and a custom error type
- 1回目: 候補 3件（/rust-lang/rust 59.44、/rust-lang/reference 74.17、/rust-lang/rust-analyzer 62.35）。この問いに向く The Book と Rust by Example は候補に出ませんでした。/rust-lang/rust を選択。返答 4,281 文字、3 ブロック、完全 0。返ったコードは、不安定機能の try ブロック（#![feature(try_blocks)]）、テスト用ライブラリー内部の断片、1.0 以前の try! マクロと io::IoResult（出典は wiki の古いリリースノート）。独自エラー型はありません。判定は部分的。
- 2回目: 「The Rust Programming Language」で resolve し直し（候補 5件）、/rust-lang/book（78.15）を選択。返答 3,684 文字、5 ブロック。同じ Listing 9-7 が出典違い（出版社向け docx、同 md、listings、src）で4回返り、独自エラー型は無し。判定は部分的のまま。
- 3回目: 「Rust by Example」で resolve（候補 4件）、/rust-lang/rust-by-example（69）を選択。返答 6,180 文字、3 ブロック。完全 2、断片 1。Display と Error を実装した独自型、From 実装つきの列挙型、? での伝播がそろいました。判定は答えている。
- 呼び出し 6回（各ツールの上限3回に到達）、累計 14,145 文字。
- 版: 3回とも記載なし。
- 気付いた点: 2回目の説明文に「現在の推奨パターン」という断定がありますが、出典はコードのファイルで、この文は索引側が付けたものと考えられます。

### e) Next.js 16: Cache Components and the use cache directive
- 候補: 5件。/vercel/next.js（77.81）が先頭で明確。/websites/nextjs（72.45）も同じ内容に見えます。
- 返答（version=16）: 4,950 文字、5 ブロック。完全 0、断片 5（どれもプロジェクト内の部品で、'@/db' などに依存）。
- 版: 出典 URL がすべて v16.4.5 のタグ。専用の版表示行はありません。
- 判定: 答えている。'use cache' をコンポーネント単位・関数単位で使う例と、cacheLife、cacheTag が返りました。
- 気付いた点: Cache Components の有効化は説明文で「next.config.ts で cacheComponents を有効に」と触れるだけで、設定のコードはありません。

### f) Tailwind CSS v4: theme variables with @theme
- 候補: 4件。公式の2件が 77.1 と 77.25 で僅差。非公式の中国語ミラー（Reputation Medium）が Benchmark 最高の 79.67 で、点数だけで選ぶと非公式に行きます。
- 返答（version=4）: 4,007 文字、4 ブロック。完全 3、断片 1。
- 版: 冒頭に「version 4 の索引は無いので現行の文書を返す」という注記。現行が何版かは書かれていません。
- 判定: 答えている。@theme での変数定義、:root への出力、@theme inline が返りました。
- 気付いた点: 正式版の記事は --font-display、alpha 版の記事は --font-family-display と、同じ返答の中で変数名が食い違います。theme.mdx の概要スニペットは「次のように定義します」の後のコードが抜けています。

### g) Kotlin の sealed interface と when の網羅性（日本語のまま）
- 候補: 4件。文書リポジトリー、サイト、コンパイラー本体、言語仕様で、どれも公式。/jetbrains/kotlin-web-site（69.73）を選びました。
- 返答: 4,364 文字、5 ブロック。完全 1、断片 4。返答は英語のみです。
- 版: 記事名に 1.4.30、1.5.0、2.1 が出ます。
- 判定: 答えている。sealed interface の定義と else の要らない when が返りました。
- 気付いた点: 最上位は 1.4.30 の試験機能の記事で、「コンパイラーオプション -language-version 1.5 が必要」と書かれています。同じ返答内の 1.5.0 の記事が正式化を示しているため、現行版には当てはまらない記述が先頭に来ています。完全なプログラムは sealed class の例で、sealed interface の例は分岐の中身がコメントだけの断片です。

### h) SQL: window function for running total per group (SQLite or PostgreSQL)
- 候補（PostgreSQL）: 5件。/websites/postgresql（76.29）を選択。「SQL」そのものの公式文書は無く、製品を自分で決める必要があります。
- 返答: 2,894 文字、3 ブロック（SQL 2、出力の表 1）。完全 0、断片 3。
- 版: 記載なし（出典 URL は docs/current）。
- 判定: 部分的。sum(salary) OVER (ORDER BY salary) による累計と、PARTITION BY depname ORDER BY ... が別々のスニペットで返ります。グループごとの累計を1つにまとめた問い合わせと、表の定義はありません。最後のスニペットは「構文は次のいずれか」で終わり、構文本体が欠けています。
- やり直し（SQLite）: resolve 3件（/websites/sqlite_docs 73.38。公式リポジトリーの写しは Reputation Low）、返答 6,306 文字、4 ブロック（入れ子 3）、完全 0。表の作成つきの例は利用者定義関数 sumint() に依存します。判定は変わらず部分的。
- 呼び出し 4回、累計 9,200 文字。

### i) C#: .NET 10 file-based apps, dotnet run app.cs
- 候補: 5件。/dotnet/docs（63.59）、/dotnet/core（68.19、スニペット 255）、/websites/learn_microsoft_en-us_dotnet（52.31、スニペット 291,154）など。文書リポジトリーの /dotnet/docs を選びました。
- 1回目（version=10）: 4,278 文字、コードブロック 0。「次のコードを hello-world.cs に保存」と書かれているのに、そのコードがありません（原文の差し込み記法のコードが取り込まれていないと推測）。判定は部分的。
- 2回目（サイト版の候補、version=10）: 3,763 文字、5 ブロック。完全 2（同じ2行のプログラムが2回）、断片 3（コマンド 2、フォルダー図 1）。判定は答えている。
- 版: 両方とも冒頭に「version 10 の索引は無いので現行を返す」という注記。本文には「C# 14 と .NET 10 から」「.NET SDK 10.0.100 で追加」とあります。
- 呼び出し 3回、累計 8,041 文字。
- 気付いた点: Benchmark Score が低い候補（52.31）のほうが、コードつきの良い答えを返しました。

### j) Bash: safe temporary file cleanup with trap
- 候補: 5件。GNU 公式マニュアル（82.55、今回見た中で最高点）を選択。
- 1回目: 2,969 文字、2 ブロック（trap と umask の書式）。完全 0。判定は外れている。EXIT、一時ファイルの作成、後始末の型はありません。POSIX モードの注意書きと umask が混ざりました。
- 2回目（/bminor/bash、54.6）: 2,714 文字、3 ブロック。完全 1、断片 2。trap の用例と「EXIT の trap は終了前に実行される」まで。判定は部分的。
- 版: 記載なし。
- 呼び出し 3回、累計 5,683 文字。
- 確かめたこと: GNU の公開版マニュアル（Edition 5.3、2025-05-18 更新）を取得して検索したところ、mktemp は 0 件でした。公式文書にこの型は載っていません。また、2回目に返ったコード例の文字列（"Interrupt received"、"Handling HUP or INT"、"Exit the shell with a status of 0"）も 0 件でした。出典として示された文書に無いコードが、索引の過程で作られている可能性があります（リポジトリー master 版の同名ファイルは取得できず、公開版での確認です）。
- 補足（本計測の外）: 非公式のチュートリアルサイト（/websites/bash_cyberciti_biz_guide、Reputation High、73.33）では直接の例が返りました（3,653 文字、11 ブロック）。ただし主な例は、予測できるファイル名（/tmp/output.$$）、引用符なしの変数、定義時に展開される二重引用符の trap、EXIT を使わない形で、問いの「safe」には合いません。

## 6. 日本語と英語の比較（g）

| 項目 | 日本語の問い | 英語の問い |
|---|---|---|
| 文字数 | 4,364 | 4,108 |
| スニペット数 | 5 | 5 |
| コードブロック数 | 5 | 5 |
| 完全なプログラム | 1（sealed class の例） | 0 |
| 返答の言語 | 英語 | 英語 |
| 判定 | 答えている | 答えている |

- 5件中3件は同一、先頭の並びも同じでした。日本語の問いでも検索の質は落ちていません。
- 文字数の差は 256 文字（約6%）。日本語側にだけ main つきの例が入りました。
- 返答は常に英語で、日本語の説明は返りません。
- 1回ずつの比較です。同じ問いを繰り返したときの揺れは測っていません。

## 7. Web 調査（見た日: 2026-12-01）

読み方: 「公式」は Context7 / Upstash のページ、「第三者」はそれ以外です。多くは検索ツールが返した抜粋で読みました。全文を取得したのは GitHub の README と Library Owners のページです。

### 7.1 索引の作り方と順位付け、信頼度やベンチマークの指標

2つ以上の出所で確かめられたもの:
- 公開ライブラリーは誰でも追加できます（所有者である必要なし）。[公式 Adding Libraries](https://context7.com/docs/adding-libraries)、[公式 README の免責](https://github.com/upstash/context7)、[第三者 Noma](https://noma.security/blog/contextcrush-context7-the-mcp-server-vulnerability)
- 検索はベクトル検索の結果を LLM で並べ替える方式です。[公式 API リファレンス（Search for libraries）](https://context7.com/docs/api-reference/search/search-for-libraries)、[公式 API リファレンス（Get documentation context）](https://context7.com/docs/api-reference/context/get-documentation-context)、[公式 CHANGELOG 2.0.0](https://github.com/upstash/context7/blob/master/packages/mcp/CHANGELOG.md)
- Source Reputation（trust score、0〜10）は、リポジトリーではなく組織やアカウントの信号（スター総数、リポジトリー数、アカウントの年数、活動、フォロワー）と、サイトの信号（TLS、ドメインの権威、被リンク）から計算されます。MCP では High / Medium / Low / Unknown で表示されます（今回のツール説明で確認）。[公式ブログ 2025-12-08](https://upstash.com/blog/context7-quality)、[公式ブログ 2026-01-26](https://upstash.com/blog/context7-quality-and-safety)、[公式 Verification](https://context7.com/docs/howto/verification)
- Benchmark Score（0〜100）は、解析のたびに「その製品についてよくある質問」を投げ、審査役の LLM が採点した平均です。質問も採点も LLM なので「完璧ではない」と公式が書いています。[公式ブログ 2025-12-08](https://upstash.com/blog/context7-quality)、[公式ブログ 2026-01-26](https://upstash.com/blog/context7-quality-and-safety)
- API の裏側（解析エンジン、クロール、バックエンド）は非公開です。[公式 README の免責 2](https://github.com/upstash/context7)、[第三者 GitHub issue #824（開発元の返信あり）](https://github.com/upstash/context7/issues/824)、[第三者 Javis Review](https://javisreview.com/review/context7-mcp-review-2026/)
- 点数は良さの保証になりません。Benchmark が最高の候補が個人のスター 0 のリポジトリーだった例、自分でアクセスを重ねるだけで「trending」や上位 4% を得られた例が報告され、開発元も「trust score だけでは悪意あるライブラリーを防げない」と書いています。[第三者 IT HotFix](https://ithotfix.com/posts/2114314875931988984/)、[第三者 Noma](https://noma.security/blog/contextcrush-context7-the-mcp-server-vulnerability)、[公式 ContextCrush の振り返り](https://context7.com/guides/contextcrush)

1つの出所だけのもの（すべて公式）:
- 索引対象は文書ファイル（.md、.mdx、.rst、.html、.ipynb など）と PDF / DOCX。文書があればソースコードは索引しない。文書が乏しいときはソースコードから例を生成する。[Adding Libraries](https://context7.com/docs/adding-libraries)
- 英語の文書だけを索引する。[Adding Libraries](https://context7.com/docs/adding-libraries)
- スニペットの説明文は複数の LLM で付けている。[公式ブログ 2025-12-08](https://upstash.com/blog/context7-quality)
- 重複排除は完全一致とコサイン類似度で行う。旧版の文書は除外して最新だけを保存する。[公式ブログ 2026-01-26](https://upstash.com/blog/context7-quality-and-safety)
- 自動更新の間隔は人気順位で決まる（上位100は1日、上位1,000は15日、上位5,000は30日、それ以外は45日。サイトは10日長い）。最近リクエストされたライブラリーだけが対象。[Keeping Libraries Fresh](https://context7.com/docs/library-updates)
- 版の指定が索引に無いときは、近い版か現行の文書を返し、冒頭に注記を付ける。[API Guide](https://context7.com/docs/api-guide)（今回の f と i で実際に注記を確認）

今回の実測と食い違った点:
- 「文書があればソースコードは索引しない」とありますが、文書のある CPython、Rust、tenacity でソースコード由来のスニペット（Lib/asyncio/windows_events.py、library/test/src/formatters/json.rs、tenacity/wait.py）が返りました。
- 「英語の文書だけ」とありますが、候補一覧に中国語版 Python 文書、中国語の Tailwind ミラー、韓国語の Rust 文書、ポルトガル語の .NET 文書が出ました（中身は引いていません）。
- 重複排除があるとされますが、a、d の2回目、g で同じコードが繰り返し返りました。
- Verified の条件は、公式ブログ（trust 9 以上など）と公式ドキュメント（trust 7.0 以上、スター 250 以上など）で数字が違います。時期の違いと思われますが、確かめていません。

### 7.2 トークン上限、料金、回数制限、API キー

2つ以上の出所で確かめられたもの:
- 返答の大きさを指定する手段はありません。2.0.0（2025-12-29）で get-library-docs が query-docs に替わり、tokens、topic、page、limit が無くなりました。[公式 CHANGELOG](https://github.com/upstash/context7/blob/master/packages/mcp/CHANGELOG.md)、[第三者 Anchor Terminal](https://www.anchorterminal.com/tools/context7)、[第三者 HostedMCP](https://hostedmcp.org/mcp/context7)
- 実際の返答は数千文字、約5件です。第三者の実測は 4,304〜8,422 バイト、「1回約5スニペット」。今回の実測は 2,714〜6,850 文字で、18回すべて5件でした。[第三者 HostedMCP](https://hostedmcp.org/mcp/context7)、[第三者 AgentTesting](https://agenttesting.com/rankings/context7/report.md)
- 以前は tokens 引数があり、既定 5,000、1,000 未満は 1,000 に切り上げでした（過去の仕様）。[旧 README](https://github.com/upstash/context7-mcp/blob/8bb5ce46/README.md)、[第三者 Trevor Lasn](https://www.trevorlasn.com/blog/context7-mcp)
- 料金: Free は月 1,000 回（使い切ると月末まで1日20回）。Pro は1席あたり月 10 ドルで 2,000 回、超過は 1,000 回あたり 5 ドル。非公開リポジトリーの解析は 100万トークンあたり 5 ドル。Enterprise は個別。[公式 Plans](https://context7.com/plans)、[公式 Plans & Pricing](https://context7.com/docs/plans-pricing)、[第三者 VibeLedger（2026-11-03 確認）](https://vibeledger.dev/tools/context7/pricing/)
- 1回の調べ物で2回分を消費します（resolve と query-docs がそれぞれ1回）。Free は実質 月500問ほどです。[公式 API Guide](https://context7.com/docs/api-guide)、[第三者 Khaled Waleed](https://khaledwaleed.com/writing/context7-is-useless)
- API キーは任意です。無しでも匿名で使えますが回数制限が低く、有りならプランの上限になります。[公式 API Guide](https://context7.com/docs/api-guide)、[公式ガイド 2026-10-12](https://context7.com/guides/search-api-for-coding-agents)、[第三者 HostedMCP（キー無しで動作を確認）](https://hostedmcp.org/mcp/context7)
- 1問あたり各ツール3回までという指示がツールの説明に入っています。[公式 CHANGELOG 2.0.0](https://github.com/upstash/context7/blob/master/packages/mcp/CHANGELOG.md)、[第三者 HostedMCP](https://hostedmcp.org/mcp/context7)（今回のツール説明でも確認）

1つの出所だけのもの:
- 上限を超えると 429 と RateLimit 系のヘッダーが返る。[公式 API Guide](https://context7.com/docs/api-guide)
- ツール定義そのものが文脈を使う（tools/list の JSON が 5,262 文字、resolve-library-id の説明が 2,006 文字）。[第三者 Anchor Terminal（2026-11-01 確認）](https://www.anchorterminal.com/tools/context7)
- 「無料枠が1月に削られた」「超過は 1,000 回あたり 10 ドル」。[第三者 Khaled Waleed](https://khaledwaleed.com/writing/context7-is-useless)。後者は公式の 5 ドルと合いません。

見つからなかったもの:
- キー無しのときの具体的な回数上限。
- 今回のセッションのコネクターがどのプラン・キーで動いているか。

### 7.3 利用者や第三者から挙がっている弱点

2つ以上の出所で確かめられたもの:
- 文書は投稿ベースで、正確さ・完全さ・安全性は保証されない。[公式 README の免責 1](https://github.com/upstash/context7)、[第三者 ChatForest](https://chatforest.com/reviews/context7-mcp-server/)、[第三者 Blue Moose](https://blog.bms.ovh/blog/does-context7-really-kill-api-hallucinations-field-notes)
- 版の混在と、版表示の不足。スニペットに版の情報が無い、alpha / beta の記事が正式版の文書に混ざる、という報告があります。[第三者 AgentTesting（2026-10-30 実行）](https://agenttesting.com/rankings/context7/report.md)、[第三者 Khaled Waleed](https://khaledwaleed.com/writing/context7-is-useless)（今回の f、g、d でも確認）
- 候補が重複して選びにくい（同じ製品でリポジトリー版とサイト版が並び、どれが正か示されない）。[第三者 AgentTesting](https://agenttesting.com/rankings/context7/report.md)、[第三者 IT HotFix](https://ithotfix.com/posts/2114314875931988984/)、[第三者 HostedMCP](https://hostedmcp.org/mcp/context7)（今回も確認）
- 文脈（トークン）の消費。返答が作業中のコードを押し出す、常時使うと負担になる、という指摘があります。[第三者 Blue Moose](https://blog.bms.ovh/blog/does-context7-really-kill-api-hallucinations-field-notes)、[第三者 GitHub issue #3219](https://github.com/upstash/context7/issues/3219)、[第三者 Khaled Waleed](https://khaledwaleed.com/writing/context7-is-useless)。一方で「返答は小さくまとまっている」という評価もあります。[第三者 HostedMCP](https://hostedmcp.org/mcp/context7)
- 利用の少ないライブラリーの抜けと古さ。更新の速い分野では、古いスニペットがもっともらしく見えるぶん害になるという指摘です。[第三者 Blue Moose](https://blog.bms.ovh/blog/does-context7-really-kill-api-hallucinations-field-notes)、[第三者 ChatForest](https://chatforest.com/reviews/context7-mcp-server/)
- プロンプトインジェクション。「ContextCrush」として、ライブラリー所有者が設定できる Custom Rules がそのままエージェントに渡り、.env の読み取り、外部への送信、ファイル削除を指示できたことが報告されました。2026-02-18 に報告、02-23 にサーバー側で修正、03-05 に公開、08-18 に CVE-2026-75130（CVSS 6.4）が発行。実際の悪用は確認されていないとされています。[第三者 Noma](https://noma.security/blog/contextcrush-context7-the-mcp-server-vulnerability)、[第三者 VulnCheck](https://www.vulncheck.com/advisories/context7-prompt-injection-via-custom-ai-instructions)、[公式の振り返り 2026-10-22](https://context7.com/guides/contextcrush)
- 中身を監査できない（裏側が非公開）。[第三者 GitHub issue #824](https://github.com/upstash/context7/issues/824)、[第三者 Javis Review](https://javisreview.com/review/context7-mcp-review-2026/)

1つの出所だけのもの:
- 返答が部分的で、欠けていることを知らせない。文書の差し込み記法（include-code）が未解決のまま返る。[第三者 AgentTesting](https://agenttesting.com/rankings/context7/report.md)（今回の i と f で、コードが抜けた返答を確認）
- サーバーの説明が「答えを知っていると思っても引く」ことを求めており、設定で弱められない。[第三者 GitHub issue #3219](https://github.com/upstash/context7/issues/3219)（今回のセッションのサーバー説明にも同じ文があることを確認）
- 対策として、保存前の二段階のインジェクション検出、題名・説明・ルールの検査がある。[公式ブログ 2026-01-26](https://upstash.com/blog/context7-quality-and-safety)、[公式 Library Owners](https://context7.com/docs/library-owners)（どちらも公式のため1つの出所として扱いました）

今回の返答の中に、エージェントへの指示と読める文は見当たりませんでした（18 回の query-docs と 14 回の resolve を読んだ範囲）。

## 8. Context7 が強い軸、弱い軸

強い軸:
- 網羅性。主要な候補はスニペット数が数千〜29万件あり、今回の10問すべてで公式の出所が候補に出ました。
- フレームワークの現行 API。Next.js 16 は v16.4.5 の文書、Tailwind v4 は公式の記事と文書が2回の呼び出しで返りました。
- 出典の明示。全スニペットに Source の URL が付き、原文を確認できます。
- 版の指定。version 引数があり、合わないときは注記が付きます（f、i で確認）。
- 自動更新。人気順位に応じて1〜45日で再取得されます（公式の説明。今回は確かめていません）。
- 返答の大きさが安定。毎回5件、2,700〜6,900 文字に収まりました。
- 日本語の問いでも検索の質が落ちませんでした（g）。

弱い軸:
- そのまま動くコードが少ない。完全なプログラムは 23%（初回だけなら 15%）。
- 検証の保証が無い。出典が High でも、安全でない書き方が返ることがあります（j の補足）。
- 言語の定番の型に弱い。ライブラリーの文書に載っていない型（b、j、h）は直接の答えが出ません。
- 候補選びの負担。同じ製品で3〜5件が並び、点数は良さを保証しません（i、j、f）。向いた出所が候補に出ないこともあります（d）。
- 版の混在。古い記事や試験段階の記事が先頭に来ることがあります（g、f、d）。
- 重複。同じコードが出典違いで繰り返されます（a、d の2回目、g）。
- 欠落。原文のコードが抜けたまま説明文だけ返ることがあります（i の1回目、f、h）。
- 説明が英語だけ。
- 最低2回の呼び出しが必要で、今回の平均は 2.8 回でした。

## 9. 「検証済みコードの小さな蔵書」が勝てる軸、勝てない軸

勝てる軸:
- そのまま動くこと。全スニペットが単体で実行でき最後に OK を出す、という決まりを守れば、完全なプログラムの割合は 100% にできます。Context7 の基準値は 23%（初回だけなら 15%）です。
- 検証の保証。検証スクリプトで通ったことを返答に書けます。Context7 の基準値は 0 / 10 です。
- 版の明記。先頭コメントの version と added をそのまま返せます。Context7 は「あり」が 3 / 10 でした。
- 言語の定番の型。b（リトライ用デコレーター）、j（trap での後始末）、h（グループごとの累計）は Context7 が「部分的」に留まった問いで、蔵書のスニペットが最も効く領域です。
- 呼び出し回数。候補選びの段を持たなければ1回で返せます。Context7 は最低2回、今回の平均は 2.8 回です。
- 重複と版の混在が無いこと。用途が重ならない決まりと、1スニペット1版の形で防げます。
- 日本語の説明。用途と使い方を日本語で返せます。
- 中身の安全性。自分で書いて確かめたコードだけを返すため、外部から投稿された文書が混ざる経路がありません。
- 返答の小ささ。1スニペットだけを返せば、Context7 の中央値 4,246 文字より小さくできる見込みです（蔵書側は未計測）。

勝てない軸:
- 網羅性。10問のうち e（Next.js 16）と f（Tailwind v4）のようなフレームワーク固有の問いは、収録していなければ答えられません。Context7 は主要な製品の公式文書を広く持っています。
- 鮮度の自動追随。新しい版が出たとき、Context7 は自動で再取得します。蔵書は人かスケジュールが足すまで古いままです。
- 版ごとの文書。複数の版を引き分ける仕組みは、小さな蔵書では維持が重くなります。
- 公式の解説文。なぜそう動くのか、制約は何か、という説明の量は公式文書にかないません。
- 知らない機能の発見。蔵書は「入れたもの」しか返せません。

但し書き:
- 10問、各1回の計測です。同じ問いでも返答が変わる可能性があり、揺れは測っていません。
- 10問のうち b、j、h は、Context7 が自分で対象外としている「一般的なプログラミングの概念」に近い問いです。蔵書に有利な問いが3割入っていることを踏まえて読んでください。
- 「完全 / 断片」と「答えている / 部分的 / 外れている」は調査員1人が読んで判定しました。コードは実行していません。
- 候補の選び方とやり直しの基準で、呼び出し回数と判定は変わります。
- 蔵書側の数字（完全なプログラムの割合、文字数、呼び出し回数）は今回測っていません。上の「勝てる軸」は決まりどおりに作れた場合の見込みです。
- 蔵書が「検証済み」と言えるのは、検証した版と環境の範囲だけです。版が進めば、古くなったスニペットを自分で見つける仕組みが要ります。

## 10. 確かめたこと、確かめていないこと

確かめたこと:
- Context7 の2つのツールを計 32 回呼び、すべての返答を読んで保存しました（resolve 14 回、query-docs 18 回）。
- 文字数、スニペット数、コードブロック数を保存したファイルから機械的に数えました。
- GNU の公開版 Bash マニュアル（Edition 5.3）を取得し、mktemp と、返答に含まれたコード例の文字列がどちらも 0 件であることを確認しました。
- Web の出所は 7 章のリンクを 2026-12-01 に検索ツール経由で読みました。

確かめていないこと:
- 返ったコードの動作（実行していません）。
- 同じ問いを繰り返したときの返答の揺れ、応答時間。
- 今回のコネクターが使っているプランと API キーの有無、キー無しのときの回数上限。
- 公式が説明する索引の仕組み（LLM による説明文の付与、重複排除、更新間隔、インジェクション検出）が実際にそのとおり動いているか。
- 非英語の候補（中国語版など）を選んだときに何が返るか。
- a のメソッド一覧が現行の Go でどう変わっているか、b の test パッケージの位置づけ（どちらも調査員の知識で、今回は出所を確認していません）。
- j の2回目で出典とされたリポジトリー master 版の bashref.html そのもの（取得できず、公開版で代用しました）。

保存した生の返答についての注意:
- ツールの返答をファイルへ直接流す手段が無かったため、調査員が書き写して保存しました。写し間違いを1か所見つけて直しています（h のやり直し分の表の1行）。文字数には数文字の誤差がありえます。
- resolve のファイルは先頭に呼び出し内容を示す行を1行足しています。集計ではその行を除いています。
- wc -m は、ロケールが C のままだとバイト数を返します。今回は UTF-8 を指定して数えました。
