/*
 * Guia Anúncios do painel MTS — principais marketplaces do Brasil.
 *
 * Decisão do Marcio (2026-12-27): um local só no painel, UM produto
 * por vez e botões SEPARADOS por e-commerce. Nada de botão universal
 * nem publicação em massa: ele clica no canal escolhido naquele
 * produto, revisa no popup e só então confirma naquele canal.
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
 * Shopee e Amazon têm API oficial implementada (ligação pendente
 * até existir conta aprovada + credenciais nas variáveis do
 * Cloudflare). Magalu, Americanas, Casas Bahia, TikTok Shop, Shein,
 * KaBuM e Carrefour dependem de conta de vendedor aprovada e, sem
 * credencial/contrato, funcionam no modo ASSISTIDO completo (o
 * painel prepara, ele publica no site oficial e guarda link/ID/
 * status aqui) — nunca fingindo integração. Facebook Marketplace e
 * Enjoei não têm API pública oficial de anúncio: assistido.
 *
 * Estoque é um só (o do painel): venda em qualquer canal baixa uma
 * única vez (travas por pedido no banco) e cancelamento devolve uma
 * única vez. Mudança de estoque no painel/site sincroniza/pausa os
 * anúncios automáticos ligados (Mercado Livre, Shopee e Amazon).
 */
/* Versão pública de referência: e-mail de venda é opcional e usa só
   variáveis de ambiente. Sem RESEND_API_KEY/MARKETPLACE_EMAIL_TO,
   nenhum e-mail é enviado e o restante funciona igual. */
async function sendMarketplaceEmail(env, { canal, ref, total }) {
  const key = String((env && env.RESEND_API_KEY) || "").trim();
  const to = String((env && env.MARKETPLACE_EMAIL_TO) || "").trim();
  if (!key || !to) return { ok: false, motivo: "sem_configuracao" };
  const from = String(env.MARKETPLACE_EMAIL_FROM || "Painel <painel@example.com>");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: "Venda " + canal + " " + ref,
        text: "Venda aprovada em " + canal + " (" + ref + "), total R$ " +
          Number(total || 0).toFixed(2) + ". Confira em Pedidos no painel." }),
    });
    return { ok: res.ok };
  } catch { return { ok: false, motivo: "falha_envio" }; }
}

const ML_API = "https://api.mercadolibre.com";
const ML_AUTH = "https://auth.mercadolivre.com.br/authorization";
export const OLX_ANUNCIAR_URL = "https://www.olx.com.br/anunciar";
/* Configure PUBLIC_SITE_URL com o domínio público da sua loja. */
const SITE = "https://example.com";
/* ================= Canais (registro central) =================
   modo: automatico = API pronta no painel, aguardando ligar conta;
   assistido = painel prepara e ele confirma no site oficial;
   aprovacao = precisa conta de vendedor aprovada antes; enquanto
   não houver credencial/contrato, o popup funciona assistido. */
export const CHANNELS = [
  { id: "mercadolivre", name: "Mercado Livre", icon: "🟡", mode: "assistido",
    modeLabel: "Assistido simples · automático opcional", api: true, prefix: "ML",
    sellerUrl: "https://www.mercadolivre.com.br/anunciar", titleMax: 60,
    domains: ["mercadolivre.com.br"], idLabel: "Código do anúncio (MLB…)",
    requirement: "Não precisa ligar conta no painel: o caminho principal é assistido simples, igual à OLX — o painel prepara, você anuncia na página oficial do Mercado Livre e guarda o link aqui. A integração automática fica como opção secundária para o futuro.",
    feeNote: "Comissão por categoria e tipo de anúncio (Clássico/Premium); frete pode sair do preço. Use preço separado já com taxa e frete.",
    rules: ["Produto físico nesta etapa; digital fica fora.", "Foto pública, categoria, marca, modelo e GTIN (ou isenção) são exigidos.", "Peso e medidas da embalagem definem o envio."] },
  { id: "olx", name: "OLX", icon: "🟠", mode: "assistido",
    modeLabel: "Assistido", api: false, prefix: "OLX",
    sellerUrl: "https://www.olx.com.br/anunciar", titleMax: 90,
    domains: ["olx.com.br"], idLabel: "Código do anúncio na OLX",
    requirement: "Conta na OLX. A API oficial de anúncios não cobre informática, por isso o fluxo é assistido.",
    feeNote: "Plano/limite de anúncios e destaque variam por categoria e região; confira na OLX antes de publicar.",
    rules: ["Novo e usado são aceitos.", "O painel prepara título/descrição; você publica lá e guarda o link aqui.", "Vendeu lá? Marque vendido aqui para baixar o estoque uma vez."] },
  { id: "shopee", name: "Shopee", icon: "🟧", mode: "assistido",
    modeLabel: "Assistido simples · automático opcional", api: true, prefix: "SHOPEE",
    sellerUrl: "https://seller.shopee.com.br/", titleMax: 120,
    domains: ["shopee.com.br"], idLabel: "ID do item na Shopee",
    requirement: "Caminho principal assistido, sem ligar conta no painel: você anuncia na Central do Vendedor da Shopee e guarda o link aqui. Automático opcional exigiria loja empresa aprovada + app no Shopee Open Platform autorizado.",
    feeNote: "Comissão e taxa de envio variam por categoria, faixa de preço e campanhas; confira na Central do Vendedor e use preço separado.",
    rules: ["Categoria numérica, marca, condição, peso/medidas e canal de envio são exigidos pela API.", "Vendedor CNPJ pode precisar de NF-e para liberar o envio.", "Digital fica fora desta etapa."] },
  { id: "amazon", name: "Amazon", icon: "🟦", mode: "assistido",
    modeLabel: "Assistido simples · automático opcional", api: true, prefix: "AMAZON",
    sellerUrl: "https://sellercentral.amazon.com.br/", titleMax: 200,
    domains: ["amazon.com.br"], idLabel: "SKU / ASIN na Amazon",
    requirement: "Caminho principal assistido, sem ligar conta no painel: você anuncia no Seller Central da Amazon e guarda o link/SKU aqui. Automático opcional exigiria conta Professional + aplicação SP-API autorizada.",
    feeNote: "Plano Professional tem mensalidade e a comissão varia por categoria; confira no Seller Central e use preço separado.",
    rules: ["A Amazon usa catálogo: tipo de produto, marca, GTIN/EAN (ou isenção aprovada) e atributos da categoria podem ser exigidos.", "Oferta pausada = quantidade zero; encerrar remove a oferta.", "Digital fica fora desta etapa."] },
  { id: "magalu", name: "Magalu", icon: "🔵", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "MAGALU",
    sellerUrl: "https://marketplace.magalu.com/", titleMax: 100, newOnly: true,
    domains: ["magazineluiza.com.br", "magalu.com.br"], idLabel: "SKU / código no Magalu",
    requirement: "CNPJ ativo há mais de 3 meses (MEI pode), NF-e em toda venda e conta aprovada no Magalu Marketplace. Integração oficial depende de credencial da conta aprovada; até lá, assistido.",
    feeNote: "Sem mensalidade: comissão de referência de 18% (promoção de vendedor novo pode baixar) mais tarifa fixa por item; confira a tabela do seu contrato e use preço separado.",
    rules: ["Produto novo com nota fiscal.", "Ficha completa: categoria, marca, EAN, fotos, peso/medidas e prazo de postagem.", "Digital e usado ficam fora."] },
  { id: "americanas", name: "Americanas", icon: "🔴", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "AMERICANAS",
    sellerUrl: "https://marketplace.americanas.com.br/", titleMax: 100,
    domains: ["americanas.com.br"], idLabel: "SKU / código na Americanas",
    requirement: "CNPJ ativo com CNAE de varejista, NF-e, conta corrente da empresa e conta aprovada (confirme a aceitação de MEI no cadastro). Integração oficial depende de credencial da conta aprovada; até lá, assistido.",
    feeNote: "Sem mensalidade: comissão por categoria (referência de mercado entre 12% e 19%); confira a tabela do seu contrato e use preço separado.",
    rules: ["Usado pode, desde que o anúncio diga claramente que é usado/seminovo.", "Ficha completa: categoria, marca, EAN, fotos, peso/medidas e prazo.", "Eletrônico com Wi-Fi/Bluetooth exige código de homologação ANATEL no cadastro.", "Digital fica fora desta etapa."] },
  { id: "casasbahia", name: "Casas Bahia", icon: "🟦", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "CASASBAHIA",
    sellerUrl: "https://marketplace.grupocasasbahia.com.br/", titleMax: 100,
    domains: ["casasbahia.com.br"], idLabel: "SKU / código nas Casas Bahia",
    requirement: "CNPJ ativo (MEI aceito), NF-e, conta bancária da empresa e aprovação do Grupo Casas Bahia (um cadastro vende em Casas Bahia, Ponto e Extra). Integração oficial depende de credencial da conta aprovada; até lá, assistido.",
    feeNote: "Sem taxa para anunciar: comissão por categoria (informática em torno de 18,5% na tabela publicada; faixa geral de 18,5% a 21%); confira no contrato e use preço separado.",
    rules: ["Usado pode, declarado no campo de condição do cadastro.", "Ficha completa: categoria, marca, EAN, fotos, peso/medidas e prazo.", "Digital fica fora desta etapa."] },
  { id: "tiktok", name: "TikTok Shop", icon: "⚫", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "TIKTOK",
    sellerUrl: "https://seller-br.tiktok.com/", titleMax: 120, newOnly: true,
    domains: ["tiktok.com", "tiktokshop.com"], idLabel: "ID do produto no TikTok Shop",
    requirement: "Loja com CNPJ (MEI aceito), NF-e e análise da Central do Vendedor. API oficial é via Partner Center com app revisado; sem app/credencial, assistido.",
    feeNote: "Comissão por faixa de preço mais taxa do programa de envio; confira as taxas atuais na Central do Vendedor e use preço separado.",
    rules: ["Usado só para vendedores convidados em categorias específicas; trate como produto novo.", "Marca pode exigir autorização.", "Digital/cupom fica fora."] },
  { id: "shein", name: "Shein", icon: "⬛", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "SHEIN",
    sellerUrl: "https://seller-br.shein.com/homepage/", titleMax: 120, newOnly: true,
    domains: ["shein.com"], idLabel: "SKU / código na Shein",
    requirement: "Pré-cadastro de empresa com documentação e aprovação. Não há API pública oficial direta localizada; integração é via ERP/hub parceiro. Até lá, assistido.",
    feeNote: "Comissão por categoria sobre o preço final; confira no portal de vendedores e use preço separado.",
    rules: ["Eletrônicos/gadgets são categoria secundária: confira se o item é aceito.", "Produto novo, com fotos, variações, peso/medidas e NF-e.", "Digital e usado ficam fora."] },
  { id: "facebook", name: "Facebook Marketplace", icon: "🔷", mode: "assistido",
    modeLabel: "Assistido", api: false, prefix: "FACEBOOK",
    sellerUrl: "https://www.facebook.com/marketplace/create/item", titleMax: 140,
    domains: ["facebook.com"], idLabel: "Código do anúncio no Facebook",
    requirement: "Conta pessoal do Facebook. Não há API oficial pública para publicar no Marketplace; o painel prepara e você publica lá.",
    feeNote: "Venda local/retirada é negociada com o comprador; confira as condições na tela do Facebook antes de fechar.",
    rules: ["Bom para usado e giro local no Rio, com retirada combinada.", "Fotos, título, preço, categoria, condição e localização são pedidos lá.", "Digital/serviço não é o formato do canal."] },
  { id: "kabum", name: "KaBuM", icon: "🟣", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "KABUM",
    sellerUrl: "https://www.kabum.com.br/hotsite/marketplace/", titleMax: 100, newOnly: true,
    domains: ["kabum.com.br"], idLabel: "SKU / código no KaBuM",
    requirement: "CNPJ ativo há pelo menos 3 meses, NF-e, estoque físico e contrato aprovado. API oficial (Mirakl) usa chave da loja aprovada; sem chave, assistido.",
    feeNote: "Comissão de 18% nos departamentos, conforme página/manual do marketplace; confira no contrato e use preço separado.",
    rules: ["Só produto novo de tecnologia/games, com estoque físico (sem dropshipping).", "EAN, ficha, atributos, imagens e peso/medidas são exigidos.", "Digital e usado ficam fora."] },
  { id: "carrefour", name: "Carrefour", icon: "🟩", mode: "aprovacao",
    modeLabel: "Assistido · requer conta aprovada lá", api: false, prefix: "CARREFOUR",
    sellerUrl: "https://marketplace.carrefour.com.br/login", titleMax: 100, newOnly: true,
    domains: ["carrefour.com.br"], idLabel: "SKU / código no Carrefour",
    requirement: "CNPJ ativo, NF-e, entrega para todo o Brasil e aprovação no marketplace. Conexão direta/integrador usa credencial da loja aprovada; sem credencial, assistido.",
    feeNote: "Comissão de 16% para todas as categorias, conforme página oficial; confira no contrato e use preço separado.",
    rules: ["Produto novo com NF-e e homologações quando exigidas.", "EAN/GTIN, ficha, fotos, peso/medidas e prazo são exigidos.", "Digital e usado ficam fora."] },
  { id: "enjoei", name: "Enjoei", icon: "🟪", mode: "assistido",
    modeLabel: "Assistido", api: false, prefix: "ENJOEI",
    sellerUrl: "https://www.enjoei.com.br/c/vale-a-pena-vender-no-enjoei", titleMax: 80,
    domains: ["enjoei.com.br"], idLabel: "Código do anúncio no Enjoei",
    requirement: "Conta de pessoa física (18+, CPF e conta bancária no mesmo CPF). Sem API pública oficial de vendedor; assistido.",
    feeNote: "Modo Grátis, Clássico ou Turbinado muda comissão/exposição; confira na sua lojinha e use preço separado.",
    rules: ["Novo e usado são o coração do canal; eletrônico quebrado não é aceito.", "Preço mínimo e regras de envio do Enjoei valem lá.", "Digital fica fora."] },
];
/* Direto/interligado: o assistido funciona para todos; o direto só
   onde há API oficial viável e depois de ligar a conta. */
