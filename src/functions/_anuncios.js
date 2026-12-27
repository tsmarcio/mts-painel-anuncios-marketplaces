/*
 * Guia Anúncios do painel MTS — Mercado Livre oficial + OLX assistido.
 *
 * Decisão do Marcio (2026-12-27): um local só no painel, UM produto
 * por vez e botões SEPARADOS por e-commerce. Nada de botão universal
 * nem publicação em massa: ele clica em [Mercado Livre] ou em [OLX]
 * naquele produto, revisa no popup e só então confirma naquele canal.
 *
 * Mercado Livre: integração oficial (OAuth 2.0 + PKCE, API de itens,
 * pedidos, perguntas e envios, notificações). Tokens ficam
 * CRIPTOGRAFADOS no D1 (AES-GCM); segredos só em variáveis do
 * Cloudflare (ML_CLIENT_ID / ML_CLIENT_SECRET). Sem essas variáveis
 * ou sem a autorização dele, a tela mostra "ligação pendente" — nunca
 * finge conectado nem publicado.
 *
 * OLX: a API oficial de anúncios não suporta computadores e
 * acessórios (só planos profissionais de Autos/autopeças/Agro/
 * Celulares), então para informática o fluxo é ASSISTIDO: o painel
 * prepara título/descrição/preço/fotos, ele publica na OLX e guarda
 * link/status aqui. Sem automação escondida nem scraping.
 *
 * Estoque é um só (o do painel): venda em qualquer canal baixa uma
 * única vez (travas por pedido no banco) e cancelamento devolve uma
 * única vez. Mudança de estoque no painel/site sincroniza/pausa o
 * anúncio do Mercado Livre quando ligado.
 */
/* Versão pública de referência: e-mail de venda é opcional e usa só
   variáveis de ambiente. Sem RESEND_API_KEY/MARKETPLACE_EMAIL_TO,
   nenhum e-mail é enviado e o restante funciona igual. */
async function sendMarketplaceEmail(env, { canal, ref, total }) {
  const key = String((env && env.RESEND_API_KEY) || "").trim();
  const to = String((env && env.MARKETPLACE_EMAIL_TO) || "").trim();
  if (!key || !to) return { skipped: "sem_configuracao" };
  const from = String(env.MARKETPLACE_EMAIL_FROM || "Painel <painel@example.com>");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: [to],
      subject: "Venda " + canal + " " + ref,
      text: "Venda aprovada em " + canal + " (" + ref + "), total R$ " + Number(total || 0).toFixed(2) + ". Confira em Pedidos no painel.",
    }),
  });
  return { ok: res.ok };
}

const ML_API = "https://api.mercadolibre.com";
const ML_AUTH = "https://auth.mercadolivre.com.br/authorization";
export const OLX_ANUNCIAR_URL = "https://www.olx.com.br/anunciar";
/* Configure PUBLIC_SITE_URL com o domínio público da sua loja.
   O valor abaixo é só exemplo e não aponta para nenhuma loja real. */
function siteUrl(env) {
  return String((env && env.PUBLIC_SITE_URL) || "https://example.com").replace(/\/+$/, "");
}

const nowIso = () => new Date().toISOString();
export const clean = (v, max) =>
  String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
export const cleanText = (v, max) =>
  String(v ?? "").replace(/\r\n?/g, "\n").replace(/[^\P{C}\n\t]/gu, " ").trim().slice(0, max);
const money = (v) => Math.round(Number(v || 0) * 100) / 100;
const int = (v, min, max) => Math.max(min, Math.min(max, Math.trunc(Number(v) || 0)));

/* ================= Banco (tabelas próprias, sem mexer nas atuais) ================= */

