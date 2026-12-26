import assert from "node:assert/strict";
import { test } from "node:test";
import { createEngine } from "../src/search/engine.ts";
import { parseQuery } from "../src/search/query.ts";
import { stem, tokenize, tokenizeTerms } from "../src/search/tokenize.ts";
import type { Corpus, Doc, DocKind, LanguageId } from "../src/types.ts";

test("トークン化: 英数字の複合語は、全体と部品の両方を出す", () => {
  assert.deepEqual(tokenize("os.Root"), ["os.root", "os", "root"]);
  assert.deepEqual(tokenize("Object.groupBy"), ["object.groupby", "object", "groupby", "group", "by"]);
  assert.deepEqual(tokenize("std::make_unique"), ["std::make_unique", "std", "make", "uniqu"]);
  assert.deepEqual(tokenize("HTTPServer x T 7"), ["httpserver", "http", "server"], "1文字のトークンは捨てる");
});

test("トークン化: 英単語は語尾をそろえる。文書と問いで同じ形になる", () => {
  for (const [a, b] of [["sorting", "sorted"], ["mutating", "mutate"], ["values", "value"], ["classes", "class"], ["errors", "error"], ["safely", "safe"], ["queries", "query"]]) {
    assert.equal(stem(a ?? ""), stem(b ?? ""), `${a} / ${b}`);
  }
  assert.equal(stem("string"), "string", "語尾を外すと母音が無くなる語は変えない");
  assert.equal(stem("class"), "class");
  assert.equal(stem("running"), "run", "重なった子音は1つにする");
  assert.equal(stem("os.root"), "os.root", "複合語は変えない");
});

test("トークン化: 2文字以上の演算子は、そのまま1語にする", () => {
  assert.deepEqual(tokenize("== と === の違い"), ["違", "==", "==="]);
  assert.deepEqual(tokenize("a?.b ?? c"), ["?.", "??"]);
  assert.deepEqual(tokenize("x := 1 // コメント ... -- **"), ["コメ", "メン", "ント", "コメント", ":="], "区切りや省略の記号は語にしない");
});

test("トークン化: 語ごとにまとめて返す（当たり具合を語の単位で数えるため）", () => {
  const terms = tokenizeTerms("os.Root でクリーンアップ");
  assert.deepEqual(terms.map((term) => [term.kind, term.raw, term.tokens.length]), [["ascii", "os.Root", 3], ["cjk", "クリーンアップ", 7]]);
});

test("トークン化: 日本語は文字の種類ごとに区切り、ひらがなは使わない", () => {
  assert.deepEqual(tokenize("パストラバーサルを防ぐ"), ["パス", "スト", "トラ", "ラバ", "バー", "ーサ", "サル", "パストラバーサル", "防"]);
  assert.deepEqual(tokenize("所有権の移動"), ["所有", "有権", "移動"]);
  assert.deepEqual(tokenize("書かない / 書き方"), ["書", "書", "方"], "活用が違っても同じ漢字で当たる");
  assert.deepEqual(tokenize("サーバー"), ["サー", "ーバ", "バー", "サーバ"], "語全体のトークンは語尾の長音を外す");
  assert.deepEqual(tokenize("つまずき"), [], "ひらがなだけの語はトークンにならない");
});

test("トークン化: 全角と記号つきの言語名をそろえる", () => {
  assert.deepEqual(tokenize("Ｃ＃ と C++ と .NET"), ["csharp", "cpp", "dotnet"]);
});

test("問いの解釈: 言語名は語全体で見分け、検索語からは外す", () => {
  assert.deepEqual(parseQuery("JavaScript 配列").languages, ["javascript"], "java と取り違えない");
  assert.deepEqual(parseQuery("JavaScript 配列").terms.map((term) => term.raw), ["配列"]);
  assert.deepEqual(parseQuery("C# の record").languages, ["csharp"]);
  assert.deepEqual(parseQuery("Node.js で非同期").languages, ["javascript"]);
  assert.deepEqual(parseQuery("Go と Rust のエラー処理").languages, ["go", "rust"]);
  assert.deepEqual(parseQuery("Next.js のキャッシュ").languages, ["nextjs"], "js だけを取り出して JavaScript とみなさない");
  assert.deepEqual(parseQuery("Vue.js のキャッシュ").languages, [], "言語名を含むだけの別の語は言語とみなさない");
  assert.deepEqual(parseQuery("シェルスクリプトで後始末").languages, ["bash"], "日本語の呼び名でも見分ける");
  assert.deepEqual(parseQuery("ジャバスクリプトの配列").languages, ["javascript"], "ジャバ（Java）と取り違えない");
});