const DIRECT_INFO = {
  mercadolivre: { direct: "possivel",
    falta: "Para interligar: criar a aplicação no DevCenter do Mercado Livre, guardar ML_CLIENT_ID e ML_CLIENT_SECRET nas variáveis do Cloudflare, cadastrar redirect/webhook e você autorizar a conta uma vez em Ligar conta. Depois, testar com 1 produto." },
  olx: { direct: "so-assistido",
    falta: "Só assistido: a API oficial de anúncios da OLX não cobre informática (só planos profissionais de Autos, autopeças, Agro e Celulares)." },
  shopee: { direct: "possivel",
    falta: "Para interligar: loja de empresa aprovada na Shopee (documentos da empresa e ao menos 1 pedido nos últimos 30 dias), criar app Seller In-house no Shopee Open Platform, guardar SHOPEE_PARTNER_ID e SHOPEE_PARTNER_KEY no Cloudflare, cadastrar redirect/push e você autorizar a loja. Depois, testar com 1 produto." },
  amazon: { direct: "possivel",
    falta: "Para interligar: conta de vendedor Professional, criar aplicação privada SP-API, guardar AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET, AMAZON_REFRESH_TOKEN e AMAZON_SELLER_ID no Cloudflare. Depois, testar com 1 produto." },
  magalu: { direct: "aprovacao",
    falta: "Direto só depois de conta aprovada (CNPJ há mais de 3 meses, NF-e) e aplicação oficial criada (ID Magalu, client_id/client_secret, OAuth com consentimento do lojista, webhook HTTPS assinado) guardada no servidor. Até lá, assistido pronto." },
  americanas: { direct: "aprovacao",
    falta: "Direto não confirmado: não há portal oficial público de API da Americanas localizado; depende de a conta aprovada receber documentação/credencial oficial ou integradora homologada. Até lá, assistido pronto." },
  casasbahia: { direct: "aprovacao",
    falta: "Direto só depois de conta aprovada no Grupo Casas Bahia (CNPJ, NF-e), app criado no portal de desenvolvedores, homologação dos serviços e token do lojista guardado no servidor. Até lá, assistido pronto." },
  tiktok: { direct: "aprovacao",
    falta: "Direto só depois de loja aprovada (CNPJ/MEI, NF-e, análise) e app revisado no TikTok Shop Partner Center com credenciais guardadas no servidor. Até lá, assistido pronto." },
  shein: { direct: "so-assistido",
    falta: "Só assistido por aqui: não há API pública oficial direta localizada; integração é via ERP/hub parceiro homologado, depois da aprovação da empresa." },
  facebook: { direct: "so-assistido",
    falta: "Só assistido: não há API oficial pública para publicar no Facebook Marketplace comum." },
  kabum: { direct: "aprovacao",
    falta: "Direto só depois de contrato aprovado (CNPJ há pelo menos 3 meses, NF-e, estoque físico) e chave de API da loja (Mirakl) guardada no servidor. Até lá, assistido pronto." },
  carrefour: { direct: "aprovacao",
    falta: "Direto só depois de conta aprovada (CNPJ, NF-e, entrega nacional) e credencial de conexão direta/integrador guardada no servidor. Até lá, assistido pronto." },
  enjoei: { direct: "so-assistido",
    falta: "Só assistido: não há API pública oficial de vendedor no Enjoei." },
};
for (const c of CHANNELS) Object.assign(c, DIRECT_INFO[c.id] || {});
export const CHANNEL_IDS = CHANNELS.map((c) => c.id);
export function channelInfo(channel) {
  return CHANNELS.find((c) => c.id === channel) || null;
}
export function isChannel(channel) { return !!channelInfo(channel); }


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
        env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_connection_channel
          ON marketplace_connection(channel)`),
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
    env.MARKETPLACE_TOKEN_KEY || env.ML_CLIENT_SECRET || env.ADMIN_PASSWORD ||
    env.SHOPEE_PARTNER_KEY || env.AMAZON_LWA_CLIENT_SECRET || ""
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
    SITE + "/api/anuncios?acao=ml-callback";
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
    webhookUrl: SITE + "/api/mercadolivre-webhook",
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
          ? SITE + "/api/produtos?foto=" + encodeURIComponent(product.id) + "&n=" + index : "",
        uploaded: true,
      };
    }
    const display = image.startsWith("assets/") ? "/" + image : image;
    return {
      display,
      publicUrl: image.startsWith("assets/") ? SITE + "/" + image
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
    title: (existing && existing.title) || clean(product.name, (channelInfo(channel) || {}).titleMax || 60),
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
    external_id: (existing && existing.external_id) || "",
    expires_at: (existing && existing.expires_at) || "",
  };
}
export function safeJson(text, fallback) {
  try { return JSON.parse(text || "") || fallback; } catch { return fallback; }
}

export function validateListingData(product, channel, data, photos, options = {}) {
  const errors = [];
  if (!product) return ["Produto não encontrado."];
  if (product.digital) {
    errors.push("Produto digital (APPJUS, IPTV, série e afins) fica fora desta etapa: as regras de categoria são outras.");
  }
  if (!(Number(product.stock) > 0)) errors.push("Estoque zerado: reponha o estoque antes de anunciar.");
  const title = clean(data.title, 200);
  const info = channelInfo(channel);
  const maxTitle = (info && info.titleMax) || 60;
  if (title.length < 3) errors.push("Título muito curto.");
  if (title.length > maxTitle) {
    errors.push("Título com " + title.length + " caracteres; o limite aqui é " + maxTitle + ". Encurte o título do anúncio (o nome do produto no site não muda).");
  }
  if (cleanText(data.description, 6000).length < 10) errors.push("Descrição muito curta: conte o que é, estado e o que acompanha.");
  const price = Number(data.price);
  if (!(price > 0) || price > 1000000) errors.push("Preço do canal inválido. Confira o valor já pensando em taxa e frete deste site.");
  if (info && info.newOnly && data.condition === "used") {
    errors.push(info.name + " é para produto novo nesta etapa: usado vai melhor em OLX, Facebook Marketplace ou Enjoei.");
  }
  if ((channel !== "mercadolivre" || options.assistido) && (!photos || !photos.length)) {
    errors.push("Foto obrigatória: coloque pelo menos 1 foto no produto (guia Produtos) antes de anunciar.");
  }
  if (channel === "shopee" || channel === "amazon") {
    if (!photos || !photos.some((p) => p.publicUrl)) {
      errors.push("A foto precisa estar pública para a API buscar: deixe o produto aparecendo na loja ou use foto do site.");
    }
    if (!clean(data.brand, 80)) errors.push("Informe a marca (se não tiver marca, escreva Sem marca).");
    if (!clean(data.model, 80)) errors.push("Informe o modelo.");
    for (const [field, label] of [["weight", "peso"], ["width", "largura"], ["height", "altura"], ["length", "comprimento"]]) {
      if (!(Number(data[field]) > 0)) errors.push("Informe " + label + " da embalagem para o envio.");
    }
  }
  if (channel === "shopee" && !/^\d+$/.test(clean(data.category_id, 40))) {
    errors.push("Informe o código numérico da categoria da Shopee (na Central do Vendedor/Open Platform).");
  }
  if (channel === "amazon") {
    if (!clean(data.category_id, 80)) errors.push("Informe o tipo de produto da Amazon (productType da categoria, ex.: COMPUTER_COMPONENT).");
    if (!data.gtin_exempt && !/^\d{8,14}$/.test(clean(data.gtin, 20).replace(/\D/g, ""))) {
      errors.push("Informe o código de barras (GTIN/EAN) ou marque isenção (a Amazon pode exigir aprovação da isenção).");
    }
  }
  if (channel === "mercadolivre" && !options.assistido) {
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
    const canais = {};
    for (const c of CHANNELS) canais[c.id] = listingShape(byKey.get(p.id + ":" + c.id));
    const photo = (p.card_image || p.image || "").startsWith("data:")
      ? "/api/produtos?foto=" + encodeURIComponent(p.id) + "&n=card"
      : (p.card_image || p.image || "").startsWith("assets/")
        ? "/" + (p.card_image || p.image) : (p.card_image || p.image || "");
    return {
      id: p.id, server_id: p.server_id, name: p.name, price: Number(p.price),
      stock: Number(p.stock), category: p.category, active: !!p.active,
      digital: !!p.digital, photo, listings: canais,
      mercadolivre: canais.mercadolivre, olx: canais.olx,
    };
  });
  if (query) items = items.filter((p) => norm(p.name).includes(query));
  const statusDe = (listing) => listing ? listing.status : "sem_anuncio";
  const bateSituacao = (status) => situacao === "sem_anuncio"
    ? status === "sem_anuncio" || status === "rascunho" : status === situacao;
  if (isChannel(canal)) {
    if (situacao !== "todas") {
      items = items.filter((p) => bateSituacao(statusDe(p.listings[canal])));
    }
  } else if (situacao !== "todas") {
    items = items.filter((p) =>
      CHANNELS.some((c) => bateSituacao(statusDe(p.listings[c.id]))));
  }
  const total = items.length;
  const porPagina = 12;
  const pagina = Math.max(1, Math.min(Math.ceil(total / porPagina) || 1, int(page, 1, 10000)));
  const connections = await marketplaceConnections(env);
  return {
    items: items.slice((pagina - 1) * porPagina, pagina * porPagina),
    total, pagina, porPagina, paginas: Math.ceil(total / porPagina) || 1,
    channels: CHANNELS,
    connection: connections.mercadolivre,
    connections,
  };
}

export async function marketplaceConnections(env) {
  const [mercadolivre, shopee, amazon] = await Promise.all([
    mlConnectionStatus(env), shopeeConnectionStatus(env), amazonConnectionStatus(env),
  ]);
  return { mercadolivre, shopee, amazon };
}

async function getListing(env, productId, channel) {
  return env.DB.prepare(
    "SELECT * FROM marketplace_listings WHERE product_id = ? AND channel = ?"
  ).bind(productId, channel).first();
}

export async function getAnuncioDetalhe(env, productId, channel) {
  await ensureAnunciosTables(env);
  if (!isChannel(channel)) return { error: "canal_invalido" };
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const existing = await getListing(env, productId, channel);
  const photos = await productPhotos(env, product);
  const info = channelInfo(channel);
  let connection = null;
  if (channel === "mercadolivre") connection = await mlConnectionStatus(env);
  else if (channel === "shopee") connection = await shopeeConnectionStatus(env);
  else if (channel === "amazon") connection = await amazonConnectionStatus(env);
  return {
    product: {
      id: product.id, name: product.name, price: Number(product.price),
      stock: Number(product.stock), category: product.category,
      active: !!product.active, digital: !!product.digital,
    },
    channel,
    channelInfo: info,
    listing: listingShape(existing),
    data: defaultListingData(product, channel, existing),
    photos: photos.map((p) => ({ display: p.display, public: !!p.publicUrl })),
    connection,
    sellerUrl: info.sellerUrl,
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
    title: clean(data.title, 250),
    description: cleanText(data.description, 6000),
    price: money(data.price),
    category_id: clean(data.category_id, 80),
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
    external_id: clean(data.external_id, 120),
    expires_at: /^\d{4}-\d{2}-\d{2}$/.test(clean(data.expires_at, 10)) ? clean(data.expires_at, 10) : "",
  };
}

export async function saveListingDraft(env, productId, channel, rawData, statusOverride) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const existing = await getListing(env, productId, channel);
  const data = cleanListingData(rawData || {}, channel);
  const externalId = data.external_id || (existing ? existing.external_id : "");
  if (externalId) {
    const other = await env.DB.prepare(
      `SELECT product_id FROM marketplace_listings
       WHERE channel = ? AND external_id = ? AND product_id <> ?`
    ).bind(channel, externalId, productId).first();
    if (other) {
      return { error: "Esse código de anúncio já está ligado a outro produto neste canal." };
    }
  }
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
       external_id = excluded.external_id,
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
    id, productId, channel, externalId, status,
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

/* ================= Canais assistidos / status manual =================
   Vale para OLX, Facebook, Enjoei e também para os canais que
   dependem de aprovação (Magalu, Americanas, Casas Bahia, TikTok
   Shop, Shein, KaBuM, Carrefour) enquanto não houver credencial:
   o painel prepara, ele publica no site oficial e guarda link/ID/
   status aqui. Vendido baixa estoque uma única vez por chave. */

export function validChannelUrl(channel, url) {
  const info = channelInfo(channel);
  if (!info || !url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return info.domains.some((d) => host === d || host.endsWith("." + d));
  } catch { return false; }
}

export async function channelSetStatus(env, productId, channel, rawData, status) {
  if (!isChannel(channel)) return { error: "canal_invalido" };
  const info = channelInfo(channel);
  const saved = await saveListingDraft(env, productId, channel, rawData);
  if (saved.error) return saved;
  const data = saved.data;
  const existing = await getListing(env, productId, channel);
  if (status === "publicado") {
    const product = await getProduct(env, productId);
    const photos = await productPhotos(env, product);
    const errors = validateListingData(product, channel, data, photos, { assistido: true });
    if (errors.length) return { error: errors.join(" "), errors };
    const url = data.url || (existing && existing.url) || "";
    const externalId = data.external_id || (existing && existing.external_id) || "";
    if (!url && !externalId) {
      return { error: "Cole o link do anúncio publicado em " + info.name + " (ou informe o código do anúncio) para guardar como publicado." };
    }
    if (url && !validChannelUrl(channel, url)) {
      return { error: "Esse link não parece ser de " + info.name + " (" + info.domains.join(", ") + "). Confira e cole o link do anúncio." };
    }
    await setListingFields(env, productId, channel, {
      status, url, external_id: externalId,
      published_at: (existing && existing.published_at) || nowIso(), last_error: "",
      pause_reason: "",
    });
  } else if (["pausado", "encerrado", "rascunho"].includes(status)) {
    await setListingFields(env, productId, channel, {
      status, last_error: "",
      pause_reason: status === "pausado" ? "manual" : "",
    });
  } else return { error: "status_invalido" };
  return { ok: true, listing: listingShape(await getListing(env, productId, channel)) };
}

export async function olxSetStatus(env, productId, rawData, status) {
  if (status === "publicado") {
    const url = clean(rawData && rawData.url, 500);
    if (!/^https:\/\/(www\.)?olx\.com\.br\//.test(url)) {
      // Mantém o rascunho salvo, como antes, e pede o link certo.
      await saveListingDraft(env, productId, "olx", rawData).catch(() => {});
      return { error: "Cole o link do anúncio publicado na OLX (começa com https://www.olx.com.br/)." };
    }
  }
  return channelSetStatus(env, productId, "olx", rawData, status);
}

/* Marcar vendido num canal: baixa uma única vez por chave da venda.
   Clique duplo/reenvio com a mesma chave devolve o pedido já criado
   sem baixar de novo. Venda maior que o estoque é recusada sem
   baixa parcial nem pedido órfão. */
export async function channelMarkSold(env, productId, channel,
  { qty, price, idempotencyKey, cliente } = {}) {
  await ensureAnunciosTables(env);
  if (!isChannel(channel)) return { error: "canal_invalido" };
  const info = channelInfo(channel);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  if (product.digital) return { error: "Produto digital fica fora desta etapa." };
  const quantity = int(qty, 0, 100000);
  if (quantity < 1) return { error: "Quantidade vendida inválida." };
  const key = clean(idempotencyKey, 80).replace(/[^A-Za-z0-9_-]/g, "");
  if (!key) return { error: "Falta a chave desta venda. Feche e abra o popup de novo." };
  const ref = info.prefix + "-" + key;
  const existingOrder = await env.DB.prepare(
    "SELECT * FROM orders WHERE external_reference = ?"
  ).bind(ref).first();
  if (existingOrder) {
    return { ok: true, duplicate: true, ref, stock: Number(product.stock) };
  }
  const listing = await getListing(env, productId, channel);
  if (!listing || !["publicado", "pausado"].includes(listing.status)) {
    return { error: "Primeiro guarde o anúncio de " + info.name + " como publicado (com link ou código)." };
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
     VALUES (?, 'baixado', ?, 0, ?, ?, ?, 1, ?, ?, ?, ?, 0, ?, ?)`
  ).bind(
    ref, money(unitPrice * quantity), JSON.stringify(items),
    JSON.stringify({ nome: clean(cliente, 120) }),
    listing.external_id || listing.url || "",
    channel, "Venda por " + info.name + " — " + product.name,
    info.name,
    JSON.stringify({ canal: channel, anuncio: listing.url || "", external_id: listing.external_id || "" }),
    now, now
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
  await setListingFields(env, productId, channel, {
    sold_qty: Number(listing.sold_qty || 0) + quantity,
    status: remaining <= 0 ? "vendido" : listing.status,
    last_error: "",
  });
  await addNotice(env, info.name, "🛒 Venda em " + info.name + ": " + product.name,
    quantity + "x " + product.name + " vendido(s) em " + info.name + ". Estoque baixado uma vez (restam " +
    remaining + ")." + (remaining <= 0
      ? " Zerou: pause/encerre este produto nos outros canais e confira o site."
      : " Confira os outros canais se precisar ajustar."));
  // Estoque mudou: sincroniza os canais automáticos ligados, sem travar a venda.
  await syncMarketplaceStock(env, [product.id]).catch(() => {});
  return { ok: true, ref, stock: remaining, saiuDaVenda: remaining <= 0 };
}

