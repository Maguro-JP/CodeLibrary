/**
 * 蔵書（コーパス）の型。索引の作成、検索、ツールの返答のすべてがこの型を共有する。
 * 省略可能なプロパティは使わず、値が無いときは空文字か null を入れる（扱いを1通りにするため）。
 */

export const LANGUAGE_IDS = [
  "python",
  "javascript",
  "typescript",
  "go",
  "rust",
  "java",
  "sql",
  "bash",
  "cpp",
  "csharp",
  "kotlin",
] as const;

export type LanguageId = (typeof LANGUAGE_IDS)[number];

/** 実際にビルドして確かめた例を置くフレームワーク。frameworks/<ID>/<題材>/ に対応する。 */
export const FRAMEWORK_IDS = ["nextjs", "tailwindcss"] as const;

export type FrameworkId = (typeof FRAMEWORK_IDS)[number];

/** 文書が属するもの（言語かフレームワーク）。絞り込みの language にはこの値を渡す。 */
export const SUBJECT_IDS = [...LANGUAGE_IDS, ...FRAMEWORK_IDS] as const;

export type SubjectId = LanguageId | FrameworkId;

/**
 * 文書の種類。
 * - cheatsheet: 早見表の1行（項目・書き方・補足）
 * - pitfall: つまずきやすい点の1項目
 * - note: 最新の流れ、方言の違いなど、その他の箇条書き1項目
 * - basics: 基本サンプル（ファイル全体、または番号つきの節）
 * - snippet: 単体で動く実用スニペット
 * - framework: フレームワークの例（設定とファイル一式で1件。ビルドと出力の検査で確かめる）
 */
export const DOC_KINDS = ["cheatsheet", "pitfall", "note", "basics", "snippet", "framework"] as const;

export type DocKind = (typeof DOC_KINDS)[number];

/** コードを実際に実行して確かめた記録。検証台帳（connector/verified.json）から写す。 */
export interface Verification {
  /** 検証したときのファイル内容の SHA-256。今の内容と一致するときだけ索引に載る。 */
  sha256: string;
  /** 検証した日（JST、YYYY-MM-DD）。 */
  verifiedAt: string;
  /** 検証に使った処理系の版（例: "go version go1.24.7 linux/amd64"）。 */
  toolchain: string;
}

/** 複数のファイルで1つの例になる文書の、ファイル1つ分。 */
export interface DocFile {
  /** 例のディレクトリからの相対パス。 */
  path: string;
  content: string;
}

/** 索引の1件。検索と取得の単位。 */
export interface Doc {
  /** 安定した ID。例: "python/snippet/retry"、"go/basics/3"、"rust/cheatsheet/所有権"。 */
  id: string;
  kind: DocKind;
  /** 言語の ID。種類が framework の文書では、フレームワークの ID。 */
  language: SubjectId;
  title: string;
  /** 説明文（補足、用途、つまずきやすい点の本文など）。 */
  summary: string;
  /** 早見表の「書き方」。実行はしていない記法のメモ。無ければ空文字。 */
  syntax: string;
  /** スニペットの「使い方」。無ければ空文字。 */
  usage: string;
  /** 実行して確かめたコード。無ければ空文字。 */
  code: string;
  /** 種類が framework のときのファイル一式（code は、これをつないだもの）。ほかの種類では空。 */
  files: DocFile[];
  /** code が、検証済みファイルの一部を抜き出したものなら true。 */
  codeIsExcerpt: boolean;
  /** 抜粋の場合の、ファイル全体の文書 ID。無ければ空文字。 */
  parentId: string;
  tags: string[];
  /**
   * 探すときの言葉。文書の本文とは違う言い回しで探す人のために、言い換えや質問の形を並べたもの。
   * languages/<言語>/search-terms.json（フレームワークは frameworks/<名前>/search-terms.json）から取る。検索にだけ使い、返答には出さない。
   */
  searchTerms: string[];
  /** 対象バージョンの表記。無ければ空文字。 */
  version: string;
  /** 追加日（JST、YYYY-MM-DD）。無ければ空文字。 */
  added: string;
  /** リポジトリのルートからの相対パス。 */
  sourcePath: string;
  /** 元ファイルでの開始行と終了行（1始まり、両端を含む）。ディレクトリを指す framework の文書では 0。 */
  startLine: number;
  endLine: number;
  /** code があるときは必ず入る。説明文だけの文書は null。 */
  verification: Verification | null;
}

/** 言語ごとの概要。languages/<言語>/README.md の冒頭から取る。フレームワークも、文書があれば同じ形で並べる。 */
export interface LanguageInfo {
  id: SubjectId;
  /** 表示名（例: "C++"）。 */
  name: string;
  /** 対象バージョンの表記。 */
  version: string;
  /** 用途の説明。 */
  purpose: string;
  /** 基本サンプルの実行コマンド。 */
  run: string;
  /** 実行コマンドへの補足（例: 「単一ファイルはコンパイル不要」）。無ければ空文字。 */
  runNote: string;
  /** 種類ごとの文書数。 */
  counts: Record<DocKind, number>;
}

export interface Corpus {
  schemaVersion: 1;
  languages: LanguageInfo[];
  docs: Doc[];
}

export function isLanguageId(value: string): value is LanguageId {
  return (LANGUAGE_IDS as readonly string[]).includes(value);
}

export function isFrameworkId(value: string): value is FrameworkId {
  return (FRAMEWORK_IDS as readonly string[]).includes(value);
}

export function isSubjectId(value: string): value is SubjectId {
  return isLanguageId(value) || isFrameworkId(value);
}
