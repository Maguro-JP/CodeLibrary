// title: Next.js 16 の Cache Components と "use cache" で、覚える部分と毎回作る部分を1つのページに混ぜる
// tags: nextjs, Cache Components, use cache, cacheLife, cacheTag, revalidateTag, Suspense, Partial Prerendering
// version: Next.js 16.5.3 / React 19.3.1
// added: 2026-12-26
// 用途: 商品の一覧のように全員に同じ部分は "use cache" で覚えて最初の HTML に入れ、Cookie を使う部分だけを Suspense で後から届ける。データを変えたら、cacheTag で付けた名札を revalidateTag で指定して、その部分だけを更新する。
// 使い方: next.config.ts で cacheComponents を true にし、覚えたい関数の先頭に "use cache" を書く。npm ci && npm run verify で、ビルドしたサーバーを起動して、覚えること・人ごとに変わること・更新できることを確かめる（最後に OK を出す）。
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

function check(condition, message) {
  if (!condition) throw new Error(message);
}

/** 空いているポートを1つ選ぶ。 */
async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const token = randomUUID();
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: import.meta.dirname,
  env: { ...process.env, REVALIDATE_TOKEN: token },
  stdio: ["ignore", "ignore", "inherit"],
});

async function getPage(name) {
  const response = await fetch(origin, { headers: name ? { cookie: `name=${name}` } : {} });
  check(response.status === 200, `ページの状態コードが ${response.status} です`);
  const html = await response.text();
  return { html, loadId: html.match(/data-load-id="([^"]+)"/)?.[1] };
}

const revalidate = (authorization) => fetch(`${origin}/api/revalidate`, { method: "POST", headers: { authorization } });

try {
  for (let attempt = 0; ; attempt += 1) {
    if (await fetch(origin).then(() => true, () => false)) break;
    check(attempt < 100 && server.exitCode === null, "サーバーが起動しません");
    await sleep(100);
  }

  // 1. 覚えた部分は同じまま、Cookie を使う部分だけが人によって変わる
  const first = await getPage("Alice");
  const second = await getPage("Bob");
  check(first.loadId && first.loadId === second.loadId, "商品の一覧がキャッシュされていません");
  check(first.html.includes("こんにちは、Aliceさん") && second.html.includes("こんにちは、Bobさん"), "人ごとの部分が変わりません");

  // 2. 商品の一覧と fallback が先に届き、人ごとの部分はその後に届く
  const order = ["りんご", "読み込み中", "こんにちは、Aliceさん"].map((text) => first.html.indexOf(text));
  check(order[0] >= 0 && order[0] < order[1] && order[1] < order[2], `届く順番が違います: ${order}`);

  // 3. 合言葉が違うと更新できない
  check((await revalidate("Bearer wrong")).status === 401, "合言葉が違うのに更新できました");
  check((await getPage()).loadId === first.loadId, "更新していないのに一覧が変わりました");

  // 4. タグを指定して更新すると、読み直した内容に変わる（裏で読み直すので、変わるまで少し待つ）
  check((await revalidate(`Bearer ${token}`)).status === 200, "更新の呼び出しに失敗しました");
  let latest = first.loadId;
  for (let attempt = 0; attempt < 50 && latest === first.loadId; attempt += 1) {
    latest = (await getPage()).loadId;
    await sleep(100);
  }
  check(latest && latest !== first.loadId, "更新したのに一覧が変わりません");
  console.log("OK");
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  server.kill();
}
