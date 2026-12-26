import { cacheLife, cacheTag } from "next/cache";

export interface ProductList {
  names: string[];
  /** 読み込みのたびに変わる値。同じ値が続けば、キャッシュから返っていると分かる。 */
  loadId: string;
}

/** 商品の一覧。誰が見ても同じ内容なので、結果を覚えて使い回す。 */
export async function getProducts(): Promise<ProductList> {
  "use cache";
  cacheLife("hours"); // 覚えておく長さ
  cacheTag("products"); // 後から「商品の一覧だけ」を更新するための名札

  // 実際には、ここで DB や外部 API を読む
  return { names: ["りんご", "みかん"], loadId: crypto.randomUUID() };
}
