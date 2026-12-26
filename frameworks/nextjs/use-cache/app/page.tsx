import { cookies } from "next/headers";
import { Suspense } from "react";
import { getProducts } from "./products";

export default function Page() {
  return (
    <main>
      {/* 覚えた結果を使うので、ビルドのときに HTML へ入り、すぐに表示される */}
      <Products />
      {/* 人によって違う部分。Suspense で囲むと、fallback を先に返し、中身はあとから届く。囲まないとビルドで失敗する */}
      <Suspense fallback={<p>読み込み中</p>}>
        <Greeting />
      </Suspense>
    </main>
  );
}

async function Products() {
  const { names, loadId } = await getProducts();
  return (
    <ul data-load-id={loadId}>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

async function Greeting() {
  // cookies() はリクエストごとに違うので、"use cache" の関数の中では呼べない
  const name = (await cookies()).get("name")?.value ?? "ゲスト";
  return <p>{`こんにちは、${name}さん`}</p>;
}
