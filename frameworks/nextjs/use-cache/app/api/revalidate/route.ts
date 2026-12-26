import { revalidateTag } from "next/cache";

/** 商品を変えたときに、外のシステム（管理画面や Webhook）から呼ぶ。誰でも呼べないよう、合言葉を確かめる。 */
export async function POST(request: Request): Promise<Response> {
  const token = process.env.REVALIDATE_TOKEN;
  if (!token || request.headers.get("authorization") !== `Bearer ${token}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // "max": 古い内容を返しながら、裏で読み直す。Server Action の中で、書いた本人にすぐ見せたいときは updateTag("products") を使う
  revalidateTag("products", "max");
  return Response.json({ revalidated: true });
}
