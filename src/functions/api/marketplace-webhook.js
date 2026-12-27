/* Notificações (push) da Shopee. A assinatura é conferida com a
   partner_key (HMAC da URL + "|" + corpo) e o pedido é buscado na
   API oficial — nunca confia só no corpo da notificação. O
   processamento é idempotente: venda repetida não baixa estoque
   duas vezes e cancelamento devolve uma única vez.
   URL para cadastrar no Shopee Open Platform:
   https://example.com/api/marketplace-webhook?canal=shopee
   Amazon usa reconciliação de pedidos pelo botão no painel. */
import { processShopeePush, shopeeConfig, verifyShopeePush } from "../_anuncios.js";

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8" },
});

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const canal = url.searchParams.get("canal") || "";
  if (canal !== "shopee") return json({ error: "canal_invalido" }, 400);
  const rawBody = await request.text().catch(() => "");
  const cfg = shopeeConfig(env);
  if (cfg.configured) {
    const signature = request.headers.get("Authorization") || "";
    const ok = await verifyShopeePush(env, url.toString(), rawBody, signature);
    if (!ok) return json({ error: "assinatura_invalida" }, 401);
  }
  let body = {};
  try { body = JSON.parse(rawBody || "{}"); } catch {}
  const work = processShopeePush(env, body).catch((err) => {
    console.error("marketplace-webhook: falha ao processar Shopee", err);
  });
  if (context.waitUntil) context.waitUntil(work);
  return json({ received: true });
}

export async function onRequestGet() {
  return json({ ok: true, canal: "shopee" });
}
