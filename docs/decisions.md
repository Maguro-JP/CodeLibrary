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
