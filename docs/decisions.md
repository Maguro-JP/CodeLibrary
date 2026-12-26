# 決定記録

| 日付 (JST) | 決めたこと | 理由 | 触る場所 |
|---|---|---|---|
| 2026-11-28 | 初期対象を Python / JavaScript / TypeScript / Go / Rust / Java / SQL / Bash の8つにした | 2026年時点で利用が多く、Web・バックエンド・システム・データ・自動化を一通り覆うため。C# / C++ / Kotlin / Swift は次の候補 | languages/, scripts/verify.sh, README.md |
| 2026-11-28 | 1言語 = README（早見表）+ basics（実行可能サンプル）の2点セットにした | 読む用と動かす用を分けると、人も AI も目的のファイルに直接たどり着ける。章ごとの多ファイル分割は量が増えてから行う | CLAUDE.md の構成ルール |
| 2026-11-28 | 検証は CI ではなくローカルの scripts/verify.sh にした | private リポジトリで Actions の枠を消費しないため | scripts/verify.sh |
| 2026-11-28 | SQL は Python 標準の sqlite3 で実行する | 追加インストール無しで動くため。方言差は README に記載 | languages/sql/ |
| 2026-11-28 | プロジェクト名の表記を「CodeLibrary」にした | 本来の意図は Code（コード）。GitHub のリポジトリ名も CodeLibrary に変更済み | README.md の見出し、GitHub の Settings |
| 2026-11-28 | 9言語目に C++ を追加。C# / Kotlin は検証環境が無いため保留（置き換え済み: 次行） | 未検証のサンプルを置かない方針のため | languages/cpp/, scripts/verify.sh |
| 2026-11-28 | C#（.NET 10 LTS）と Kotlin 2.2 を追加 | 業務システムと Android を覆うため。C# は .NET 10 の1ファイル実行を使い、プロジェクトファイルを置かない | languages/csharp/, languages/kotlin/ |
| 2026-11-28 | verify.sh は必要なコマンドが無い言語を SKIP にする | 全言語を入れていない環境でも、入っている言語の検証は回せるようにするため | scripts/verify.sh の run 関数 |
| 2026-11-28 | 毎日1本、未収録の実用スニペットを自動で追加するスケジュールタスクを設定。成果は1本の継続 PR（claude/daily-snippets）に積む | 週1回以上の追加を確実にし、PR が増えすぎないようにするため | claude.ai のスケジュールタスク、snippets/ |
| 2026-12-01 | コネクタは MCP TypeScript SDK v2（@modelcontextprotocol/server）で作る | v2 が現行の安定版で、v1（@modelcontextprotocol/sdk）は修正のみのため。選ばなかった案: v1（新規採用しない） | connector/package.json |
| 2026-12-01 | コネクタの TypeScript は 6 系を使う | 7.0 は前日に出たばかりで、この環境で通しで使った実績が無いため。verify.sh も 6 系を使っている | connector/package.json の typescript |
| 2026-12-01 | テストとスクリプトは、Node 22.18 以上の「TypeScript をそのまま実行する機能」で動かす | tsx などの追加の道具を入れずに済むため。そのかわり enum などの書き方は使えない（tsconfig の erasableSyntaxOnly で検査） | connector/tsconfig.json、package.json の engines |
| 2026-12-01 | 検証台帳（connector/verified.json）を置き、内容のハッシュが一致するコードだけを索引に載せる | 公開先のビルド環境には全言語の処理系が無く、そこで検証をやり直せないため。検証は手元で行い、その記録を持ち運ぶ。選ばなかった案: 索引を作るたびに verify.sh を実行する | scripts/verify.sh、connector/scripts/update-ledger.ts、connector/src/extract/build-corpus.ts |
| 2026-12-01 | 索引（corpus.json）はコミットせず、ビルドのたびに作る | 生成物を二重に持つと、元の内容とずれるため | connector/.gitignore、connector/src/build-index.ts |
| 2026-12-01 | 文書の単位を5種類にした（早見表の行、つまずきやすい点、メモ、基本サンプル（全体と節）、スニペット） | 早見表の1行や基本サンプルの1節だけを返せると、返答が小さくなるため | connector/src/types.ts、connector/src/extract/ |
| 2026-12-01 | 基本サンプルの節を「コメント記号 + 番号 + 見出し」で区切る決まりにし、Go / Rust / Java / Kotlin / C++ に番号を付けた | 節ごとに引けるようにするため。コメントだけの変更で、動作は変えていない | languages/*/basics.*、CLAUDE.md |
| 2026-12-01 | 検索は BM25F を自前で書き、外部の検索ライブラリや埋め込みモデルは使わない | 蔵書が数百件と小さく、日本語と英語が混ざるため、文字2つ組と同義語の辞書で足りる。依存を増やさず、同じ問いに同じ結果を返せる。選ばなかった案: MiniSearch などの既製品（日本語の扱いを結局自分で書くことになる）、埋め込み検索（外部サービスか大きなモデルが要る） | connector/src/search/ |
| 2026-12-01 | 文書ごとに「探すときの言葉」（languages/<言語>/search-terms.json）を持ち、検索の対象にする。無い文書があると索引を作らせない | 別の作者の評価セットで、自然な質問文の正解率が 53% にとどまったため。本文と違う言い回しを文書側に持たせると 93% になった | languages/*/search-terms.json、connector/src/extract/build-corpus.ts の MIN_SEARCH_TERMS |
| 2026-12-01 | 問いに言語名があれば、その言語だけを返す（当たりが無くても他の言語に広げない） | 言語を名指しした問いに、別の言語のコードを返すと誤りのもとになるため。最初の実測で、Rust の問いに Python の節を返した | connector/src/search/engine.ts |
| 2026-12-01 | 問いの語との一致が少ないときは「はっきり当たる内容は見つかりませんでした」と返し、近い候補は要約だけを挙げる | 蔵書に無い話題に、もっともらしいコードを返さないため。境目は ANSWERABLE_COVERAGE（0.42） | connector/src/search/engine.ts、connector/src/tools/search.ts |
| 2026-12-01 | 検索の返答には、コードを持つ最初の1件のコードを全文で付ける | 1回の呼び出しで、実行して確かめたコードに届くようにするため。Context7 は最低2回の呼び出しが要る | connector/src/tools/search.ts の codeHitIndex |
| 2026-12-01 | 評価セットを3つに分けた（作った本人の queries.json、別作者の holdout.json、調整に使わない holdout2.json） | 自分で書いた問いだけで測ると 100% と出て、実力を見誤ったため。実力は holdout2.json の値で言う | connector/eval/、connector/src/eval/thresholds.ts |
| 2026-12-01 | verify.sh は python3.13、python3.12、python3 の順に新しい版を使う | 既定の python3 が 3.11 の環境で、基本サンプル（3.12 以降の書き方）が失敗したため | scripts/verify.sh の PY |
| 2026-12-01 | コネクタの公開（デプロイ）と認証の方式は未決定。決まるまで外に公開しない | 公開、認証、費用は人が決めることのため。選択肢は docs/connector/design.md | connector/src/http.ts |
| 2026-12-01 | カタカナ語は、同義語と語全体が同じときだけ言い換えを使い、文書の1つのカタカナ語に含まれるときだけ当たりとする | 独立レビューで、「パスワード」が「パス」の言い換えで当たり、無関係なコードを答えとして返すことが分かったため。選ばなかった案: 2文字組が全部そろえば当たりとする（散らばった2文字組でも成り立つ） | connector/src/search/query.ts の containsWord、engine.ts の matchOf |
| 2026-12-01 | 手がかりにならない語を外した結果、語が1つも残らない問いは、外さずに使う | 「Kotlin when」「SQL WITH」のように、言語のキーワードが題材そのものの問いに答えるため | connector/src/search/query.ts の parseQuery |
| 2026-12-01 | 確認用の評価セット（holdout2.json）は、問いごとの結果を表示しない | 外れた問いの中身が見えると、調整に使ってしまうため | connector/src/eval/run-eval.ts の CONFIRMATION_ONLY |
| 2026-12-01 | スニペットの拡張子は言語ごとに決め、合わないものは載せない。TypeScript のスニペットも型検査を通してから実行する | 拡張子で実行方法が決まるため、言語と食い違うと、別の言語で確かめたコードが載る | connector/src/extract/build-corpus.ts の SNIPPET_EXTENSIONS、scripts/verify.sh |
| 2026-12-01 | long-dev のルーティンを作り、進め方を「毎日 09:00 日本時間に1周だけ、1時間まで」にした | ユーザーの指示「long-dev 設定しておいて」「ゆっくり気長にね」。1日1周・1時間という値は AI の判断（指示に数字は無かった）。選ばなかった案: 既定の L=auto、E=23h（ほぼ1日中回る） | ルーティン「long-dev（CodeLibrary）毎日 09:00 日本時間・1日1周 E=1h」のプロンプト |
| 2026-12-05 | `npm run check` の先頭で `bash scripts/verify.sh` を実行する。台帳の更新の規則は `applyVerifyResults` に出し、試験を付けた | 台帳を手で書き足しても、check が実際に実行して落ちれば止まるようにするため。記録と同じ内容のまま落ちたファイルは、記録を消さずに注意を出す（処理系の版の違いで消えるのを避ける。選ばなかった案: 落ちたら必ず消す） | connector/package.json の check、connector/src/ledger.ts |
| 2026-12-05 | bash のスニペットは `bash -euo pipefail` で実行する。SQL の実行器は、セミコロンで終わらない文と、クエリの無い expect を失敗にする | 途中で失敗したコードや、実行されなかった文が、検証台帳に「確かめた」と記録されるのを防ぐため（選ばなかった案: スニペット側に set -e を書く決まりだけにする。書き忘れを拾えない） | scripts/verify.sh の *.sh の行、languages/sql/run.py |
| 2026-12-06 | Rust の独自エラー型のスニペットは、標準ライブラリだけで書く（thiserror、anyhow を使わない） | verify.sh は rustc だけで実行するので、外部クレートを使うコードは確かめられないため。Display に原因の文を混ぜず source() でたどる形にした（選ばなかった案: Cargo のプロジェクトにして thiserror を使う） | snippets/rust/custom-error.rs |
| 2026-12-12 | 「running total」「累積和」の探すときの言葉を、早見表のウィンドウ関数の行から、累計のスニペットへ移した | 早見表の行には RANK の例しか無く、累計の答えが無いため（探すときの言葉は、文書に答えがあるものだけにする） | languages/sql/search-terms.json |
| 2026-12-14 | 評価セット queries.json の satisfies と網羅性の3問に、新しいスニペットを正解として足した。別作者の holdout.json の正解は変えない | 下がった「1位で正解」は、スニペットが1位に出て、正解の一覧に無かったためで、答えとしては正しい。holdout.json は別の作者が決めた正解なので、こちらで書き換えない（選ばなかった案: 両方に足す） | connector/eval/queries.json |
| 2026-12-15 | 検索が基本サンプルの節（抜粋）に当たったとき、返すコードはその節を含むファイル全体にする。節の行番号を添える。codelibrary_get で節の id を直接指定したときは、従来どおり抜粋を返す | 抜粋は前後の定義が無いと動かないため。全体なら1回の呼び出しでそのまま実行できる。返答は長くなる（bench の中央値 3456 文字、最大 6992 文字）（選ばなかった案: 抜粋を返さない／節ごとに単体で動く形に書き直す。前者は答えが減り、後者は128節の書き直しで大きい） | connector/src/tools/search.ts の runnableParentOf、connector/src/render/markdown.ts の wholeFile |
| 2026-12-19 | フレームワークの例は frameworks/<名前>/<題材>/ に置き、Tailwind CSS v4 では `@import "tailwindcss" source(none);` と `@source` で走査対象を明示する | 自動走査が試験コード（verify.mjs）の文字列を拾い、使っていないクラスが出力されて試験が成り立たないため（選ばなかった案: 試験の文字列を組み立てて隠す。読みにくく、壊れやすい） | frameworks/tailwindcss/theme-variables/src/input.css |
| 2026-12-21 | フレームワークの例は、検証台帳にディレクトリ単位で記録する。ハッシュは「相対パスとファイルのハッシュ」を並べたもののハッシュにし、node_modules、dist、.next、.turbo は数えない | 例は複数のファイルで1つのため。依存とビルドの出力は手元ごとに違い、数えると記録が一致しなくなる（選ばなかった案: package.json だけを数える。ほかのファイルの変更を見逃す） | connector/src/ledger.ts の hashDirectory |
| 2026-12-23 | フレームワークの文書は、文書の language の型を LanguageId と FrameworkId の和に広げて持つ。探すときの言葉は frameworks/<名前>/search-terms.json に置く | 言語絞り・一覧・言語名の表示を、分岐を足さずにそのまま使えるため（選ばなかった案: 近い言語に入れる／framework の欄を別に足す。理由は docs/connector/framework-verification.md） | connector/src/types.ts |
| 2026-12-23 | 「毎日のスニペット追加」のルーティンを、リポジトリを持つセッションに紐づけて作り直した（毎日 08:00 日本時間）。古い方は消さずに無効にした。作業ブランチは long-dev と同じものを使い、PR は long-dev がまとめる | 起動のたびに新しいセッションを作る形では、リポジトリの書き込み権限が無く、push が 403 で失敗していたため（選ばなかった案: 無効にするだけ。毎日の追加が止まる） | ルーティンの設定 |
| 2026-12-24 | フレームワークの例の説明は verify.mjs の先頭コメントに書き、スニペットと同じ読み取りで索引に載せる。返答はファイルごとの見出しつきで、package-lock.json は載せない | 読み取りの決まりを1つに保てる。ロックファイルは長く、読む側の役に立たない。選ばなかった案: 題材ごとに README を置く（同じ説明が2か所になる） | connector/src/extract/framework.ts |
| 2026-12-26 | フレームワークの例は、コードの中身では検索に当てない。フレームワークを名指しした問いでは、版の番号と名前の一部（next）を手がかりから外す | 設定や定型の語に当たり、蔵書に無い問い（Server Actions、next/font）に無関係な例を返したため。選ばなかった案: 答えるとみなす下限を上げる（言語の問いの精度が下がる） | connector/src/search/engine.ts の indexDoc、query.ts の FRAMEWORK_NOISE |
| 2026-12-26 | content-audit の許可リスト（.contentallow）には、値の全体に当たる正規表現だけを書く | 部分に当たる形では、別の金額やアドレスまで見逃す。選ばなかった案: ファイルごと許可する | .contentallow |
| 2026-12-26 | 定期実行を2本とも週1回（月曜 08:00 と 09:00、日本時間）に下げる | 頻度を下げる指示。週1回は、以前の指示の下限（最低でも週に1回）から取った | scheduler（ルーティンの設定） |
| 2026-12-26 | コネクタの公開の準備は、固定トークンの門番（secure.ts）と Vercel Functions の入口（api/mcp.js）で作る。公開そのものはしない | 調査（docs/knowledge/2026-12-01-connector-deploy-auth.md）の推奨案。1人で使う非機密の蔵書に見合い、検査の本体を SDK に任せられる。選ばなかった案: 認証なしの秘密の URL、OAuth | connector/src/secure.ts、connector/api/mcp.js、connector/vercel.json |
