# Next.js 16 の Cache Components と use cache

- 日付: 2026-12-26
- 語: nextjs,use cache,cacheTag,revalidateTag

## 情報
- `cacheComponents: true` を next.config.ts に書くと `"use cache"` が使える。`cacheLife` で長さ、`cacheTag` で名札を付ける（Context7 /vercel/next.js、2026-12-26 に確認。Next.js 16.5.3 で動かした）
- `revalidateTag(タグ, "max")` は古い内容を返しながら裏で読み直す。第2引数なしは非推奨。`updateTag` は Server Action の中だけで使え、次のリクエストから新しい内容になる（同上。updateTag は動かしていない）
- `cacheComponents` だけを有効にすると、`partialPrefetching` も指定するようビルドの警告が出る（16.5.3 で動かして確認）

## 知識
- 前提: Next.js 16 の App Router。Cookie などリクエストごとに違う値は、`"use cache"` の関数の中では読めない。Suspense で囲んだ部品で読む。囲まないとビルドが失敗する（どちらも壊した版で確認）
- 覚えているかは、読み込みのたびに変わる値（UUID など）を結果に入れ、2回取って同じかで分かる

## アルゴリズム
1. 全員に同じ部分を関数に分け、先頭に `"use cache"`、`cacheLife`、`cacheTag` を書く。
2. 人によって違う部分を Suspense で囲む。
3. データを変えた側から、Route Handler の `revalidateTag` を呼ぶ。合言葉を確かめる。
4. ビルドして起動し、2回の取得で同じ値、更新のあとに違う値になることを確かめる。
- 費用: ビルド 1 回と起動 1 回、十数秒。

## 技術
- 場所: `frameworks/nextjs/use-cache/`（app/、verify.mjs）
- テスト: `npm run verify`（ビルドして起動し、最後に OK を出す）

## 実装
- 成果物 8 の 2 本目に当てた。`verify.sh --frameworks` の出力は `PASS  frameworks/nextjs/use-cache`。`"use cache"` を消した版、Suspense を外した版、Cookie をキャッシュの中で読む版、`cacheTag` を消した版は、どれも失敗した