export async function olxMarkSold(env, productId, options = {}) {
  return channelMarkSold(env, productId, "olx", options);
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
      await syncMarketplaceStock(env, oldItems.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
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
      "Pedido " + ref + " pago. Estoque baixado uma única vez. Se zerou, pause/encerre nos outros canais e confira o site.");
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
    await syncMarketplaceStock(env, items.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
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

/* ================= Pedidos automáticos (Shopee/Amazon) =================
   Mesmo desenho do Mercado Livre: pedido entra uma vez, baixa uma
   vez, cancelamento devolve uma vez, sem vínculo gera aviso sem
   baixar. A fonte é sempre a API oficial (reconciliação/webhook
   só dispara a busca; nunca confia só no corpo da notificação). */

async function mapChannelOrderItems(env, channel, rawItems) {
  const items = [];
  const unmapped = [];
  for (const entry of rawItems || []) {
    const qty = Math.max(1, Math.trunc(Number(entry.qty) || 1));
    let product = null;
    if (entry.external_id) {
      product = await env.DB.prepare(
        `SELECT p.* FROM marketplace_listings l JOIN products p ON p.id = l.product_id
         WHERE l.channel = ? AND l.external_id = ?`
      ).bind(channel, String(entry.external_id)).first() || null;
    }
    if (!product && entry.sku) {
      product = await env.DB.prepare(
        "SELECT * FROM products WHERE id = ? OR server_id = ?"
      ).bind(String(entry.sku), String(entry.sku)).first() || null;
    }
    if (!product) unmapped.push(clean(entry.name || entry.external_id || entry.sku, 120));
    items.push({
      id: product ? product.server_id : String(entry.external_id || entry.sku || ""),
      productId: product ? product.id : "",
      qty, name: clean(entry.name || (product && product.name) || entry.external_id, 160),
      price: money(entry.price),
      external_id: String(entry.external_id || ""),
    });
  }
  return { items, unmapped };
}

export async function processMarketplaceOrder(env, channel, order, deps = {}) {
  await ensureAnunciosTables(env);
  const info = channelInfo(channel);
  if (!info || !order || !order.id) return { error: "pedido_invalido" };
  const ref = info.prefix + "-" + clean(order.id, 80).replace(/[^A-Za-z0-9_-]/g, "");
  const { items, unmapped } = await mapChannelOrderItems(env, channel, order.items);
  const cliente = {
    nome: clean(order.cliente && order.cliente.nome, 120),
    email: clean(order.cliente && order.cliente.email, 120),
  };
  const total = money(order.total || items.reduce((s, i) => s + i.price * i.qty, 0));
  const paid = !!order.paid;
  const cancelled = !!order.cancelled;
  const now = nowIso();
  const existing = await env.DB.prepare(
    "SELECT * FROM orders WHERE external_reference = ?"
  ).bind(ref).first();

  const afterSale = async () => {
    const nomes = items.map((i) => i.qty + "x " + i.name).join(", ");
    if (unmapped.length) {
      await addNotice(env, info.name, "⚠️ Venda em " + info.name + " sem vínculo no painel",
        "Pedido " + ref + ": " + nomes + ". Não baixei estoque porque o anúncio não está ligado a um produto. Ligue na guia Anúncios e confira o estoque.");
      return;
    }
    await addNotice(env, info.name, "🛒 Venda em " + info.name + ": " + nomes,
      "Pedido " + ref + " pago. Estoque baixado uma única vez. Se zerou, pause/encerre nos outros canais e confira o site.");
    try {
      const claim = await env.DB.prepare(
        "UPDATE orders SET email_sent = 1 WHERE external_reference = ? AND email_sent = 0"
      ).bind(ref).run();
      if (claim.meta && claim.meta.changes) {
        const sent = await sendMarketplaceEmail(env, { canal: info.name, ref, total, items, cliente });
        if (!sent.ok) {
          await env.DB.prepare(
            "UPDATE orders SET email_sent = 0 WHERE external_reference = ?"
          ).bind(ref).run();
        }
      }
    } catch {}
    if (!deps.skipSync) {
      await syncMarketplaceStock(env, items.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
    }
  };

  if (!existing) {
    const status = paid ? "baixado" : cancelled ? "cancelado" : "aguardando_pagamento";
    const inserted = await env.DB.prepare(
      `INSERT OR IGNORE INTO orders
       (external_reference, status, total, frete, items_json, cliente_json, payment_id,
        stock_decremented, origem, motivo, payment_method, payment_details_json,
        email_sent, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).bind(
      ref, status, total, JSON.stringify(items), JSON.stringify(cliente),
      String(order.id), paid && !unmapped.length ? 1 : 0,
      channel, "Venda por " + info.name + " — pedido " + order.id,
      info.name,
      JSON.stringify({ canal: channel, status_canal: clean(order.rawStatus, 60) }),
      clean(order.createdAt, 40) || now, now
    ).run();
    if (inserted.meta && inserted.meta.changes && paid && !unmapped.length) {
      await decrementItems(env, items);
    }
    if (paid && inserted.meta && inserted.meta.changes) await afterSale();
    return { ok: true, ref, duplicate: !(inserted.meta && inserted.meta.changes) };
  }

  if (paid && !existing.stock_decremented && !unmapped.length) {
    const claim = await env.DB.prepare(
      `UPDATE orders SET status = 'baixado', stock_decremented = 1, total = ?,
         items_json = ?, cliente_json = ?, updated_at = ?
       WHERE external_reference = ? AND stock_decremented = 0`
    ).bind(total, JSON.stringify(items), JSON.stringify(cliente), now, ref).run();
    if (claim.meta && claim.meta.changes) {
      await decrementItems(env, items);
      await afterSale();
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
      await addNotice(env, info.name, "↩️ Venda cancelada em " + info.name,
        "Pedido " + order.id + " cancelado: itens devolvidos ao estoque uma única vez.");
      if (!deps.skipSync) {
        await syncMarketplaceStock(env, oldItems.map((i) => i.productId).filter(Boolean), deps).catch(() => {});
      }
      return { ok: true, ref, devolveu: true };
    }
    return { ok: true, ref, duplicate: true };
  }
  await env.DB.prepare(
    "UPDATE orders SET total = ?, updated_at = ? WHERE external_reference = ?"
  ).bind(total, now, ref).run();
  return { ok: true, ref, duplicate: true };
}

/* ================= Shopee Open Platform (oficial) =================
   Assinatura HMAC-SHA256 com a partner_key; tokens criptografados
   no D1 (linha id=2). Sem SHOPEE_PARTNER_ID/SHOPEE_PARTNER_KEY ou
   sem autorização da loja, a tela mostra ligação pendente e o
   popup continua utilizável no modo assistido. */

export function shopeeConfig(env) {
  const partnerId = String((env && env.SHOPEE_PARTNER_ID) || "").trim();
  const partnerKey = String((env && env.SHOPEE_PARTNER_KEY) || "").trim();
  const redirectUri = String((env && env.SHOPEE_REDIRECT_URI) || "").trim() ||
    SITE + "/api/anuncios?acao=shopee-callback";
  const apiHost = String((env && env.SHOPEE_API_HOST) || "").trim().replace(/\/$/, "") ||
    "https://openplatform.shopee.com.br";
  const authHost = String((env && env.SHOPEE_AUTH_HOST) || "").trim().replace(/\/$/, "") ||
    "https://open.shopee.com.br";
  return { partnerId, partnerKey, redirectUri, apiHost, authHost,
    configured: !!(partnerId && partnerKey) };
}

export async function shopeeSign(partnerKey, base) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(partnerKey),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(base));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function shopeeConnectionStatus(env) {
  const cfg = shopeeConfig(env);
  let row = null;
  try {
    await ensureAnunciosTables(env);
    row = await env.DB.prepare(
      "SELECT seller_id, nickname, status, last_error, connected_at, token_expires_at FROM marketplace_connection WHERE id = 2"
    ).first();
  } catch {}
  const connected = !!(row && row.seller_id && row.status === "conectado");
  return {
    configured: cfg.configured,
    connected,
    sellerId: connected ? row.seller_id : "",
    shopId: connected ? row.seller_id : "",
    nickname: connected ? row.nickname : "",
    status: !cfg.configured ? "pendente_configuracao"
      : connected ? "conectado" : "pendente_autorizacao",
    lastError: (row && row.last_error) || "",
    connectedAt: (row && row.connected_at) || "",
    redirectUri: cfg.redirectUri,
    webhookUrl: SITE + "/api/marketplace-webhook?canal=shopee",
  };
}

export async function createShopeeOAuthStart(env) {
  const cfg = shopeeConfig(env);
  if (!cfg.configured) return { error: "shopee_nao_configurado" };
  await ensureAnunciosTables(env);
  const state = randomToken(24);
  await env.DB.prepare(
    "DELETE FROM marketplace_oauth_states WHERE expires_at < ?"
  ).bind(nowIso()).run();
  await env.DB.prepare(
    `INSERT INTO marketplace_oauth_states (state_hash, code_verifier_enc, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).bind(
    await sha256Hex(state),
    await encryptSecret(env, JSON.stringify({ channel: "shopee" })),
    new Date(Date.now() + 10 * 60 * 1000).toISOString(), nowIso()
  ).run();
  const timestamp = Math.floor(Date.now() / 1000);
  const path = "/api/v2/shop/auth_partner";
  const sign = await shopeeSign(cfg.partnerKey, cfg.partnerId + path + timestamp);
  const redirect = new URL(cfg.redirectUri);
  redirect.searchParams.set("state", state);
  const url = new URL(cfg.authHost + "/auth");
  url.searchParams.set("partner_id", cfg.partnerId);
  url.searchParams.set("timestamp", String(timestamp));
  url.searchParams.set("sign", sign);
  url.searchParams.set("redirect", redirect.toString());
  return { url: url.toString() };
}

async function shopeePublicFetch(env, path, body, deps = {}) {
  const cfg = shopeeConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = await shopeeSign(cfg.partnerKey, cfg.partnerId + path + timestamp);
  const url = new URL(cfg.apiHost + path);
  url.searchParams.set("partner_id", cfg.partnerId);
  url.searchParams.set("timestamp", String(timestamp));
  url.searchParams.set("sign", sign);
  const res = await fetchImpl(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error("Shopee recusou: " + clean(data.message || data.error || res.status, 240));
  }
  return data;
}

async function saveShopeeTokens(env, tokenData, shopId) {
  const now = nowIso();
  const expires = new Date(Date.now() + (Number(tokenData.expire_in) || 14400) * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO marketplace_connection
     (id, channel, seller_id, nickname, access_token_enc, refresh_token_enc,
      token_expires_at, scope, status, last_error, refresh_claim, connected_at, updated_at)
     VALUES (2, 'shopee', ?, '', ?, ?, ?, '', 'conectado', '', '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       channel = 'shopee', seller_id = excluded.seller_id,
       access_token_enc = excluded.access_token_enc,
       refresh_token_enc = excluded.refresh_token_enc,
       token_expires_at = excluded.token_expires_at,
       status = 'conectado', last_error = '', refresh_claim = '',
       connected_at = CASE WHEN marketplace_connection.connected_at = ''
         THEN excluded.connected_at ELSE marketplace_connection.connected_at END,
       updated_at = excluded.updated_at`
  ).bind(
    String(shopId), await encryptSecret(env, tokenData.access_token),
    await encryptSecret(env, tokenData.refresh_token || ""), expires, now, now
  ).run();
}

export async function handleShopeeCallback(env, url, deps = {}) {
  const cfg = shopeeConfig(env);
  if (!cfg.configured) return { error: "shopee_nao_configurado" };
  await ensureAnunciosTables(env);
  const code = clean(url.searchParams.get("code"), 300);
  const shopId = clean(url.searchParams.get("shop_id"), 40);
  const state = clean(url.searchParams.get("state"), 200);
  if (!code || !shopId || !state) return { error: "shopee_callback_incompleto" };
  const stateHash = await sha256Hex(state);
  const row = await env.DB.prepare(
    "SELECT * FROM marketplace_oauth_states WHERE state_hash = ?"
  ).bind(stateHash).first();
  await env.DB.prepare(
    "DELETE FROM marketplace_oauth_states WHERE state_hash = ?"
  ).bind(stateHash).run();
  if (!row || row.expires_at < nowIso()) return { error: "shopee_estado_expirado" };
  const stateData = safeJson(await decryptSecret(env, row.code_verifier_enc), {});
  if (stateData.channel !== "shopee") return { error: "shopee_estado_invalido" };
  const tokenData = await shopeePublicFetch(env, "/api/v2/auth/token/get", {
    code, shop_id: Number(shopId), partner_id: Number(cfg.partnerId),
  }, deps);
  if (!tokenData.access_token) throw new Error("Shopee não devolveu token de acesso.");
  await saveShopeeTokens(env, tokenData, shopId);
  await addNotice(env, "Shopee", "✅ Loja da Shopee ligada ao painel",
    "A loja " + shopId + " foi autorizada. Agora dá para anunciar um produto por vez pelo botão Shopee.");
  return { ok: true, shopId };
}

export async function disconnectShopee(env) {
  await ensureAnunciosTables(env);
  await env.DB.prepare(
    `UPDATE marketplace_connection SET access_token_enc = '', refresh_token_enc = '',
     seller_id = '', nickname = '', status = 'pendente', refresh_claim = '', updated_at = ?
     WHERE id = 2`
  ).bind(nowIso()).run();
  return { ok: true };
}

async function shopeeAccess(env, deps = {}) {
  await ensureAnunciosTables(env);
  const cfg = shopeeConfig(env);
  if (!cfg.configured) throw new Error("Shopee ainda não configurada no servidor (faltam SHOPEE_PARTNER_ID e SHOPEE_PARTNER_KEY no Cloudflare).");
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await env.DB.prepare(
      "SELECT * FROM marketplace_connection WHERE id = 2"
    ).first();
    if (!row || !row.access_token_enc || row.status !== "conectado" || !row.seller_id) {
      throw new Error("Conta da Shopee ainda não ligada. Toque em Ligar conta da Shopee e autorize a loja.");
    }
    const expiresSoon = !row.token_expires_at ||
      new Date(row.token_expires_at).getTime() < Date.now() + 5 * 60 * 1000;
    if (!expiresSoon) {
      return { token: await decryptSecret(env, row.access_token_enc), shopId: row.seller_id };
    }
    const claim = randomToken(12);
    const claimed = await env.DB.prepare(
      `UPDATE marketplace_connection SET refresh_claim = ?
       WHERE id = 2 AND (refresh_claim = '' OR updated_at < ?)`
    ).bind(claim, new Date(Date.now() - 60 * 1000).toISOString()).run();
    if (!claimed.meta || !claimed.meta.changes) {
      await new Promise((r) => setTimeout(r, 700));
      continue;
    }
    try {
      const refresh = await decryptSecret(env, row.refresh_token_enc);
      if (!refresh) throw new Error("Shopee sem refresh token: ligue a conta de novo.");
      const tokenData = await shopeePublicFetch(env, "/api/v2/auth/access_token/get", {
        refresh_token: refresh, partner_id: Number(cfg.partnerId),
        shop_id: Number(row.seller_id),
      }, deps);
      if (!tokenData.access_token) throw new Error("Shopee não renovou o token.");
      await saveShopeeTokens(env, tokenData, row.seller_id);
      return { token: tokenData.access_token, shopId: row.seller_id };
    } catch (err) {
      await env.DB.prepare(
        `UPDATE marketplace_connection SET refresh_claim = '', last_error = ?, updated_at = ?
         WHERE id = 2`
      ).bind(clean(err.message, 240), nowIso()).run();
      throw err;
    }
  }
  throw new Error("Shopee renovando a ligação: tente de novo em instantes.");
}

async function shopeeFetch(env, path, options = {}, deps = {}) {
  const cfg = shopeeConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const access = deps.accessToken
    ? { token: deps.accessToken, shopId: deps.shopId || "" }
    : await shopeeAccess(env, deps);
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = await shopeeSign(cfg.partnerKey,
    cfg.partnerId + path + timestamp + access.token + access.shopId);
  const url = new URL(cfg.apiHost + path);
  url.searchParams.set("partner_id", cfg.partnerId);
  url.searchParams.set("timestamp", String(timestamp));
  url.searchParams.set("access_token", access.token);
  url.searchParams.set("shop_id", String(access.shopId));
  url.searchParams.set("sign", sign);
  for (const [k, v] of Object.entries(options.query || {})) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  const res = await fetchImpl(url.toString(), {
    method: options.method || "GET",
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const err = new Error("Shopee recusou: " + clean(data.message || data.error || res.status, 300));
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}
const shopeeResponse = (data) => (data && data.response) || data || {};

export function buildShopeePayload(product, data, imageIds, logisticIds) {
  const payload = {
    original_price: money(data.price),
    description: cleanText(data.description, 6000),
    item_name: clean(data.title, 120),
    item_status: "NORMAL",
    dimension: {
      package_length: Math.max(1, Math.round(Number(data.length))),
      package_width: Math.max(1, Math.round(Number(data.width))),
      package_height: Math.max(1, Math.round(Number(data.height))),
    },
    weight: Math.max(0.01, Number(data.weight) || 0.5),
    logistic_info: (logisticIds || []).map((id) => ({
      logistic_id: Number(id), enabled: true,
    })),
    category_id: Number(data.category_id),
    image: { image_id_list: imageIds || [] },
    condition: data.condition === "used" ? "USED" : "NEW",
    brand: { brand_id: 0, original_brand_name: clean(data.brand, 80) },
    item_sku: product.id,
    seller_stock: [{ stock: Math.max(0, Math.trunc(Number(product.stock))) }],
  };
  if (data.gtin && !data.gtin_exempt) payload.gtin_code = clean(data.gtin, 20);
  const attrs = [];
  for (const [k, v] of Object.entries(data.attributes || {})) {
    if (/^\d+$/.test(k) && v) {
      attrs.push({ attribute_id: Number(k),
        attribute_value_list: [{ original_value_name: String(v) }] });
    }
  }
  if (attrs.length) payload.attribute_list = attrs;
  return payload;
}

export async function shopeePublishOrUpdate(env, productId, rawData, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const saved = await saveListingDraft(env, productId, "shopee", rawData);
  if (saved.error) return saved;
  const data = saved.data;
  const photos = await productPhotos(env, product);
  const errors = validateListingData(product, "shopee", data, photos);
  if (errors.length) return { error: errors.join(" "), errors };
  const existing = await getListing(env, productId, "shopee");
  try {
    const status = await shopeeConnectionStatus(env);
    if (!status.connected && !deps.accessToken) {
      throw new Error("Conta da Shopee ainda não ligada. O rascunho ficou guardado; ligue a loja ou publique pelo modo assistido.");
    }
    if (existing && existing.external_id && existing.status !== "encerrado") {
      const itemId = Number(existing.external_id);
      await shopeeFetch(env, "/api/v2/product/update_price", {
        method: "POST",
        body: { item_id: itemId, price_list: [{ model_id: 0, original_price: money(data.price) }] },
      }, deps);
      await shopeeFetch(env, "/api/v2/product/update_stock", {
        method: "POST",
        body: { item_id: itemId,
          stock_list: [{ model_id: 0, seller_stock: [{ stock: Math.max(0, Math.trunc(Number(product.stock))) }] }] },
      }, deps);
      if (existing.status !== "pausado") {
        await shopeeFetch(env, "/api/v2/product/unlist_item", {
          method: "POST",
          body: { item_list: [{ item_id: itemId, unlist: false }] },
        }, deps).catch(() => {});
      }
      await setListingFields(env, productId, "shopee", {
        status: existing.status === "pausado" ? "pausado" : "publicado",
        price: money(data.price), title: clean(data.title, 200), last_error: "",
        published_at: existing.published_at || nowIso(),
      });
      return { ok: true, listing: listingShape(await getListing(env, productId, "shopee")) };
    }
    // Novo item: sobe fotos públicas, confere canais de envio e cria.
    const publicUrls = photos.filter((p) => p.publicUrl).map((p) => p.publicUrl).slice(0, 9);
    const upload = shopeeResponse(await shopeeFetch(env,
      "/api/v2/media_space/upload_image_by_url", {
        method: "POST", body: { image_url_list: publicUrls },
      }, deps));
    const imageIds = (upload.image_info_list || [])
      .map((i) => i.image_id).filter(Boolean);
    if (!imageIds.length) throw new Error("Shopee não aceitou as fotos do produto.");
    const logistics = shopeeResponse(await shopeeFetch(env,
      "/api/v2/logistics/get_channel_list", {}, deps));
    const logisticIds = (logistics.logistics_channel_list || [])
      .filter((c) => c.enabled)
      .map((c) => c.logistics_channel_id).filter(Boolean);
    if (!logisticIds.length) {
      throw new Error("Nenhum canal de envio ativo na loja da Shopee. Ative na Central do Vendedor e tente de novo.");
    }
    const created = shopeeResponse(await shopeeFetch(env, "/api/v2/product/add_item", {
      method: "POST",
      body: buildShopeePayload(product, data, imageIds, logisticIds),
    }, deps));
    const itemId = String(created.item_id || "");
    if (!itemId) throw new Error("Shopee não devolveu o código do anúncio criado.");
    const shopId = status.shopId || deps.shopId || "";
    await setListingFields(env, productId, "shopee", {
      external_id: itemId, status: "publicado",
      url: shopId ? "https://shopee.com.br/product/" + shopId + "/" + itemId : "",
      price: money(data.price), title: clean(data.title, 200),
      published_at: nowIso(), pause_reason: "", last_error: "",
    });
    return { ok: true, listing: listingShape(await getListing(env, productId, "shopee")) };
  } catch (err) {
    await setListingFields(env, productId, "shopee", {
      last_error: clean(err.message, 400),
    }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

export async function shopeeSetStatus(env, productId, action, deps = {}) {
  await ensureAnunciosTables(env);
  const existing = await getListing(env, productId, "shopee");
  if (!existing || !existing.external_id) {
    return { error: "Este produto ainda não tem anúncio automático na Shopee. Use Publicar ou guarde o link no modo assistido." };
  }
  const itemId = Number(existing.external_id);
  try {
    if (action === "pausar") {
      await shopeeFetch(env, "/api/v2/product/unlist_item", {
        method: "POST", body: { item_list: [{ item_id: itemId, unlist: true }] },
      }, deps);
      await setListingFields(env, productId, "shopee", {
        status: "pausado", pause_reason: "manual", last_error: "",
      });
    } else if (action === "reativar") {
      const product = await getProduct(env, productId);
      if (!product || !(Number(product.stock) > 0)) return { error: "Estoque zerado: reponha antes de reativar." };
      await shopeeFetch(env, "/api/v2/product/unlist_item", {
        method: "POST", body: { item_list: [{ item_id: itemId, unlist: false }] },
      }, deps);
      await setListingFields(env, productId, "shopee", {
        status: "publicado", pause_reason: "", last_error: "",
      });
    } else if (action === "encerrar") {
      try {
        await shopeeFetch(env, "/api/v2/product/delete_item", {
          method: "POST", body: { item_id: itemId },
        }, deps);
      } catch {
        await shopeeFetch(env, "/api/v2/product/unlist_item", {
          method: "POST", body: { item_list: [{ item_id: itemId, unlist: true }] },
        }, deps);
      }
      await setListingFields(env, productId, "shopee", {
        status: "encerrado", pause_reason: "", last_error: "",
      });
    } else return { error: "acao_invalida" };
    return { ok: true, listing: listingShape(await getListing(env, productId, "shopee")) };
  } catch (err) {
    await setListingFields(env, productId, "shopee", { last_error: clean(err.message, 400) }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

export async function shopeeListExisting(env, deps = {}) {
  const status = await shopeeConnectionStatus(env);
  if (!status.connected && !deps.accessToken) return { error: "Conta da Shopee ainda não ligada." };
  const list = shopeeResponse(await shopeeFetch(env, "/api/v2/product/get_item_list", {
    query: { offset: 0, page_size: 50, item_status: "NORMAL" },
  }, deps));
  const ids = (list.item || []).map((i) => i.item_id).filter(Boolean).slice(0, 50);
  if (!ids.length) return { items: [] };
  const info = shopeeResponse(await shopeeFetch(env, "/api/v2/product/get_item_base_info", {
    query: { item_id_list: ids.join(",") },
  }, deps));
  const { results: linked } = await env.DB.prepare(
    "SELECT product_id, external_id FROM marketplace_listings WHERE channel = 'shopee' AND external_id <> ''"
  ).all();
  const linkedMap = new Map((linked || []).map((l) => [l.external_id, l.product_id]));
  return {
    items: (info.item_list || []).map((item) => ({
      id: String(item.item_id), title: clean(item.item_name, 160),
      price: money(item.price_info && item.price_info[0] && item.price_info[0].current_price),
      status: clean(item.item_status, 40),
      available_quantity: Number(
        item.stock_info_v2 && item.stock_info_v2.summary_info &&
        item.stock_info_v2.summary_info.total_available_stock || 0),
      seller_sku: clean(item.item_sku, 80),
      linked_product_id: linkedMap.get(String(item.item_id)) || "",
    })),
  };
}

export async function shopeeLinkExisting(env, productId, externalId, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const id = clean(externalId, 40);
  if (!/^\d+$/.test(id)) return { error: "Anúncio da Shopee inválido." };
  const info = shopeeResponse(await shopeeFetch(env, "/api/v2/product/get_item_base_info", {
    query: { item_id_list: id },
  }, deps));
  const item = (info.item_list || [])[0];
  if (!item) return { error: "Não encontrei esse anúncio na sua loja da Shopee." };
  const existing = await getListing(env, productId, "shopee");
  if (!existing) {
    await saveListingDraft(env, productId, "shopee",
      defaultListingData(product, "shopee", null));
  }
  const saved = await saveListingDraft(env, productId, "shopee", {
    ...defaultListingData(product, "shopee", await getListing(env, productId, "shopee")),
    external_id: id,
  });
  if (saved.error) return saved;
  await setListingFields(env, productId, "shopee", {
    external_id: id,
    status: item.item_status === "UNLIST" ? "pausado" : "publicado",
    title: clean(item.item_name, 200),
    price: money(item.price_info && item.price_info[0] && item.price_info[0].current_price),
    published_at: nowIso(), last_error: "",
  });
  return { ok: true, listing: listingShape(await getListing(env, productId, "shopee")) };
}

export async function syncShopeeStock(env, productIds, deps = {}) {
  try {
    await ensureAnunciosTables(env);
    const status = await shopeeConnectionStatus(env);
    if (!status.connected && !deps.accessToken) return { skipped: true };
    let sql = `SELECT l.*, p.stock FROM marketplace_listings l
      JOIN products p ON p.id = l.product_id
      WHERE l.channel = 'shopee' AND l.external_id <> ''
        AND l.status IN ('publicado', 'pausado')`;
    const binds = [];
    if (Array.isArray(productIds) && productIds.length) {
      sql += " AND l.product_id IN (" + productIds.map(() => "?").join(",") + ")";
      binds.push(...productIds);
    }
    const { results } = await env.DB.prepare(sql).bind(...binds).all();
    for (const listing of results || []) {
      const stock = Math.max(0, Math.trunc(Number(listing.stock)));
      const itemId = Number(listing.external_id);
      if (!itemId) continue;
      try {
        await shopeeFetch(env, "/api/v2/product/update_stock", {
          method: "POST",
          body: { item_id: itemId,
            stock_list: [{ model_id: 0, seller_stock: [{ stock }] }] },
        }, deps);
        if (stock <= 0 && listing.status === "publicado") {
          await shopeeFetch(env, "/api/v2/product/unlist_item", {
            method: "POST", body: { item_list: [{ item_id: itemId, unlist: true }] },
          }, deps);
          await setListingFields(env, listing.product_id, "shopee", {
            status: "pausado", pause_reason: "estoque", last_error: "",
          });
        } else if (stock > 0 && listing.status === "pausado" &&
                   listing.pause_reason === "estoque") {
          await shopeeFetch(env, "/api/v2/product/unlist_item", {
            method: "POST", body: { item_list: [{ item_id: itemId, unlist: false }] },
          }, deps);
          await setListingFields(env, listing.product_id, "shopee", {
            status: "publicado", pause_reason: "", last_error: "",
          });
        }
      } catch (err) {
        await setListingFields(env, listing.product_id, "shopee", {
          last_error: "Sincronizar estoque: " + clean(err.message, 300),
        }).catch(() => {});
      }
    }
    return { ok: true, total: (results || []).length };
  } catch (err) {
    console.error("anuncios: sincronizar estoque Shopee falhou", err);
    return { error: clean(err.message, 240) };
  }
}

function normalizeShopeeOrder(order) {
  const status = clean(order.order_status, 40);
  const paid = ["READY_TO_SHIP", "PROCESSED", "SHIPPED", "TO_CONFIRM_RECEIVE",
    "COMPLETED", "INVOICE_PENDING"].includes(status);
  return {
    id: String(order.order_sn || ""),
    paid,
    cancelled: status === "CANCELLED",
    rawStatus: status,
    total: money(order.total_amount),
    cliente: { nome: clean(order.buyer_username, 120) },
    createdAt: order.create_time
      ? new Date(Number(order.create_time) * 1000).toISOString() : "",
    items: (order.item_list || []).map((item) => ({
      external_id: String(item.item_id || ""),
      sku: clean(item.item_sku, 80),
      qty: Math.max(1, Math.trunc(Number(item.model_quantity_purchased) || 1)),
      name: clean(item.item_name, 160),
      price: money(item.model_discounted_price || item.model_original_price),
    })),
  };
}

export async function shopeeSyncOrders(env, deps = {}) {
  const status = await shopeeConnectionStatus(env);
  if (!status.connected && !deps.accessToken) {
    return { error: "Conta da Shopee ainda não ligada." };
  }
  const now = Math.floor(Date.now() / 1000);
  const from = now - 14 * 24 * 60 * 60;
  const orderSns = new Set();
  for (const orderStatus of ["READY_TO_SHIP", "PROCESSED", "SHIPPED",
      "TO_CONFIRM_RECEIVE", "COMPLETED", "INVOICE_PENDING", "CANCELLED"]) {
    const data = shopeeResponse(await shopeeFetch(env, "/api/v2/order/get_order_list", {
      query: {
        time_range_field: "create_time", time_from: from, time_to: now,
        page_size: 50, order_status: orderStatus,
      },
    }, deps));
    for (const entry of data.order_list || []) {
      if (entry.order_sn) orderSns.add(String(entry.order_sn));
    }
  }
  let processed = 0;
  const sns = [...orderSns].slice(0, 200);
  for (let i = 0; i < sns.length; i += 50) {
    const batch = sns.slice(i, i + 50);
    const detail = shopeeResponse(await shopeeFetch(env, "/api/v2/order/get_order_detail", {
      query: {
        order_sn_list: batch.join(","),
        response_optional_fields: "item_list,buyer_username,total_amount",
      },
    }, deps));
    for (const order of detail.order_list || []) {
      await processMarketplaceOrder(env, "shopee", normalizeShopeeOrder(order), deps);
      processed++;
    }
  }
  return { ok: true, processed };
}

export async function verifyShopeePush(env, url, rawBody, signature) {
  const cfg = shopeeConfig(env);
  if (!cfg.configured || !signature) return false;
  const expected = await shopeeSign(cfg.partnerKey, url + "|" + rawBody);
  return expected === String(signature).trim().toLowerCase();
}

export async function processShopeePush(env, body, deps = {}) {
  await ensureAnunciosTables(env);
  const data = (body && body.data) || {};
  const orderSn = clean(data.ordersn || data.order_sn, 80);
  const eventId = "shopee:" + clean(body && body.code, 20) + ":" +
    (orderSn || clean(body && body.timestamp, 30));
  await env.DB.prepare(
    `INSERT OR IGNORE INTO marketplace_events
     (id, channel, topic, resource, status, detail, created_at)
     VALUES (?, 'shopee', ?, ?, 'recebido', '', ?)`
  ).bind(eventId, clean(body && body.code, 20), orderSn, nowIso()).run();
  if (!orderSn) return { ignored: "sem_pedido" };
  const detail = shopeeResponse(await shopeeFetch(env, "/api/v2/order/get_order_detail", {
    query: {
      order_sn_list: orderSn,
      response_optional_fields: "item_list,buyer_username,total_amount",
    },
  }, deps));
  const order = (detail.order_list || [])[0];
  if (!order) return { ignored: "pedido_nao_encontrado" };
  const result = await processMarketplaceOrder(env, "shopee", normalizeShopeeOrder(order), deps);
  await env.DB.prepare(
    "UPDATE marketplace_events SET status = 'processado', processed_at = ? WHERE id = ?"
  ).bind(nowIso(), eventId).run();
  return result;
}

/* ================= Amazon SP-API (oficial) =================
   Aplicação privada de vendedor Professional: credenciais LWA +
   refresh token + seller_id só em variáveis do Cloudflare; access
   token (1h) criptografado no D1 (linha id=3). Sem credenciais, a
   tela mostra ligação pendente e o popup funciona assistido.
   Pedidos por reconciliação (Orders API) no botão Conferir pedidos. */

export function amazonConfig(env) {
  const clientId = String((env && env.AMAZON_LWA_CLIENT_ID) || "").trim();
  const clientSecret = String((env && env.AMAZON_LWA_CLIENT_SECRET) || "").trim();
  const refreshToken = String((env && env.AMAZON_REFRESH_TOKEN) || "").trim();
  const sellerId = String((env && env.AMAZON_SELLER_ID) || "").trim();
  const marketplaceId = String((env && env.AMAZON_MARKETPLACE_ID) || "").trim() ||
    "A2Q3Y263D00KWC"; // Amazon Brasil
  const apiHost = String((env && env.AMAZON_SP_API_HOST) || "").trim().replace(/\/$/, "") ||
    "https://sellingpartnerapi-na.amazon.com";
  return { clientId, clientSecret, refreshToken, sellerId, marketplaceId, apiHost,
    configured: !!(clientId && clientSecret && refreshToken && sellerId) };
}

export async function amazonConnectionStatus(env) {
  const cfg = amazonConfig(env);
  let row = null;
  try {
    await ensureAnunciosTables(env);
    row = await env.DB.prepare(
      "SELECT seller_id, status, last_error, connected_at FROM marketplace_connection WHERE id = 3"
    ).first();
  } catch {}
  return {
    configured: cfg.configured,
    connected: cfg.configured,
    sellerId: cfg.configured ? cfg.sellerId : "",
    nickname: "",
    status: cfg.configured ? "ligado_credenciais" : "pendente_configuracao",
    lastError: (row && row.last_error) || "",
    connectedAt: (row && row.connected_at) || "",
    marketplaceId: cfg.marketplaceId,
    webhookUrl: "",
  };
}

async function amazonAccessToken(env, deps = {}) {
  await ensureAnunciosTables(env);
  const cfg = amazonConfig(env);
  if (!cfg.configured) {
    throw new Error("Amazon ainda não configurada no servidor (faltam AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET, AMAZON_REFRESH_TOKEN e AMAZON_SELLER_ID no Cloudflare).");
  }
  if (deps.accessToken) return deps.accessToken;
  const row = await env.DB.prepare(
    "SELECT * FROM marketplace_connection WHERE id = 3"
  ).first();
  if (row && row.access_token_enc && row.token_expires_at &&
      new Date(row.token_expires_at).getTime() > Date.now() + 5 * 60 * 1000) {
    try { return await decryptSecret(env, row.access_token_enc); } catch {}
  }
  const fetchImpl = deps.fetchImpl || fetch;
  const res = await fetchImpl("https://api.amazon.com/auth/o2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "refresh_token", refresh_token: cfg.refreshToken,
      client_id: cfg.clientId, client_secret: cfg.clientSecret,
    }).toString(),
    signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const msg = "Amazon não aceitou as credenciais: " +
      clean(data.error_description || data.error || res.status, 200);
    await env.DB.prepare(
      `INSERT INTO marketplace_connection
       (id, channel, seller_id, status, last_error, updated_at)
       VALUES (3, 'amazon', ?, 'erro', ?, ?)
       ON CONFLICT(id) DO UPDATE SET channel = 'amazon',
         seller_id = excluded.seller_id, status = 'erro',
         last_error = excluded.last_error, updated_at = excluded.updated_at`
    ).bind(cfg.sellerId, msg, nowIso()).run().catch(() => {});
    throw new Error(msg);
  }
  const now = nowIso();
  const expires = new Date(Date.now() + (Number(data.expires_in) || 3600) * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO marketplace_connection
     (id, channel, seller_id, nickname, access_token_enc, refresh_token_enc,
      token_expires_at, scope, status, last_error, refresh_claim, connected_at, updated_at)
     VALUES (3, 'amazon', ?, '', ?, '', ?, '', 'conectado', '', '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       channel = 'amazon', seller_id = excluded.seller_id,
       access_token_enc = excluded.access_token_enc,
       token_expires_at = excluded.token_expires_at,
       status = 'conectado', last_error = '',
       connected_at = CASE WHEN marketplace_connection.connected_at = ''
         THEN excluded.connected_at ELSE marketplace_connection.connected_at END,
       updated_at = excluded.updated_at`
  ).bind(cfg.sellerId, await encryptSecret(env, data.access_token), expires, now, now).run();
  return data.access_token;
}

async function amazonFetch(env, path, options = {}, deps = {}) {
  const cfg = amazonConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const token = await amazonAccessToken(env, deps);
  const url = new URL(cfg.apiHost + path);
  for (const [k, v] of Object.entries(options.query || {})) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  const res = await fetchImpl(url.toString(), {
    method: options.method || "GET",
    headers: {
      "x-amz-access-token": token, Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const first = data.errors && data.errors[0];
    const err = new Error("Amazon recusou: " +
      clean((first && (first.message || first.code)) || res.status, 300));
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

export function buildAmazonPayload(product, data, photos, marketplaceId) {
  const mp = marketplaceId || "A2Q3Y263D00KWC";
  const attr = (value, extra = {}) => [{ value, marketplace_id: mp, ...extra }];
  const attributes = {
    item_name: attr(clean(data.title, 250), { language_tag: "pt_BR" }),
    brand: attr(clean(data.brand, 80)),
    manufacturer: attr(clean(data.brand, 80)),
    model_number: attr(clean(data.model, 80)),
    part_number: attr(clean(data.model, 80)),
    product_description: attr(cleanText(data.description, 6000), { language_tag: "pt_BR" }),
    condition_type: attr(data.condition === "used" ? "used_good" : "new_new"),
    purchasable_offer: [{
      marketplace_id: mp, currency: "BRL",
      our_price: [{ schedule: [{ value_with_tax: money(data.price) }] }],
    }],
    fulfillment_availability: [{
      fulfillment_channel_code: "DEFAULT",
      quantity: Math.max(0, Math.trunc(Number(product.stock))),
    }],
    item_package_weight: [{ value: Math.max(0.01, Number(data.weight) || 0.5),
      unit: "kilograms", marketplace_id: mp }],
    item_package_dimensions: [{
      length: { value: Math.max(1, Number(data.length) || 1), unit: "centimeters" },
      width: { value: Math.max(1, Number(data.width) || 1), unit: "centimeters" },
      height: { value: Math.max(1, Number(data.height) || 1), unit: "centimeters" },
      marketplace_id: mp,
    }],
  };
  const image = (photos || []).find((p) => p.publicUrl);
  if (image) {
    attributes.main_product_image_locator = [{
      media_location: image.publicUrl, marketplace_id: mp,
    }];
  }
  if (data.gtin && !data.gtin_exempt) {
    attributes.externally_assigned_product_identifier = [{
      type: "ean", value: clean(data.gtin, 20), marketplace_id: mp,
    }];
  }
  for (const [k, v] of Object.entries(data.attributes || {})) {
    const key = clean(k, 80).toLowerCase();
    if (key && v && !attributes[key]) attributes[key] = attr(String(v));
  }
  return {
    productType: clean(data.category_id, 80).toUpperCase(),
    requirements: "LISTING",
    attributes,
  };
}

const amazonSku = (product, data) => {
  const raw = clean((data && data.external_id) || product.id, 80);
  return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(raw) ? raw : product.id;
};

export async function amazonPublishOrUpdate(env, productId, rawData, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const saved = await saveListingDraft(env, productId, "amazon", rawData);
  if (saved.error) return saved;
  const data = saved.data;
  const photos = await productPhotos(env, product);
  const errors = validateListingData(product, "amazon", data, photos);
  if (errors.length) return { error: errors.join(" "), errors };
  const cfg = amazonConfig(env);
  const existing = await getListing(env, productId, "amazon");
  const sku = amazonSku(product, { external_id: (existing && existing.external_id) || data.external_id });
  try {
    if (!cfg.configured && !deps.accessToken) {
      throw new Error("Amazon ainda não configurada no servidor. O rascunho ficou guardado; configure as credenciais ou publique pelo modo assistido.");
    }
    const result = await amazonFetch(env,
      "/listings/2021-08-01/items/" + encodeURIComponent(cfg.sellerId || deps.sellerId || "") +
      "/" + encodeURIComponent(sku), {
        method: "PUT",
        query: { marketplaceIds: cfg.marketplaceId },
        body: buildAmazonPayload(product, data, photos, cfg.marketplaceId),
      }, deps);
    const issues = Array.isArray(result.issues) ? result.issues : [];
    const hard = issues.filter((i) => String(i.severity || "").toUpperCase() === "ERROR");
    if (result.status === "INVALID" || hard.length) {
      const msg = "Amazon recusou a oferta: " +
        hard.map((i) => clean(i.message || i.code, 180)).filter(Boolean).join(" · ");
      await setListingFields(env, productId, "amazon", {
        external_id: sku, last_error: clean(msg, 400),
      });
      return { error: msg };
    }
    await setListingFields(env, productId, "amazon", {
      external_id: sku, status: "publicado",
      price: money(data.price), title: clean(data.title, 200),
      published_at: (existing && existing.published_at) || nowIso(),
      pause_reason: "",
      last_error: issues.length
        ? "Amazon aceitou com avisos: " + issues.map((i) => clean(i.message || i.code, 140)).join(" · ")
        : "",
    });
    return {
      ok: true,
      warning: issues.length ? "Oferta enviada à Amazon com avisos — confira no Seller Central." : "",
      listing: listingShape(await getListing(env, productId, "amazon")),
    };
  } catch (err) {
    await setListingFields(env, productId, "amazon", {
      last_error: clean(err.message, 400),
    }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

async function amazonSetQuantity(env, sku, quantity, deps = {}) {
  const cfg = amazonConfig(env);
  return amazonFetch(env,
    "/listings/2021-08-01/items/" + encodeURIComponent(cfg.sellerId || deps.sellerId || "") +
    "/" + encodeURIComponent(sku), {
      method: "PATCH",
      query: { marketplaceIds: cfg.marketplaceId },
      body: {
        productType: "PRODUCT",
        patches: [{
          op: "replace", path: "/attributes/fulfillment_availability",
          value: [{ fulfillment_channel_code: "DEFAULT", quantity }],
        }],
      },
    }, deps);
}

export async function amazonSetStatus(env, productId, action, deps = {}) {
  await ensureAnunciosTables(env);
  const existing = await getListing(env, productId, "amazon");
  if (!existing || !existing.external_id) {
    return { error: "Este produto ainda não tem oferta automática na Amazon. Use Publicar ou guarde o link no modo assistido." };
  }
  const cfg = amazonConfig(env);
  try {
    if (action === "pausar") {
      await amazonSetQuantity(env, existing.external_id, 0, deps);
      await setListingFields(env, productId, "amazon", {
        status: "pausado", pause_reason: "manual", last_error: "",
      });
    } else if (action === "reativar") {
      const product = await getProduct(env, productId);
      if (!product || !(Number(product.stock) > 0)) return { error: "Estoque zerado: reponha antes de reativar." };
      await amazonSetQuantity(env, existing.external_id,
        Math.trunc(Number(product.stock)), deps);
      await setListingFields(env, productId, "amazon", {
        status: "publicado", pause_reason: "", last_error: "",
      });
    } else if (action === "encerrar") {
      await amazonFetch(env,
        "/listings/2021-08-01/items/" + encodeURIComponent(cfg.sellerId || deps.sellerId || "") +
        "/" + encodeURIComponent(existing.external_id), {
          method: "DELETE", query: { marketplaceIds: cfg.marketplaceId },
        }, deps);
      await setListingFields(env, productId, "amazon", {
        status: "encerrado", pause_reason: "", last_error: "",
      });
    } else return { error: "acao_invalida" };
    return { ok: true, listing: listingShape(await getListing(env, productId, "amazon")) };
  } catch (err) {
    await setListingFields(env, productId, "amazon", { last_error: clean(err.message, 400) }).catch(() => {});
    return { error: clean(err.message, 500) };
  }
}

export async function amazonListExisting(env, deps = {}) {
  const cfg = amazonConfig(env);
  if (!cfg.configured && !deps.accessToken) {
    return { error: "Amazon ainda não configurada no servidor." };
  }
  const data = await amazonFetch(env,
    "/listings/2021-08-01/items/" + encodeURIComponent(cfg.sellerId || deps.sellerId || ""), {
      query: {
        marketplaceIds: cfg.marketplaceId, pageSize: 20,
        includedData: "summaries,offers,fulfillmentAvailability",
      },
    }, deps);
  const { results: linked } = await env.DB.prepare(
    "SELECT product_id, external_id FROM marketplace_listings WHERE channel = 'amazon' AND external_id <> ''"
  ).all();
  const linkedMap = new Map((linked || []).map((l) => [l.external_id, l.product_id]));
  return {
    items: (data.items || []).map((item) => {
      const summary = (item.summaries || [])[0] || {};
      const offer = (item.offers || [])[0] || {};
      const availability = (item.fulfillmentAvailability || [])[0] || {};
      return {
        id: String(item.sku || ""), title: clean(summary.itemName, 160),
        asin: clean(summary.asin, 20), status: clean(summary.status, 40),
        price: money(offer.price && offer.price.amount),
        available_quantity: Number(availability.quantity || 0),
        seller_sku: String(item.sku || ""),
        linked_product_id: linkedMap.get(String(item.sku || "")) || "",
      };
    }).filter((i) => i.id),
  };
}

export async function amazonLinkExisting(env, productId, externalId, deps = {}) {
  await ensureAnunciosTables(env);
  const product = await getProduct(env, productId);
  if (!product) return { error: "produto_nao_encontrado" };
  const sku = clean(externalId, 80);
  if (!sku) return { error: "SKU da Amazon inválido." };
  const cfg = amazonConfig(env);
  const item = await amazonFetch(env,
    "/listings/2021-08-01/items/" + encodeURIComponent(cfg.sellerId || deps.sellerId || "") +
    "/" + encodeURIComponent(sku), {
      query: { marketplaceIds: cfg.marketplaceId,
        includedData: "summaries,offers,fulfillmentAvailability" },
    }, deps);
  const summary = (item.summaries || [])[0] || {};
  const existing = await getListing(env, productId, "amazon");
  if (!existing) {
    await saveListingDraft(env, productId, "amazon",
      defaultListingData(product, "amazon", null));
  }
  const saved = await saveListingDraft(env, productId, "amazon", {
    ...defaultListingData(product, "amazon", await getListing(env, productId, "amazon")),
    external_id: sku,
  });
  if (saved.error) return saved;
  await setListingFields(env, productId, "amazon", {
    external_id: sku, status: "publicado",
    title: clean(summary.itemName, 200) || product.name,
    url: summary.asin ? "https://www.amazon.com.br/dp/" + clean(summary.asin, 20) : "",
    published_at: nowIso(), last_error: "",
  });
  return { ok: true, listing: listingShape(await getListing(env, productId, "amazon")) };
}

export async function syncAmazonStock(env, productIds, deps = {}) {
  try {
    await ensureAnunciosTables(env);
    const cfg = amazonConfig(env);
    if (!cfg.configured && !deps.accessToken) return { skipped: true };
    let sql = `SELECT l.*, p.stock FROM marketplace_listings l
      JOIN products p ON p.id = l.product_id
      WHERE l.channel = 'amazon' AND l.external_id <> ''
        AND l.status IN ('publicado', 'pausado')`;
    const binds = [];
    if (Array.isArray(productIds) && productIds.length) {
      sql += " AND l.product_id IN (" + productIds.map(() => "?").join(",") + ")";
      binds.push(...productIds);
    }
    const { results } = await env.DB.prepare(sql).bind(...binds).all();
    for (const listing of results || []) {
      const stock = Math.max(0, Math.trunc(Number(listing.stock)));
      // Pausa manual dele nunca é desfeita sozinha.
      if (listing.status === "pausado" && listing.pause_reason === "manual") continue;
      try {
        await amazonSetQuantity(env, listing.external_id, stock, deps);
        if (stock <= 0 && listing.status === "publicado") {
          await setListingFields(env, listing.product_id, "amazon", {
            status: "pausado", pause_reason: "estoque", last_error: "",
          });
        } else if (stock > 0 && listing.status === "pausado" &&
                   listing.pause_reason === "estoque") {
          await setListingFields(env, listing.product_id, "amazon", {
            status: "publicado", pause_reason: "", last_error: "",
          });
        }
      } catch (err) {
        await setListingFields(env, listing.product_id, "amazon", {
          last_error: "Sincronizar estoque: " + clean(err.message, 300),
        }).catch(() => {});
      }
    }
    return { ok: true, total: (results || []).length };
  } catch (err) {
    console.error("anuncios: sincronizar estoque Amazon falhou", err);
    return { error: clean(err.message, 240) };
  }
}

export async function amazonSyncOrders(env, deps = {}) {
  const cfg = amazonConfig(env);
  if (!cfg.configured && !deps.accessToken) {
    return { error: "Amazon ainda não configurada no servidor." };
  }
  const createdAfter = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const createdBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  let nextToken = "";
  let processed = 0;
  for (let page = 0; page < 3; page++) {
    const data = await amazonFetch(env, "/orders/v0/orders", {
      query: nextToken ? { NextToken: nextToken } : {
        MarketplaceIds: cfg.marketplaceId,
        CreatedAfter: createdAfter, CreatedBefore: createdBefore,
        OrderStatuses: "Pending,Unshipped,PartiallyShipped,Shipped,Canceled",
        MaxResultsPerPage: 50,
      },
    }, deps);
    const payload = data.payload || {};
    for (const order of payload.Orders || []) {
      const itemsData = await amazonFetch(env,
        "/orders/v0/orders/" + encodeURIComponent(order.AmazonOrderId) + "/orderItems",
        {}, deps);
      const rawItems = ((itemsData.payload || {}).OrderItems || []).map((item) => {
        const qty = Math.max(1, Math.trunc(Number(item.QuantityOrdered) || 1));
        const amount = Number(item.ItemPrice && item.ItemPrice.Amount) || 0;
        return {
          external_id: clean(item.SellerSKU, 80),
          sku: clean(item.SellerSKU, 80),
          qty, name: clean(item.Title, 160),
          price: qty ? money(amount / qty) : money(amount),
        };
      });
      const status = clean(order.OrderStatus, 40);
      await processMarketplaceOrder(env, "amazon", {
        id: String(order.AmazonOrderId || ""),
        paid: ["Unshipped", "PartiallyShipped", "Shipped"].includes(status),
        cancelled: status === "Canceled",
        rawStatus: status,
        total: money(order.OrderTotal && order.OrderTotal.Amount),
        cliente: { nome: clean(order.BuyerInfo && order.BuyerInfo.BuyerName, 120) },
        createdAt: clean(order.PurchaseDate, 40),
        items: rawItems,
      }, deps);
      processed++;
    }
    nextToken = payload.NextToken || "";
    if (!nextToken) break;
  }
  return { ok: true, processed };
}

export async function amazonTestConnection(env, deps = {}) {
  const data = await amazonFetch(env, "/sellers/v1/marketplaceParticipations", {}, deps);
  const participations = data.payload || [];
  const br = participations.find((p) =>
    p.marketplace && p.marketplace.id === amazonConfig(env).marketplaceId);
  return { ok: true, brasil: !!br, marketplaces: participations.length };
}

export async function shopeeTestConnection(env, deps = {}) {
  const data = shopeeResponse(await shopeeFetch(env, "/api/v2/shop/get_shop_info", {}, deps));
  return { ok: true, shopName: clean(data.shop_name, 120), region: clean(data.region, 20) };
}

/* Sincroniza estoque do painel para todos os canais automáticos
   ligados. Cada um falha sozinho sem derrubar os outros nem o
   fluxo principal (venda, edição de produto, comprovante). */
export async function syncMarketplaceStock(env, productIds, deps = {}) {
  const results = await Promise.allSettled([
    syncMlStock(env, productIds, deps),
    syncShopeeStock(env, productIds, deps),
    syncAmazonStock(env, productIds, deps),
  ]);
  return { ok: true, results: results.map((r) => r.status) };
}