test("問いの解釈: 同義語を足し、手がかりにならない語は外す", () => {
  const parsed = parseQuery("リトライの方法");
  assert.ok(parsed.weights.has("retry"), "日本語の語から英語の同義語を足す");
  assert.ok((parsed.weights.get("retry") ?? 1) < 1, "足した語は、書かれた語より軽く扱う");
  assert.deepEqual(parsed.terms.map((term) => term.raw), ["リトライ"], "「方法」は手がかりにならないので外す");
  assert.ok(parsed.terms[0]?.alternatives.some((tokens) => tokens.join() === "retry"));
  assert.deepEqual(parseQuery("how to sort an array without mutating it").terms.map((term) => term.raw), ["sort", "array", "mutating"]);

  assert.deepEqual(parseQuery("class constructor").languages, [], "constructor や __proto__ を言語名と取り違えない");
  assert.deepEqual(parseQuery("__proto__ toString").languages, []);
  assert.deepEqual(parseQuery("java.net.URL").languages, [], "java.net.URL は識別子。.NET とも Java とも取り違えない");
  assert.deepEqual(parseQuery("Kotlin when").terms.map((term) => term.raw), ["when"], "外す語しか残らないときは、その語を使う");
  assert.deepEqual(parseQuery("SQL WITH").terms.map((term) => term.raw), ["WITH"]);
  const altsOf = (query: string, raw: string): number => parseQuery(query).terms.find((term) => term.raw === raw)?.alternatives.length ?? 0;
  assert.equal(altsOf("std::mutex で排他", "std::mutex"), 0, "識別子の一部が同義語と同じでも、言い換えでは当てない");
  assert.ok(altsOf("std::mutex で排他", "排他") > 0);
  assert.ok(altsOf("file-based app", "file-based") > 0, "ハイフンでつないだ英語は、言い換えを使う");
  assert.equal(altsOf("パスワード", "パスワード"), 0, "カタカナ語が同義語（パス）を一部に含むだけでは、言い換えを使わない");
  assert.ok(!parseQuery("グループウェア").weights.has("loop"), "「グループ」の中の「ループ」を同義語として拾わない");
  assert.ok(altsOf("パス", "パス") > 0 && altsOf("サーバーのリトライ", "リトライ") > 0, "語全体が同じなら使う");

  const hiraganaOnly = parseQuery("つまずき");
  assert.ok(hiraganaOnly.terms.some((term) => term.tokens.includes("pitfall")), "ひらがなだけの語は、同義語を問いの語として扱う");
});

function doc(id: string, language: LanguageId, kind: DocKind, title: string, summary: string, code = ""): Doc {
  return {
    id, kind, language, title, summary, syntax: "", usage: "", code, files: [], codeIsExcerpt: false, parentId: "", tags: [], searchTerms: [], version: "", added: "",
    sourcePath: "x", startLine: 1, endLine: 1, verification: code === "" ? null : { sha256: "x", verifiedAt: "2026-12-01", toolchain: "t" },
  };
}

const CORPUS: Corpus = {
  schemaVersion: 1,
  languages: [],
  docs: [
    doc("go/cheatsheet/エラー", "go", "cheatsheet", "エラー", "例外ではなく戻り値で返す"),
    doc("rust/cheatsheet/エラー", "rust", "cheatsheet", "エラー", "Result と ? で呼び出し元へ伝播"),
    doc("rust/basics/4", "rust", "basics", "Result + ? 演算子", "", "fn parse() -> Result<i32, E> { Ok(1) }"),
    doc("python/snippet/retry", "python", "snippet", "リトライデコレーター", "失敗した処理を再試行する", "def retry(): pass"),
    doc("sql/cheatsheet/結合", "sql", "cheatsheet", "結合", "LEFT は相手が無い行も残す"),
  ],
};

const search = (query: string, extra: { language?: LanguageId; kinds?: DocKind[]; limit?: number; offset?: number } = {}) =>
  createEngine(CORPUS).search({ query, language: extra.language ?? null, kinds: extra.kinds ?? null, limit: extra.limit ?? 10, offset: extra.offset ?? 0 });

test("検索: 問いに言語名があり、その言語に答えがあれば、その言語だけを返す", () => {
  const result = search("Rust エラー");
  assert.equal(result.answerable, true);
  assert.deepEqual(result.detectedLanguages, ["rust"]);
  assert.ok(result.hits.length > 0 && result.hits.every((hit) => hit.doc.language === "rust"));
});

test("検索: 言語名が無ければ全言語から探し、同じ問いには同じ順で返す", () => {
  const first = search("エラー").hits.map((hit) => hit.doc.id);
  assert.ok(first.includes("go/cheatsheet/エラー") && first.includes("rust/cheatsheet/エラー"));
  assert.deepEqual(search("エラー").hits.map((hit) => hit.doc.id), first);
});

test("検索: 言語と種類で絞り込める。ページ分けは件数と続きの有無が合う", () => {
  assert.deepEqual(search("エラー", { language: "go" }).hits.map((hit) => hit.doc.id), ["go/cheatsheet/エラー"]);
  assert.ok(search("エラー", { kinds: ["basics"] }).hits.every((hit) => hit.doc.kind === "basics"));
  const all = search("エラー");
  const page1 = search("エラー", { limit: 1, offset: 0 });
  const page2 = search("エラー", { limit: 1, offset: 1 });
  assert.equal(page1.total, all.total);
  assert.deepEqual([page1.hits[0]?.doc.id, page2.hits[0]?.doc.id], all.hits.slice(0, 2).map((hit) => hit.doc.id));
});

test("検索: 日本語の問いが、同義語を通じて当たる", () => {
  assert.equal(search("retry").hits[0]?.doc.id, "python/snippet/retry");
  assert.equal(search("再試行したい").hits[0]?.doc.id, "python/snippet/retry");
});

test("検索: 蔵書に無い話題は「答えられない」と返し、近い候補は3件まで", () => {
  for (const query of ["Kubernetes の Ingress 設定", "React useEffect", "つ", "!!!", "   "]) {
    const result = search(query);
    assert.equal(result.answerable, false, query);
    assert.equal(result.total, result.hits.length, query);
    assert.ok(result.hits.length <= 3, query);
  }
});
