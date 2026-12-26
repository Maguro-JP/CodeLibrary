import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "use cache" を使うために必要。有効にすると、覚えると書いていない処理はリクエストのたびに実行される
  cacheComponents: true,
  // 新しく始めるときは、cacheComponents と一緒に有効にする（指定しないと、ビルドで警告が出る）
  partialPrefetching: true,
};

export default nextConfig;