let tablesReady = null;
export async function ensureAnunciosTables(env) {
  if (!env || !env.DB) return false;
  if (!tablesReady) {
    tablesReady = (async () => {
      await env.DB.batch([
        env.DB.prepare(`CREATE TABLE IF NOT EXISTS marketplace_listings (
          id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL,
          channel TEXT NOT NULL,
          external_id TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'rascunho',
          title TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          price REAL NOT NULL DEFAULT 0,
          url TEXT NOT NULL DEFAULT '',
          category_id TEXT NOT NULL DEFAULT '',
          category_name TEXT NOT NULL DEFAULT '',
          condition_name TEXT NOT NULL DEFAULT 'new',
          brand TEXT NOT NULL DEFAULT '',
          model TEXT NOT NULL DEFAULT '',
          gtin TEXT NOT NULL DEFAULT '',
          gtin_exempt INTEGER NOT NULL DEFAULT 0,
          listing_type TEXT NOT NULL DEFAULT 'gold_special',
          shipping_mode TEXT NOT NULL DEFAULT 'me2',
          free_shipping INTEGER NOT NULL DEFAULT 0,
          weight REAL NOT NULL DEFAULT 0,
          width REAL NOT NULL DEFAULT 0,
          height REAL NOT NULL DEFAULT 0,
          length REAL NOT NULL DEFAULT 0,
          attributes_json TEXT NOT NULL DEFAULT '{}',
          pause_reason TEXT NOT NULL DEFAULT '',
          last_error TEXT NOT NULL DEFAULT '',
          expires_at TEXT NOT NULL DEFAULT '',
          published_at TEXT NOT NULL DEFAULT '',
          sold_qty INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT '',
          UNIQUE(product_id, channel)
        )`),
        env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_external
          ON marketplace_listings(channel, external_id) WHERE external_id <> ''`),
        env.DB.prepare(`CREATE TABLE IF NOT EXISTS marketplace_connection (
          id INTEGER PRIMARY KEY,
          channel TEXT NOT NULL DEFAULT 'mercadolivre',
          seller_id TEXT NOT NULL DEFAULT '',
          nickname TEXT NOT NULL DEFAULT '',
          access_token_enc TEXT NOT NULL DEFAULT '',
          refresh_token_enc TEXT NOT NULL DEFAULT '',
          token_expires_at TEXT NOT NULL DEFAULT '',
          scope TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pendente',
          last_error TEXT NOT NULL DEFAULT '',
          refresh_claim TEXT NOT NULL DEFAULT '',
          connected_at TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT ''
        )`),
        env.DB.prepare(`CREATE TABLE IF NOT EXISTS marketplace_oauth_states (
          state_hash TEXT PRIMARY KEY,
          code_verifier_enc TEXT NOT NULL DEFAULT '',
          expires_at TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT ''
        )`),
        env.DB.prepare(`CREATE TABLE IF NOT EXISTS marketplace_events (
          id TEXT PRIMARY KEY,
          channel TEXT NOT NULL DEFAULT 'mercadolivre',
          topic TEXT NOT NULL DEFAULT '',
          resource TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'recebido',
          detail TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT '',
          processed_at TEXT NOT NULL DEFAULT ''
        )`),
      ]);
      return true;
    })().catch((err) => { tablesReady = null; throw err; });
  }
  return tablesReady;
}

/* ================= Criptografia dos tokens (AES-GCM) ================= */

async function tokenKey(env) {
  const material = String(
    env.MARKETPLACE_TOKEN_KEY || env.ML_CLIENT_SECRET || env.ADMIN_PASSWORD || ""
  ).trim();
  if (!material) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode("mts-marketplace-tokens:" + material)
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encryptSecret(env, plain) {
  if (!plain) return "";
  const key = await tokenKey(env);
  if (!key) throw new Error("chave_criptografia_ausente");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(String(plain))
  );
  return "v1." + b64(iv) + "." + b64(cipher);
}
export async function decryptSecret(env, stored) {
  if (!stored) return "";
  const parts = String(stored).split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("token_formato_invalido");
  const key = await tokenKey(env);
  if (!key) throw new Error("chave_criptografia_ausente");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64(parts[1]) }, key, unb64(parts[2])
  );
  return new TextDecoder().decode(plain);
}
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const randomToken = (bytes = 32) =>
  b64(crypto.getRandomValues(new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/* ================= Configuração / ligação Mercado Livre ================= */

export function mlConfig(env) {
  const clientId = String((env && env.ML_CLIENT_ID) || "").trim();
  const clientSecret = String((env && env.ML_CLIENT_SECRET) || "").trim();
  const redirectUri = String((env && env.ML_REDIRECT_URI) || "").trim() ||
    siteUrl(env) + "/api/anuncios?acao=ml-callback";
  return { clientId, clientSecret, redirectUri, configured: !!(clientId && clientSecret) };
}

export async function mlConnectionStatus(env) {
  const cfg = mlConfig(env);
  let row = null;
  try {
    await ensureAnunciosTables(env);
    row = await env.DB.prepare(
      "SELECT seller_id, nickname, status, last_error, connected_at, token_expires_at FROM marketplace_connection WHERE id = 1"
    ).first();
  } catch {}
  const connected = !!(row && row.seller_id && row.status === "conectado");
  return {
    configured: cfg.configured,
    connected,
    sellerId: connected ? row.seller_id : "",
    nickname: connected ? row.nickname : "",
    status: !cfg.configured ? "pendente_configuracao"
      : connected ? "conectado" : "pendente_autorizacao",
    lastError: (row && row.last_error) || "",
    connectedAt: (row && row.connected_at) || "",
    redirectUri: cfg.redirectUri,
    webhookUrl: siteUrl(env) + "/api/mercadolivre-webhook",
  };
}

export async function createMlOAuthStart(env) {
  const cfg = mlConfig(env);
  if (!cfg.configured) return { error: "ml_nao_configurado" };
  await ensureAnunciosTables(env);
  const state = randomToken(24);
  const verifier = randomToken(48);
  const challengeBytes = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(verifier)
  );
  const challenge = b64(challengeBytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await env.DB.prepare(
    "DELETE FROM marketplace_oauth_states WHERE expires_at < ?"
  ).bind(nowIso()).run();
  await env.DB.prepare(
    `INSERT INTO marketplace_oauth_states (state_hash, code_verifier_enc, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).bind(
    await sha256Hex(state), await encryptSecret(env, verifier),
    new Date(Date.now() + 10 * 60 * 1000).toISOString(), nowIso()
  ).run();
  const url = new URL(ML_AUTH);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return { url: url.toString() };
}

async function mlTokenRequest(env, params, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const cfg = mlConfig(env);
  const res = await fetchImpl(ML_API + "/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: cfg.clientId, client_secret: cfg.clientSecret, ...params,
    }).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error("ml_token_" + res.status + ":" + clean(data.message || data.error || "", 160));
  }
  return data;
}

async function saveMlTokens(env, tokenData, seller) {
  const now = nowIso();
  const expires = new Date(Date.now() + (Number(tokenData.expires_in) || 21600) * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO marketplace_connection
     (id, channel, seller_id, nickname, access_token_enc, refresh_token_enc,
      token_expires_at, scope, status, last_error, refresh_claim, connected_at, updated_at)
     VALUES (1, 'mercadolivre', ?, ?, ?, ?, ?, ?, 'conectado', '', '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       seller_id = excluded.seller_id, nickname = excluded.nickname,
       access_token_enc = excluded.access_token_enc,
       refresh_token_enc = excluded.refresh_token_enc,
       token_expires_at = excluded.token_expires_at, scope = excluded.scope,
       status = 'conectado', last_error = '', refresh_claim = '',
       connected_at = CASE WHEN marketplace_connection.connected_at = ''
         THEN excluded.connected_at ELSE marketplace_connection.connected_at END,
       updated_at = excluded.updated_at`
  ).bind(
    String(seller.id || tokenData.user_id || ""), clean(seller.nickname, 80),
    await encryptSecret(env, tokenData.access_token),
    await encryptSecret(env, tokenData.refresh_token || ""),
    expires, clean(tokenData.scope, 200), now, now
  ).run();
}

export async function handleMlCallback(env, url, deps = {}) {
  const cfg = mlConfig(env);
  if (!cfg.configured) return { error: "ml_nao_configurado" };
  await ensureAnunciosTables(env);
  const code = clean(url.searchParams.get("code"), 300);
  const state = clean(url.searchParams.get("state"), 200);
  if (!code || !state) return { error: "ml_callback_incompleto" };
  const stateHash = await sha256Hex(state);
  const row = await env.DB.prepare(
    "SELECT * FROM marketplace_oauth_states WHERE state_hash = ?"
  ).bind(stateHash).first();
  // Estado é de uso único: apaga antes de trocar o código.
  await env.DB.prepare(
    "DELETE FROM marketplace_oauth_states WHERE state_hash = ?"
  ).bind(stateHash).run();
  if (!row || row.expires_at < nowIso()) return { error: "ml_estado_expirado" };
  const verifier = await decryptSecret(env, row.code_verifier_enc);
  const tokenData = await mlTokenRequest(env, {
    grant_type: "authorization_code", code,
    redirect_uri: cfg.redirectUri, code_verifier: verifier,
  }, deps);
  const fetchImpl = deps.fetchImpl || fetch;
  const meRes = await fetchImpl(ML_API + "/users/me", {
    headers: { Authorization: "Bearer " + tokenData.access_token, Accept: "application/json" },
  });
  const me = await meRes.json().catch(() => ({}));
  if (!meRes.ok || !me.id) throw new Error("ml_usuario_nao_confirmado");
  await saveMlTokens(env, tokenData, me);
  await addNotice(env, "Mercado Livre", "✅ Conta do Mercado Livre ligada ao painel",
    "A conta " + clean(me.nickname, 80) + " foi autorizada. Agora dá para anunciar um produto por vez pelo botão Mercado Livre.");
  return { ok: true, nickname: clean(me.nickname, 80) };
}

export async function disconnectMl(env) {
  await ensureAnunciosTables(env);
  await env.DB.prepare(
    `UPDATE marketplace_connection SET access_token_enc = '', refresh_token_enc = '',
     seller_id = '', nickname = '', status = 'pendente', refresh_claim = '', updated_at = ?
     WHERE id = 1`
  ).bind(nowIso()).run();
  return { ok: true };
}

/* Token válido, renovando uma vez só mesmo com chamadas ao mesmo
   tempo (o refresh token do ML é de uso único: quem ganha a trava
   renova; os outros esperam e leem o token novo). */
async function mlAccessToken(env, deps = {}) {
  await ensureAnunciosTables(env);
  const cfg = mlConfig(env);
  if (!cfg.configured) throw new Error("ml_nao_configurado");
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await env.DB.prepare(
      "SELECT * FROM marketplace_connection WHERE id = 1"
    ).first();
    if (!row || !row.access_token_enc || row.status !== "conectado") {
      throw new Error("ml_nao_conectado");
    }
    const expiresSoon = !row.token_expires_at ||
      new Date(row.token_expires_at).getTime() < Date.now() + 5 * 60 * 1000;
    if (!expiresSoon) return decryptSecret(env, row.access_token_enc);
    const claim = randomToken(12);
    const claimed = await env.DB.prepare(
      `UPDATE marketplace_connection SET refresh_claim = ?
       WHERE id = 1 AND (refresh_claim = '' OR updated_at < ?)`
    ).bind(claim, new Date(Date.now() - 60 * 1000).toISOString()).run();
    if (!claimed.meta || !claimed.meta.changes) {
      await new Promise((r) => setTimeout(r, 700));
      continue;
    }
    try {
      const refresh = await decryptSecret(env, row.refresh_token_enc);
      if (!refresh) throw new Error("ml_sem_refresh_token");
      const tokenData = await mlTokenRequest(env, {
        grant_type: "refresh_token", refresh_token: refresh,
      }, deps);
      await saveMlTokens(env, tokenData, { id: row.seller_id, nickname: row.nickname });
      return tokenData.access_token;
    } catch (err) {
      await env.DB.prepare(
        `UPDATE marketplace_connection SET refresh_claim = '', last_error = ?, updated_at = ?
         WHERE id = 1`
      ).bind(clean(err.message, 240), nowIso()).run();
      throw err;
    }
  }
  throw new Error("ml_token_renovando");
}

export function friendlyMlError(err, data) {
  const causes = data && Array.isArray(data.cause) ? data.cause : [];
  const parts = causes.map((c) => clean(c.message || c.code, 180)).filter(Boolean);
  const base = clean((data && (data.message || data.error)) || (err && err.message) || "erro", 240);
  const text = [base, ...parts].join(" · ");
  if (/ml_nao_configurado/.test(text)) return "Mercado Livre ainda não configurado no servidor (faltam as variáveis da aplicação).";
  if (/ml_nao_conectado/.test(text)) return "Conta do Mercado Livre ainda não ligada. Toque em Ligar conta e autorize.";
  if (/category/i.test(text)) return "Categoria recusada pelo Mercado Livre: " + text;
  if (/attribute|required|missing/i.test(text)) return "Falta campo exigido pela categoria: " + text;
  if (/picture|image/i.test(text)) return "Foto recusada pelo Mercado Livre: " + text;
  if (/price/i.test(text)) return "Preço recusado pelo Mercado Livre: " + text;
  if (/title/i.test(text)) return "Título recusado pelo Mercado Livre: " + text;
  return "Mercado Livre recusou: " + text;
}

async function mlFetch(env, path, options = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const token = deps.accessToken || await mlAccessToken(env, deps);
  const res = await fetchImpl(ML_API + path, {
    method: options.method || "GET",
    headers: {
      Authorization: "Bearer " + token, Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(friendlyMlError(null, data));
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}
async function mlPublicFetch(path, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const res = await fetchImpl(ML_API + path, { headers: { Accept: "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(friendlyMlError(null, data));
  return data;
}

/* ================= Produtos, fotos e validações ================= */

export async function getProduct(env, productId) {
  return env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(String(productId || "")).first();
}
export async function productPhotos(env, product) {
  const { results } = await env.DB.prepare(
    "SELECT image FROM product_images WHERE product_id = ? ORDER BY sort LIMIT 5"
  ).bind(product.id).all();
  let images = (results || []).map((r) => r.image).filter(Boolean);
  if (!images.length && product.image) images = [product.image];
  return images.slice(0, 5).map((image, index) => {
    if (image.startsWith("data:image/")) {
      return {
        display: "/api/produtos?foto=" + encodeURIComponent(product.id) + "&n=" + index,
        publicUrl: product.active
          ? siteUrl(env) + "/api/produtos?foto=" + encodeURIComponent(product.id) + "&n=" + index : "",
        uploaded: true,
      };
    }
    const display = image.startsWith("assets/") ? "/" + image : image;
    return {
      display,
      publicUrl: image.startsWith("assets/") ? siteUrl(env) + "/" + image
        : /^https:\/\//.test(image) ? image : "",
      uploaded: false,
    };
  });
}

export function defaultListingData(product, channel, existing) {
  const description = cleanText(
    product.detail_text || product.description || product.name, 6000
  );
  return {
    title: (existing && existing.title) || clean(product.name, channel === "olx" ? 90 : 60),
    description: (existing && existing.description) || description,
    price: existing && Number(existing.price) > 0 ? Number(existing.price) : Number(product.price),
    category_id: (existing && existing.category_id) || "",
    category_name: (existing && existing.category_name) || "",
    condition: (existing && existing.condition_name) || "new",
    brand: (existing && existing.brand) || "",
    model: (existing && existing.model) || "",
    gtin: (existing && existing.gtin) || "",
    gtin_exempt: !!(existing && existing.gtin_exempt),
    listing_type: (existing && existing.listing_type) || "gold_special",
    shipping_mode: (existing && existing.shipping_mode) || "me2",
    free_shipping: !!(existing && existing.free_shipping),
    weight: existing && Number(existing.weight) > 0 ? Number(existing.weight) : Number(product.weight || 0.5),
    width: existing && Number(existing.width) > 0 ? Number(existing.width) : Number(product.width || 20),
    height: existing && Number(existing.height) > 0 ? Number(existing.height) : Number(product.height || 10),
    length: existing && Number(existing.length) > 0 ? Number(existing.length) : Number(product.length || 30),
    attributes: safeJson(existing && existing.attributes_json, {}),
    url: (existing && existing.url) || "",
    expires_at: (existing && existing.expires_at) || "",
  };
}
export function safeJson(text, fallback) {
  try { return JSON.parse(text || "") || fallback; } catch { return fallback; }
}

export function validateListingData(product, channel, data, photos) {
  const errors = [];
  if (!product) return ["Produto não encontrado."];
  if (product.digital) {
    errors.push("Produto digital (APPJUS, IPTV, série e afins) fica fora desta etapa: as regras de categoria são outras.");
  }
  if (!(Number(product.stock) > 0)) errors.push("Estoque zerado: reponha o estoque antes de anunciar.");
  const title = clean(data.title, 200);
  const maxTitle = channel === "olx" ? 90 : 60;
  if (title.length < 3) errors.push("Título muito curto.");
  if (title.length > maxTitle) {
    errors.push("Título com " + title.length + " caracteres; o limite aqui é " + maxTitle + ". Encurte o título do anúncio (o nome do produto no site não muda).");
  }
  if (cleanText(data.description, 6000).length < 10) errors.push("Descrição muito curta: conte o que é, estado e o que acompanha.");
  const price = Number(data.price);
  if (!(price > 0) || price > 1000000) errors.push("Preço do canal inválido. Confira o valor já pensando em taxa e frete deste site.");
  if (channel === "mercadolivre") {
    if (!photos || !photos.length) errors.push("Foto obrigatória no Mercado Livre: coloque pelo menos 1 foto no produto.");
    else if (!photos.some((p) => p.publicUrl)) {
      errors.push("A foto precisa estar pública para o Mercado Livre buscar: deixe o produto aparecendo na loja ou use foto do site.");
    }
    if (!clean(data.category_id, 40)) errors.push("Escolha a categoria do Mercado Livre (use Sugerir categoria).");
    if (!clean(data.brand, 80)) errors.push("Informe a marca (se não tiver marca, escreva Sem marca).");
    if (!clean(data.model, 80)) errors.push("Informe o modelo.");
    if (!data.gtin_exempt && !/^\d{8,14}$/.test(clean(data.gtin, 20).replace(/\D/g, ""))) {
      errors.push("Informe o código de barras (GTIN/EAN) ou marque que o produto não tem código.");
    }
    for (const [field, label] of [["weight", "peso"], ["width", "largura"], ["height", "altura"], ["length", "comprimento"]]) {
      if (!(Number(data[field]) > 0)) errors.push("Informe " + label + " da embalagem para o envio.");
    }
  }
  return errors;
}

function listingShape(row) {
  if (!row) return null;
  return {
    id: row.id, product_id: row.product_id, channel: row.channel,
    external_id: row.external_id, status: row.status, title: row.title,
    description: row.description, price: Number(row.price), url: row.url,
    category_id: row.category_id, category_name: row.category_name,
    condition: row.condition_name, brand: row.brand, model: row.model,
    gtin: row.gtin, gtin_exempt: !!row.gtin_exempt,
    listing_type: row.listing_type, shipping_mode: row.shipping_mode,
    free_shipping: !!row.free_shipping,
    weight: Number(row.weight), width: Number(row.width),
    height: Number(row.height), length: Number(row.length),
    attributes: safeJson(row.attributes_json, {}),
    last_error: row.last_error, expires_at: row.expires_at,
    published_at: row.published_at, sold_qty: Number(row.sold_qty || 0),
    updated_at: row.updated_at,
  };
}

export async function listAnuncios(env, { q = "", canal = "todos", situacao = "todas", page = 1 } = {}) {
  await ensureAnunciosTables(env);
  const { results: products } = await env.DB.prepare(
    `SELECT id, server_id, name, price, stock, category, active, digital, updated_at,
       CASE WHEN image LIKE 'data:%' THEN 'data:image/' ELSE image END AS image,
       CASE WHEN card_image LIKE 'data:%' THEN 'data:image/' ELSE card_image END AS card_image
     FROM products ORDER BY sort, name`
  ).all();
  const { results: listings } = await env.DB.prepare(
    "SELECT * FROM marketplace_listings"
  ).all();
  const byKey = new Map((listings || []).map((l) => [l.product_id + ":" + l.channel, l]));
  const norm = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const query = norm(q);
  let items = (products || []).map((p) => {
    const ml = listingShape(byKey.get(p.id + ":mercadolivre"));
    const olx = listingShape(byKey.get(p.id + ":olx"));
    const photo = (p.card_image || p.image || "").startsWith("data:")
      ? "/api/produtos?foto=" + encodeURIComponent(p.id) + "&n=card"
      : (p.card_image || p.image || "").startsWith("assets/")
        ? "/" + (p.card_image || p.image) : (p.card_image || p.image || "");
    return {
      id: p.id, server_id: p.server_id, name: p.name, price: Number(p.price),
      stock: Number(p.stock), category: p.category, active: !!p.active,
      digital: !!p.digital, photo, mercadolivre: ml, olx,
    };
  });
  if (query) items = items.filter((p) => norm(p.name).includes(query));
  if (canal === "mercadolivre" || canal === "olx") {
    if (situacao !== "todas") {
      items = items.filter((p) => {
        const status = p[canal] ? p[canal].status : "sem_anuncio";
        return situacao === "sem_anuncio" ? status === "sem_anuncio" || status === "rascunho"
          : status === situacao;
      });
    }
  } else if (situacao !== "todas") {
    items = items.filter((p) =>
      [p.mercadolivre, p.olx].some((l) =>
        situacao === "sem_anuncio" ? !l || l.status === "rascunho" : l && l.status === situacao));
  }
  const total = items.length;
  const porPagina = 12;
  const pagina = Math.max(1, Math.min(Math.ceil(total / porPagina) || 1, int(page, 1, 10000)));
  return {
    items: items.slice((pagina - 1) * porPagina, pagina * porPagina),
    total, pagina, porPagina, paginas: Math.ceil(total / porPagina) || 1,
    connection: await mlConnectionStatus(env),
  };
}

async function getListing(env, productId, channel) {
  return env.DB.prepare(
    "SELECT * FROM marketplace_listings WHERE product_id = ? AND channel = ?"
  ).bind(productId, channel).first();
}

export async function getAnuncioDetalhe(env, productId, channel) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const existing = await getListing(env, productId, channel);
  const photos = await productPhotos(env, product);
  return {
    product: {
      id: product.id, name: product.name, price: Number(product.price),
      stock: Number(product.stock), category: product.category,
      active: !!product.active, digital: !!product.digital,
    },
    channel,
    listing: listingShape(existing),
    data: defaultListingData(product, channel, existing),
    photos: photos.map((p) => ({ display: p.display, public: !!p.publicUrl })),
    connection: channel === "mercadolivre" ? await mlConnectionStatus(env) : null,
    olxUrl: OLX_ANUNCIAR_URL,
  };
}

function cleanListingData(data, channel) {
  const attrs = {};
  if (data.attributes && typeof data.attributes === "object") {
    for (const [k, v] of Object.entries(data.attributes).slice(0, 60)) {
      const key = clean(k, 60).toUpperCase();
      const value = clean(v && typeof v === "object" ? (v.value_name || v.value_id || "") : v, 300);
      if (key && value) attrs[key] = value;
    }
  }
  return {
    title: clean(data.title, channel === "olx" ? 90 : 120),
    description: cleanText(data.description, 6000),
    price: money(data.price),
    category_id: clean(data.category_id, 40),
    category_name: clean(data.category_name, 200),
    condition: data.condition === "used" ? "used" : "new",
    brand: clean(data.brand, 80),
    model: clean(data.model, 80),
    gtin: clean(data.gtin, 20).replace(/\D/g, ""),
    gtin_exempt: !!data.gtin_exempt,
    listing_type: ["gold_pro", "gold_special", "free"].includes(data.listing_type)
      ? data.listing_type : "gold_special",
    shipping_mode: ["me2", "custom", "not_specified"].includes(data.shipping_mode)
      ? data.shipping_mode : "me2",
    free_shipping: !!data.free_shipping,
    weight: Math.max(0, Math.min(1000, Number(data.weight) || 0)),
    width: Math.max(0, Math.min(1000, Number(data.width) || 0)),
    height: Math.max(0, Math.min(1000, Number(data.height) || 0)),
    length: Math.max(0, Math.min(1000, Number(data.length) || 0)),
    attributes: attrs,
    url: clean(data.url, 500),
    expires_at: /^\d{4}-\d{2}-\d{2}$/.test(clean(data.expires_at, 10)) ? clean(data.expires_at, 10) : "",
  };
}

export async function saveListingDraft(env, productId, channel, rawData, statusOverride) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const existing = await getListing(env, productId, channel);
  const data = cleanListingData(rawData || {}, channel);
  const now = nowIso();
  const id = existing ? existing.id
    : channel + "-" + productId + "-" + Date.now().toString(36);
  const status = statusOverride || (existing ? existing.status : "rascunho");
  await env.DB.prepare(
    `INSERT INTO marketplace_listings
     (id, product_id, channel, external_id, status, title, description, price, url,
      category_id, category_name, condition_name, brand, model, gtin, gtin_exempt,
      listing_type, shipping_mode, free_shipping, weight, width, height, length,
      attributes_json, pause_reason, last_error, expires_at, published_at, sold_qty,
      created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_id, channel) DO UPDATE SET
       status = excluded.status, title = excluded.title,
       description = excluded.description, price = excluded.price,
       url = CASE WHEN excluded.url <> '' THEN excluded.url ELSE marketplace_listings.url END,
       category_id = excluded.category_id, category_name = excluded.category_name,
       condition_name = excluded.condition_name, brand = excluded.brand,
       model = excluded.model, gtin = excluded.gtin,
       gtin_exempt = excluded.gtin_exempt, listing_type = excluded.listing_type,
       shipping_mode = excluded.shipping_mode, free_shipping = excluded.free_shipping,
       weight = excluded.weight, width = excluded.width, height = excluded.height,
       length = excluded.length, attributes_json = excluded.attributes_json,
       expires_at = excluded.expires_at, updated_at = excluded.updated_at`
  ).bind(
    id, productId, channel, existing ? existing.external_id : "", status,
    data.title, data.description, data.price, data.url,
    data.category_id, data.category_name, data.condition, data.brand, data.model,
    data.gtin, data.gtin_exempt ? 1 : 0, data.listing_type, data.shipping_mode,
    data.free_shipping ? 1 : 0, data.weight, data.width, data.height, data.length,
    JSON.stringify(data.attributes), existing ? existing.pause_reason : "",
    existing ? existing.last_error : "", data.expires_at,
    existing ? existing.published_at : "", existing ? existing.sold_qty : 0,
    existing ? existing.created_at : now, now
  ).run();
  return { ok: true, listing: listingShape(await getListing(env, productId, channel)), data };
}

async function setListingFields(env, productId, channel, fields) {
  const allowed = ["external_id", "status", "url", "price", "title", "last_error",
    "pause_reason", "published_at", "expires_at", "sold_qty", "category_id", "category_name"];
  const sets = [], binds = [];
  for (const [key, value] of Object.entries(fields)) {
    if (!allowed.includes(key)) continue;
    sets.push(key + " = ?"); binds.push(value);
  }
  if (!sets.length) return;
  sets.push("updated_at = ?"); binds.push(nowIso(), productId, channel);
  await env.DB.prepare(
    "UPDATE marketplace_listings SET " + sets.join(", ") + " WHERE product_id = ? AND channel = ?"
  ).bind(...binds).run();
}

/* ================= Avisos (guia Avisos existente) ================= */

export async function addNotice(env, canal, titulo, mensagem) {
  try {
    const marker = "[anuncio:" + canal + ":" + titulo + "]";
    const existing = await env.DB.prepare(
      `SELECT id FROM support_messages WHERE tipo = ? AND mensagem LIKE ?
       AND created_at > ? LIMIT 1`
    ).bind(canal, "%" + marker + "%",
      new Date(Date.now() - 10 * 60 * 1000).toISOString()).first();
    if (existing) return;
    await env.DB.prepare(
      `INSERT INTO support_messages (tipo, nome, email, whatsapp, cidade, mensagem, lido, created_at)
       VALUES (?, ?, '', '', '', ?, 0, ?)`
    ).bind(canal, titulo, mensagem + "\n" + marker, nowIso()).run();
  } catch (err) {
    console.error("anuncios: falha ao gravar aviso", err);
  }
}

/* ================= OLX assistido ================= */

export async function olxSetStatus(env, productId, rawData, status) {
  const saved = await saveListingDraft(env, productId, "olx", rawData);
  if (saved.error) return saved;
  const data = saved.data;
  if (status === "publicado") {
    if (!/^https:\/\/(www\.)?olx\.com\.br\//.test(data.url)) {
      return { error: "Cole o link do anúncio publicado na OLX (começa com https://www.olx.com.br/)." };
    }
    await setListingFields(env, productId, "olx", {
      status, url: data.url, published_at: nowIso(), last_error: "",
    });
  } else if (["pausado", "encerrado", "rascunho"].includes(status)) {
    await setListingFields(env, productId, "olx", { status, last_error: "" });
  } else return { error: "status_invalido" };
  return { ok: true, listing: listingShape(await getListing(env, productId, "olx")) };
}

/* Marcar vendido na OLX: baixa uma única vez por chave da venda.
   Clique duplo/reenvio com a mesma chave devolve o pedido já criado
   sem baixar de novo. */
export async function olxMarkSold(env, productId, { qty, price, idempotencyKey, cliente } = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const quantity = int(qty, 0, 100000);
  if (quantity < 1) return { error: "Quantidade vendida inválida." };
  const key = clean(idempotencyKey, 80).replace(/[^A-Za-z0-9_-]/g, "");
  if (!key) return { error: "Falta a chave desta venda. Feche e abra o popup de novo." };
  const ref = "OLX-" + key;
  const existingOrder = await env.DB.prepare(
    "SELECT * FROM orders WHERE external_reference = ?"
  ).bind(ref).first();
  if (existingOrder) {
    return { ok: true, duplicate: true, ref, stock: Number(product.stock) };
  }
  const listing = await getListing(env, productId, "olx");
  if (!listing || !["publicado", "pausado"].includes(listing.status)) {
    return { error: "Primeiro guarde o anúncio da OLX como publicado (com o link)." };
  }
  const unitPrice = money(price || listing.price || product.price);
  if (!(unitPrice > 0)) return { error: "Preço da venda inválido." };
  const now = nowIso();
  const items = [{ id: product.server_id, productId: product.id, qty: quantity, name: product.name, price: unitPrice }];
  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO orders
     (external_reference, status, total, frete, items_json, cliente_json, payment_id,
      stock_decremented, origem, motivo, payment_method, payment_details_json,
      email_sent, created_at, updated_at)
     VALUES (?, 'baixado', ?, 0, ?, ?, ?, 1, 'olx', ?, 'OLX', ?, 0, ?, ?)`
  ).bind(
    ref, money(unitPrice * quantity), JSON.stringify(items),
    JSON.stringify({ nome: clean(cliente, 120) }),
    listing.url || "", "Venda pela OLX — " + product.name,
    JSON.stringify({ canal: "olx", anuncio: listing.url || "" }), now, now
  ).run();
  if (!inserted.meta || !inserted.meta.changes) {
    const fresh = await getProduct(env, productId);
    return { ok: true, duplicate: true, ref, stock: Number(fresh.stock) };
  }
  const updated = await env.DB.prepare(
    `UPDATE products SET stock = stock - ?,
       active = CASE WHEN stock - ? <= 0 THEN 0 ELSE active END, updated_at = ?
     WHERE id = ? AND stock >= ?`
  ).bind(quantity, quantity, now, product.id, quantity).run();
  if (!updated.meta || !updated.meta.changes) {
    await env.DB.prepare("DELETE FROM orders WHERE external_reference = ?").bind(ref).run();
    return { error: "Estoque insuficiente: tem " + Number(product.stock) + " e a venda é de " + quantity + "." };
  }
  const remaining = Number(product.stock) - quantity;
  await setListingFields(env, productId, "olx", {
    sold_qty: Number(listing.sold_qty || 0) + quantity,
    status: remaining <= 0 ? "vendido" : listing.status,
    last_error: "",
  });
  await addNotice(env, "OLX", "🛒 Venda na OLX: " + product.name,
    quantity + "x " + product.name + " vendido(s) na OLX. Estoque baixado uma vez (restam " +
    remaining + "). Confira/pausa o anúncio no Mercado Livre e no site se zerou.");
  // Estoque mudou: sincroniza o Mercado Livre (se ligado), sem travar a venda.
  await syncMlStock(env, [product.id]).catch(() => {});
  return { ok: true, ref, stock: remaining, saiuDaVenda: remaining <= 0 };
}

/* ================= Mercado Livre: categoria/atributos ================= */

export async function mlCategorySuggestions(env, query, deps = {}) {
  const q = clean(query, 120);
  if (q.length < 3) return { error: "Escreva o nome do produto para sugerir a categoria." };
  const data = await mlPublicFetch(
    "/sites/MLB/domain_discovery/search?limit=6&q=" + encodeURIComponent(q), deps
  );
  const list = Array.isArray(data) ? data : [];
  return {
    categories: list.map((c) => ({
      id: c.category_id || c.id || "",
      name: c.category_name || c.name || "",
      domain: c.domain_name || "",
    })).filter((c) => c.id),
  };
}

export async function mlCategoryAttributes(env, categoryId, deps = {}) {
  const id = clean(categoryId, 40);
  if (!/^MLB\d+$/.test(id)) return { error: "Categoria inválida." };
  const [category, attrs] = await Promise.all([
    mlPublicFetch("/categories/" + id, deps),
    mlPublicFetch("/categories/" + id + "/attributes", deps),
  ]);
  const required = (Array.isArray(attrs) ? attrs : [])
    .filter((a) => a.tags && (a.tags.required || a.tags.new_required || a.tags.conditional_required))
    .map((a) => ({
      id: a.id, name: a.name,
      required: !!(a.tags.required || a.tags.new_required),
      conditional: !!a.tags.conditional_required,
      values: (a.values || []).slice(0, 80).map((v) => v.name).filter(Boolean),
    }));
  return {
    category: {
      id, name: category.name || "",
      listingAllowed: category.listing_allowed !== false,
      maxTitleLength: Number(category.max_title_length || 60),
      path: (category.path_from_root || []).map((p) => p.name).join(" › "),
    },
    attributes: required,
  };
}

/* ================= Mercado Livre: publicar/atualizar ================= */

export function buildMlPayload(product, data, photos) {
  const attributes = [];
  const push = (id, valueName) => {
    if (valueName) attributes.push({ id, value_name: String(valueName) });
  };
  push("BRAND", data.brand);
  push("MODEL", data.model);
  if (data.gtin_exempt) push("EMPTY_GTIN_REASON", "O produto não tem código cadastrado");
  else push("GTIN", data.gtin);
  push("SELLER_SKU", product.id);
  push("ITEM_CONDITION", data.condition === "used" ? "Usado" : "Novo");
  for (const [id, value] of Object.entries(data.attributes || {})) {
    if (!attributes.some((a) => a.id === id)) push(id, value);
  }
  const dimensions = [
    Math.round(Number(data.length)), Math.round(Number(data.width)),
    Math.round(Number(data.height)),
  ].join("x") + "," + Math.round(Number(data.weight) * 1000);
  return {
    title: clean(data.title, 120),
    category_id: data.category_id,
    price: money(data.price),
    currency_id: "BRL",
    available_quantity: Math.max(1, Math.trunc(Number(product.stock))),
    buying_mode: "buy_it_now",
    condition: data.condition,
    listing_type_id: data.listing_type,
    pictures: (photos || []).filter((p) => p.publicUrl).slice(0, 10)
      .map((p) => ({ source: p.publicUrl })),
    attributes,
    seller_custom_field: product.id,
    shipping: {
      mode: data.shipping_mode,
      local_pick_up: true,
      free_shipping: !!data.free_shipping,
      dimensions,
    },
  };
}

export async function mlPublishOrUpdate(env, productId, rawData, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const saved = await saveListingDraft(env, productId, "mercadolivre", rawData);
  if (saved.error) return saved;
  const data = saved.data;
  const photos = await productPhotos(env, product);
  const errors = validateListingData(product, "mercadolivre", data, photos);
  if (errors.length) return { error: errors.join(" "), errors };
  const existing = await getListing(env, productId, "mercadolivre");
  const payload = buildMlPayload(product, data, photos);
  try {
    let item;
    if (existing && existing.external_id && existing.status !== "encerrado") {
      item = await mlFetch(env, "/items/" + encodeURIComponent(existing.external_id), {
        method: "PUT",
        body: {
          title: payload.title, price: payload.price,
          available_quantity: payload.available_quantity,
          pictures: payload.pictures, attributes: payload.attributes,
          shipping: payload.shipping,
        },
      }, deps);
    } else if (existing && existing.external_id && existing.status === "encerrado") {
      item = await mlFetch(env, "/items/" + encodeURIComponent(existing.external_id) + "/relist", {
        method: "POST",
        body: {
          price: payload.price, quantity: payload.available_quantity,
          listing_type_id: payload.listing_type_id,
        },
      }, deps);
    } else {
      // Valida antes de criar: erro de campo não cria anúncio pela metade.
      await mlFetch(env, "/items/validate", { method: "POST", body: payload }, deps)
        .catch((err) => { if (err.status && err.status !== 404) throw err; });
      item = await mlFetch(env, "/items", { method: "POST", body: payload }, deps);
    }
    const externalId = String(item.id || (existing && existing.external_id) || "");
    const status = item.status === "paused" ? "pausado"
      : item.status === "closed" ? "encerrado" : "publicado";
    await setListingFields(env, productId, "mercadolivre", {
      external_id: externalId, status,
      url: clean(item.permalink, 500) || (existing && existing.url) || "",
      price: money(item.price || data.price), title: clean(item.title || data.title, 200),
      published_at: (existing && existing.published_at) || nowIso(),
      pause_reason: "", last_error: "",
    });
    // Descrição vai em chamada separada na API do ML.
    try {
      const hasDescription = !!(existing && existing.external_id);
      await mlFetch(env, "/items/" + encodeURIComponent(externalId) + "/description", {
        method: hasDescription ? "PUT" : "POST",
        body: { plain_text: data.description },
      }, deps);
    } catch (err) {
      await setListingFields(env, productId, "mercadolivre", {
        last_error: "Anúncio criado/atualizado, mas a descrição falhou: " + clean(err.message, 240),
      });
      return {
        ok: true, warning: "Anúncio salvo no Mercado Livre, mas a descrição falhou. Toque em Atualizar para tentar de novo.",
        listing: listingShape(await getListing(env, productId, "mercadolivre")),
      };
    }
    return { ok: true, listing: listingShape(await getListing(env, productId, "mercadolivre")) };
  } catch (err) {
    await setListingFields(env, productId, "mercadolivre", {
      last_error: clean(err.message, 400),
    }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

export async function mlSetStatus(env, productId, action, deps = {}) {
  await ensureAnunciosTables(env);
  const existing = await getListing(env, productId, "mercadolivre");
  if (!existing || !existing.external_id) return { error: "Este produto ainda não tem anúncio no Mercado Livre." };
  const map = {
    pausar: ["paused", "pausado"], reativar: ["active", "publicado"],
    encerrar: ["closed", "encerrado"],
  };
  if (!map[action]) return { error: "acao_invalida" };
  if (action === "reativar") {
    const product = await getProduct(env, productId);
    if (!product || !(Number(product.stock) > 0)) return { error: "Estoque zerado: reponha antes de reativar." };
  }
  try {
    const item = await mlFetch(env, "/items/" + encodeURIComponent(existing.external_id), {
      method: "PUT", body: { status: map[action][0] },
    }, deps);
    await setListingFields(env, productId, "mercadolivre", {
      status: map[action][1], pause_reason: action === "pausar" ? "manual" : "",
      url: clean(item.permalink, 500) || existing.url, last_error: "",
    });
    return { ok: true, listing: listingShape(await getListing(env, productId, "mercadolivre")) };
  } catch (err) {
    await setListingFields(env, productId, "mercadolivre", { last_error: clean(err.message, 400) }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

export async function mlListExisting(env, deps = {}) {
  const status = await mlConnectionStatus(env);
  if (!status.connected) return { error: "Conta do Mercado Livre ainda não ligada." };
  const search = await mlFetch(env,
    "/users/" + encodeURIComponent(status.sellerId) + "/items/search?limit=50", {}, deps);
  const ids = (search.results || []).slice(0, 50);
  if (!ids.length) return { items: [] };
  const multi = await mlFetch(env, "/items?ids=" + ids.map(encodeURIComponent).join(","), {}, deps);
  const { results: linked } = await env.DB.prepare(
    "SELECT product_id, external_id FROM marketplace_listings WHERE channel = 'mercadolivre' AND external_id <> ''"
  ).all();
  const linkedMap = new Map((linked || []).map((l) => [l.external_id, l.product_id]));
  const items = (Array.isArray(multi) ? multi : [])
    .map((entry) => entry.body || entry)
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id), title: clean(item.title, 160),
      price: money(item.price), status: clean(item.status, 40),
      available_quantity: Number(item.available_quantity || 0),
      permalink: clean(item.permalink, 500),
      thumbnail: clean(item.thumbnail, 500),
      seller_sku: clean(item.seller_custom_field, 80),
      linked_product_id: linkedMap.get(String(item.id)) || "",
    }));
  return { items };
}

export async function mlLinkExisting(env, productId, externalId, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const id = clean(externalId, 40);
  if (!/^MLB\d+$/.test(id)) return { error: "Anúncio do Mercado Livre inválido." };
  const other = await env.DB.prepare(
    `SELECT product_id FROM marketplace_listings
     WHERE channel = 'mercadolivre' AND external_id = ? AND product_id <> ?`
  ).bind(id, productId).first();
  if (other) return { error: "Esse anúncio já está ligado a outro produto do painel." };
  const item = await mlFetch(env, "/items/" + encodeURIComponent(id), {}, deps);
  const existing = await getListing(env, productId, "mercadolivre");
  if (!existing) {
    await saveListingDraft(env, productId, "mercadolivre",
      defaultListingData(product, "mercadolivre", null));
  }
  const status = item.status === "paused" ? "pausado"
    : item.status === "closed" ? "encerrado" : "publicado";
  await setListingFields(env, productId, "mercadolivre", {
    external_id: id, status, url: clean(item.permalink, 500),
    price: money(item.price), title: clean(item.title, 200),
    category_id: clean(item.category_id, 40),
    published_at: clean(item.date_created, 40) || nowIso(), last_error: "",
  });
  return { ok: true, listing: listingShape(await getListing(env, productId, "mercadolivre")) };
}

/* Sincroniza estoque do painel -> anúncio ML ligado. Zerou: pausa
   (marcando o motivo). Voltou estoque e a pausa foi por estoque:
   reativa. Pausa manual dele nunca é desfeita sozinha. */
export async function syncMlStock(env, productIds, deps = {}) {
  try {
    await ensureAnunciosTables(env);
    const status = await mlConnectionStatus(env);
    if (!status.connected) return { skipped: true };
    let sql = `SELECT l.*, p.stock, p.name FROM marketplace_listings l
      JOIN products p ON p.id = l.product_id
      WHERE l.channel = 'mercadolivre' AND l.external_id <> ''
        AND l.status IN ('publicado', 'pausado')`;
    const binds = [];
    if (Array.isArray(productIds) && productIds.length) {
      sql += " AND l.product_id IN (" + productIds.map(() => "?").join(",") + ")";
      binds.push(...productIds);
    }
    const { results } = await env.DB.prepare(sql).bind(...binds).all();
    for (const listing of results || []) {
      const stock = Math.max(0, Math.trunc(Number(listing.stock)));
      try {
        if (stock <= 0 && listing.status === "publicado") {
          await mlFetch(env, "/items/" + encodeURIComponent(listing.external_id), {
            method: "PUT", body: { available_quantity: 0, status: "paused" },
          }, deps);
          await setListingFields(env, listing.product_id, "mercadolivre", {
            status: "pausado", pause_reason: "estoque", last_error: "",
          });
        } else if (stock > 0) {
          const body = { available_quantity: stock };
          const reactivate = listing.status === "pausado" && listing.pause_reason === "estoque";
          if (reactivate) body.status = "active";
          await mlFetch(env, "/items/" + encodeURIComponent(listing.external_id), {
            method: "PUT", body,
          }, deps);
          if (reactivate) {
            await setListingFields(env, listing.product_id, "mercadolivre", {
              status: "publicado", pause_reason: "", last_error: "",
            });
          }
        }
      } catch (err) {
        await setListingFields(env, listing.product_id, "mercadolivre", {
          last_error: "Sincronizar estoque: " + clean(err.message, 300),
        }).catch(() => {});
      }
    }
    return { ok: true, total: (results || []).length };
  } catch (err) {
    console.error("anuncios: sincronizar estoque ML falhou", err);
    return { error: clean(err.message, 240) };
  }
}

/* ================= Mercado Livre: pedidos/webhooks ================= */

async function mapOrderItems(env, order) {
  const items = [];
  let unmapped = [];
  for (const entry of order.order_items || []) {
    const item = entry.item || {};
    const qty = Math.max(1, Math.trunc(Number(entry.quantity) || 1));
    let product = null;
    if (item.id) {
      const listing = await env.DB.prepare(
        `SELECT p.* FROM marketplace_listings l JOIN products p ON p.id = l.product_id
         WHERE l.channel = 'mercadolivre' AND l.external_id = ?`
      ).bind(String(item.id)).first();
      product = listing || null;
    }
    if (!product && item.seller_sku) {
      product = await env.DB.prepare(
        "SELECT * FROM products WHERE id = ? OR server_id = ?"
      ).bind(String(item.seller_sku), String(item.seller_sku)).first();
    }
    if (!product) unmapped.push(clean(item.title || item.id, 120));
    items.push({
      id: product ? product.server_id : String(item.id || ""),
      productId: product ? product.id : "",
      qty, name: clean(item.title || (product && product.name) || item.id, 160),
      price: money(entry.unit_price),
      external_id: String(item.id || ""),
    });
  }
  return { items, unmapped };
}

async function decrementItems(env, items) {
  const now = nowIso();
  for (const item of items) {
    if (!item.productId) continue;
    await env.DB.prepare(
      `UPDATE products SET stock = MAX(stock - ?, 0),
         active = CASE WHEN stock - ? <= 0 THEN 0 ELSE active END, updated_at = ?
       WHERE id = ?`
    ).bind(item.qty, item.qty, now, item.productId).run();
  }
}
async function returnItems(env, items) {
  const now = nowIso();
  for (const item of items) {
    if (!item.productId) continue;
    await env.DB.prepare(
      `UPDATE products SET active = CASE WHEN stock <= 0 THEN 1 ELSE active END,
         stock = stock + ?, updated_at = ? WHERE id = ?`
    ).bind(item.qty, now, item.productId).run();
  }
}

export async function processMlOrder(env, order, deps = {}) {
  await ensureAnunciosTables(env);
  if (!order || !order.id) return { error: "pedido_invalido" };
  const ref = "ML-" + String(order.id);
  const { items, unmapped } = await mapOrderItems(env, order);
  const buyer = order.buyer || {};
  const cliente = {
    nome: clean([buyer.first_name, buyer.last_name].filter(Boolean).join(" ") || buyer.nickname, 120),
    email: clean(buyer.email, 120),
  };
  const total = money(order.total_amount || items.reduce((s, i) => s + i.price * i.qty, 0));
  const paid = order.status === "paid";
  const cancelled = ["cancelled", "invalid"].includes(order.status);
  const now = nowIso();
  const existing = await env.DB.prepare(
    "SELECT * FROM orders WHERE external_reference = ?"
  ).bind(ref).first();

  if (!existing) {
    const status = paid ? "baixado" : cancelled ? "cancelado" : "aguardando_pagamento";
    const inserted = await env.DB.prepare(
      `INSERT OR IGNORE INTO orders
       (external_reference, status, total, frete, items_json, cliente_json, payment_id,
        stock_decremented, origem, motivo, payment_method, payment_details_json,
        email_sent, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?, 'mercadolivre', ?, 'Mercado Livre', ?, 0, ?, ?)`
    ).bind(
      ref, status, total, JSON.stringify(items), JSON.stringify(cliente),
      String(order.id), paid && !unmapped.length ? 1 : 0,
      "Venda pelo Mercado Livre — pedido " + order.id,
      JSON.stringify({ canal: "mercadolivre", status_ml: order.status || "",
        shipment_id: order.shipping && order.shipping.id ? String(order.shipping.id) : "" }),
      clean(order.date_created, 40) || now, now
    ).run();
    if (inserted.meta && inserted.meta.changes && paid && !unmapped.length) {
      await decrementItems(env, items);
    }
    if (paid) await afterMlSale(env, ref, items, unmapped, total, cliente, deps);
    return { ok: true, ref, duplicate: !(inserted.meta && inserted.meta.changes) };
  }

  // Pedido já conhecido: só transições com trava mexem no estoque.
  if (paid && !existing.stock_decremented && !unmapped.length) {
    const claim = await env.DB.prepare(
      `UPDATE orders SET status = 'baixado', stock_decremented = 1, total = ?,
         items_json = ?, cliente_json = ?, updated_at = ?
       WHERE external_reference = ? AND stock_decremented = 0`
    ).bind(total, JSON.stringify(items), JSON.stringify(cliente), now, ref).run();
    if (claim.meta && claim.meta.changes) {
      await decrementItems(env, items);
      await afterMlSale(env, ref, items, unmapped, total, cliente, deps);
      return { ok: true, ref, baixou: true };
    }
    return { ok: true, ref, duplicate: true };
  }
  if (cancelled && existing.stock_decremented) {
    const claim = await env.DB.prepare(
      `UPDATE orders SET status = 'cancelado', stock_decremented = 0, updated_at = ?
       WHERE external_reference = ? AND stock_decremented = 1`
    ).bind(now, ref).run();
    if (claim.meta && claim.meta.changes) {
      const oldItems = safeJson(existing.items_json, []);
      await returnItems(env, oldItems);
      await addNotice(env, "Mercado Livre", "↩️ Venda cancelada no Mercado Livre",
        "Pedido " + order.id + " cancelado: itens devolvidos ao estoque uma única vez.");
      await syncMlStock(env, oldItems.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
      return { ok: true, ref, devolveu: true };
    }
    return { ok: true, ref, duplicate: true };
  }
  await env.DB.prepare(
    "UPDATE orders SET total = ?, updated_at = ? WHERE external_reference = ?"
  ).bind(total, now, ref).run();
  return { ok: true, ref, duplicate: true };
}

async function afterMlSale(env, ref, items, unmapped, total, cliente, deps) {
  const nomes = items.map((i) => i.qty + "x " + i.name).join(", ");
  if (unmapped.length) {
    await addNotice(env, "Mercado Livre", "⚠️ Venda no Mercado Livre sem vínculo no painel",
      "Pedido " + ref + ": " + nomes + ". Não baixei estoque porque o anúncio não está ligado a um produto. Ligue na guia Anúncios e confira o estoque.");
  } else {
    await addNotice(env, "Mercado Livre", "🛒 Venda no Mercado Livre: " + nomes,
      "Pedido " + ref + " pago. Estoque baixado uma única vez. Se zerou, pause/encerre na OLX e confira o site.");
    // E-mail uma vez só (trava email_sent), se o Resend estiver ligado.
    try {
      const claim = await env.DB.prepare(
        "UPDATE orders SET email_sent = 1 WHERE external_reference = ? AND email_sent = 0"
      ).bind(ref).run();
      if (claim.meta && claim.meta.changes) {
        const sent = await sendMarketplaceEmail(env, {
          canal: "Mercado Livre", ref, total, items, cliente,
        });
        if (!sent.ok) {
          await env.DB.prepare(
            "UPDATE orders SET email_sent = 0 WHERE external_reference = ?"
          ).bind(ref).run();
        }
      }
    } catch {}
    await syncMlStock(env, items.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
  }
}

export async function processMlNotification(env, body, deps = {}) {
  await ensureAnunciosTables(env);
  const topic = clean(body && body.topic, 60);
  const resource = clean(body && body.resource, 200);
  const cfg = mlConfig(env);
  if (cfg.configured && body && body.application_id &&
      String(body.application_id) !== cfg.clientId) {
    return { ignored: "outra_aplicacao" };
  }
  const eventId = clean(body && body._id, 80) ||
    (topic + ":" + resource + ":" + clean(body && body.sent, 40));
  await env.DB.prepare(
    `INSERT OR IGNORE INTO marketplace_events
     (id, channel, topic, resource, status, detail, created_at)
     VALUES (?, 'mercadolivre', ?, ?, 'recebido', '', ?)`
  ).bind(eventId, topic, resource, nowIso()).run();
  try {
    let result = { ok: true };
    if (topic === "orders_v2" && /^\/orders\/\d+$/.test(resource)) {
      const order = await mlFetch(env, resource, {}, deps);
      result = await processMlOrder(env, order, deps);
    } else if (topic === "items" && /^\/items\/MLB\d+$/.test(resource)) {
      const item = await mlFetch(env, resource, {}, deps);
      const listing = await env.DB.prepare(
        "SELECT * FROM marketplace_listings WHERE channel = 'mercadolivre' AND external_id = ?"
      ).bind(String(item.id)).first();
      if (listing) {
        const status = item.status === "paused" ? "pausado"
          : item.status === "closed" ? "encerrado" : "publicado";
        await setListingFields(env, listing.product_id, "mercadolivre", {
          status, url: clean(item.permalink, 500) || listing.url,
          price: money(item.price || listing.price),
          last_error: (item.sub_status || []).length
            ? "Mercado Livre: " + clean(item.sub_status.join(", "), 200) : "",
        });
        if (status !== "publicado") {
          await addNotice(env, "Mercado Livre", "⏸️ Anúncio " + status + " no Mercado Livre",
            clean(item.title, 140) + " ficou " + status + " no Mercado Livre. Confira na guia Anúncios.");
        }
      }
    } else if (topic === "questions" && /^\/questions\/\d+$/.test(resource)) {
      const question = await mlFetch(env, resource, {}, deps);
      await addNotice(env, "Mercado Livre", "💬 Pergunta nova no Mercado Livre",
        clean(question.text, 500) + (question.item_id ? " (anúncio " + question.item_id + ")" : ""));
    } else if (topic === "shipments" && /^\/shipments\/\d+$/.test(resource)) {
      const shipment = await mlFetch(env, resource,
        { headers: { "x-format-new": "true" } }, deps);
      await addNotice(env, "Mercado Livre", "🚚 Envio atualizado no Mercado Livre",
        "Envio " + resource.split("/").pop() + ": " +
        clean(shipment.status || shipment.substatus || "atualizado", 120) + ".");
    } else {
      result = { ignored: topic || "sem_topico" };
    }
    await env.DB.prepare(
      "UPDATE marketplace_events SET status = 'processado', processed_at = ? WHERE id = ?"
    ).bind(nowIso(), eventId).run();
    return result;
  } catch (err) {
    await env.DB.prepare(
      "UPDATE marketplace_events SET status = 'erro', detail = ?, processed_at = ? WHERE id = ?"
    ).bind(clean(err.message, 300), nowIso(), eventId).run().catch(() => {});
    throw err;
  }
}
