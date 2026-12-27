/* Guia Anúncios do painel: Mercado Livre oficial + OLX assistido.
   Mesma sessão do painel (confirma no /api/admin?acao=status com o
   cookie de quem chamou), exceto o retorno do OAuth do Mercado
   Livre, que se protege com o state de uso único + PKCE. */
import {
  clean, createMlOAuthStart, disconnectMl, ensureAnunciosTables,
  getAnuncioDetalhe, handleMlCallback, listAnuncios,
  mlCategoryAttributes, mlCategorySuggestions, mlConnectionStatus,
  mlLinkExisting, mlListExisting, mlPublishOrUpdate, mlSetStatus,
  olxMarkSold, olxSetStatus, saveListingDraft,
} from "../_anuncios.js";

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
const erro = (msg, status = 400) => json({ error: msg }, status);

async function logado(request) {
  const cookie = request.headers.get("Cookie") || "";
  if (!cookie) return false;
  try {
    const url = new URL("/api/admin?acao=status", request.url);
    const r = await fetch(url, { headers: { Cookie: cookie } });
    const d = await r.json().catch(() => ({}));
    return d.logado === true;
  } catch { return false; }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const acao = url.searchParams.get("acao") || "lista";
  if (!env.DB) return erro("banco_indisponivel", 503);

  /* Retorno da autorização do Mercado Livre: volta para o painel
     com um recado simples na URL (sem código nem token na tela). */
  if (acao === "ml-callback") {
    try {
      const result = await handleMlCallback(env, url);
      const destino = new URL("/admin", url.origin);
      destino.searchParams.set("anuncios", result.ok ? "ml-ligado" : "ml-erro");
      return Response.redirect(destino.toString(), 302);
    } catch (err) {
      console.error("anuncios: callback ML falhou", err);
      const destino = new URL("/admin", url.origin);
      destino.searchParams.set("anuncios", "ml-erro");
      return Response.redirect(destino.toString(), 302);
    }
  }

  if (!(await logado(request))) return erro("nao_logado", 401);
  await ensureAnunciosTables(env);

  let body = {};
  if (request.method === "POST") body = await request.json().catch(() => ({}));
  const productId = clean(body.product_id || url.searchParams.get("produto"), 80);
  const channel = ["mercadolivre", "olx"].includes(body.channel || url.searchParams.get("canal"))
    ? (body.channel || url.searchParams.get("canal")) : "";

  try {
    if (acao === "lista" && request.method === "GET") {
      return json(await listAnuncios(env, {
        q: clean(url.searchParams.get("q"), 80),
        canal: clean(url.searchParams.get("canal"), 20) || "todos",
        situacao: clean(url.searchParams.get("situacao"), 30) || "todas",
        page: Number(url.searchParams.get("pagina")) || 1,
      }));
    }
    if (acao === "detalhe" && request.method === "GET") {
      if (!productId || !channel) return erro("dados_invalidos");
      const detalhe = await getAnuncioDetalhe(env, productId, channel);
      return detalhe.error ? erro(detalhe.error, 404) : json(detalhe);
    }
    if (acao === "salvar-rascunho" && request.method === "POST") {
      if (!productId || !channel) return erro("dados_invalidos");
      const r = await saveListingDraft(env, productId, channel, body.data || {});
      return r.error ? erro(r.error) : json({ ok: true, listing: r.listing });
    }
    /* OLX assistido: um produto por vez, status guardado no painel. */
    if (acao === "olx-status" && request.method === "POST") {
      if (!productId) return erro("dados_invalidos");
      const r = await olxSetStatus(env, productId, body.data || {}, clean(body.status, 30));
      return r.error ? erro(r.error) : json(r);
    }
    if (acao === "olx-vendido" && request.method === "POST") {
      if (!productId) return erro("dados_invalidos");
      const r = await olxMarkSold(env, productId, {
        qty: body.qty, price: body.price,
        idempotencyKey: body.idempotency_key, cliente: body.cliente,
      });
      return r.error ? erro(r.error) : json(r);
    }
    /* Mercado Livre: ligação da conta. */
    if (acao === "ml-status" && request.method === "GET") {
      return json({ connection: await mlConnectionStatus(env) });
    }
    if (acao === "ml-ligar" && request.method === "POST") {
      const r = await createMlOAuthStart(env);
      return r.error ? erro("Mercado Livre ainda não configurado no servidor: faltam ML_CLIENT_ID e ML_CLIENT_SECRET no Cloudflare.", 503) : json(r);
    }
    if (acao === "ml-desligar" && request.method === "POST") {
      return json(await disconnectMl(env));
    }
    if (acao === "ml-categorias" && request.method === "GET") {
      const r = await mlCategorySuggestions(env, url.searchParams.get("q") || "");
      return r.error ? erro(r.error) : json(r);
    }
    if (acao === "ml-atributos" && request.method === "GET") {
      const r = await mlCategoryAttributes(env, url.searchParams.get("categoria") || "");
      return r.error ? erro(r.error) : json(r);
    }
    if (acao === "ml-existentes" && request.method === "GET") {
      const r = await mlListExisting(env);
      return r.error ? erro(r.error) : json(r);
    }
    if (acao === "ml-vincular" && request.method === "POST") {
      if (!productId) return erro("dados_invalidos");
      const r = await mlLinkExisting(env, productId, body.external_id);
      return r.error ? erro(r.error) : json(r);
    }
    /* Publicar/atualizar UM produto, só depois da revisão no popup. */
    if (acao === "ml-publicar" && request.method === "POST") {
      if (!productId) return erro("dados_invalidos");
      const r = await mlPublishOrUpdate(env, productId, body.data || {});
      return r.error ? erro(r.error) : json(r);
    }
    if (acao === "ml-acao" && request.method === "POST") {
      if (!productId) return erro("dados_invalidos");
      const r = await mlSetStatus(env, productId, clean(body.acao_anuncio, 30));
      return r.error ? erro(r.error) : json(r);
    }
    return erro("acao_invalida");
  } catch (err) {
    console.error("anuncios: falha", err);
    return erro(clean(err.message, 400) || "Não consegui completar. Tente de novo.", 500);
  }
}
