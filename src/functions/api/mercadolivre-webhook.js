/* Notificações do Mercado Livre (pedidos, anúncios, perguntas,
   envios). Responde 200 rápido e processa em segundo plano; o
   processamento busca o recurso na API oficial (nunca confia só no
   corpo da notificação) e é idempotente: venda repetida não baixa
   estoque duas vezes e cancelamento devolve uma única vez.
   URL para cadastrar na aplicação do Mercado Livre:
   https://SEU-DOMINIO/api/mercadolivre-webhook */
import { processMlNotification } from "../_anuncios.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  let body = {};
  try { body = await request.json(); } catch {}
  const work = processMlNotification(env, body).catch((err) => {
    console.error("mercadolivre-webhook: falha ao processar", err);
  });
  if (context.waitUntil) context.waitUntil(work);
  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
