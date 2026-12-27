import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  CHANNELS, ensureAnunciosTables, listAnuncios, channelSetStatus,
  channelMarkSold, olxSetStatus, olxMarkSold, validateListingData,
  createShopeeOAuthStart, handleShopeeCallback, shopeeConnectionStatus,
  shopeePublishOrUpdate, shopeeSetStatus, syncShopeeStock, shopeeSyncOrders,
  amazonPublishOrUpdate, amazonSetStatus, amazonSyncOrders,
  buildShopeePayload, buildAmazonPayload, verifyShopeePush, shopeeSign,
} from '../src/functions/_anuncios.js';

const sqlite = new DatabaseSync(':memory:');
function stmt(sql) {
  let binds = [];
  return {
    bind(...args) { binds = args; return this; },
    async run() { const r = sqlite.prepare(sql).run(...binds); return { meta: { changes: Number(r.changes) } }; },
    async first() { return sqlite.prepare(sql).get(...binds) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...binds) }; },
  };
}
const env = {
  DB: { prepare: stmt, async batch(stmts) { const o = []; for (const s of stmts) o.push(await s.run()); return o; } },
  ADMIN_PASSWORD: 'teste-admin',
  SHOPEE_PARTNER_ID: '12345', SHOPEE_PARTNER_KEY: 'chave-teste-shopee',
};
sqlite.exec(`
CREATE TABLE products (id TEXT PRIMARY KEY, server_id TEXT, name TEXT, price REAL, stock INTEGER,
 category TEXT, image TEXT, card_image TEXT, description TEXT, detail_text TEXT,
 active INTEGER, digital INTEGER, featured INTEGER, sort INTEGER,
 weight REAL, width REAL, height REAL, length REAL, updated_at TEXT);
CREATE TABLE product_images (product_id TEXT, sort INTEGER, image TEXT);
CREATE TABLE orders (external_reference TEXT PRIMARY KEY, status TEXT, total REAL, frete REAL,
 items_json TEXT, cliente_json TEXT, payment_id TEXT, stock_decremented INTEGER,
 origem TEXT, motivo TEXT, payment_method TEXT, payment_details_json TEXT,
 email_sent INTEGER, created_at TEXT, updated_at TEXT);
CREATE TABLE support_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT, nome TEXT,
 email TEXT, whatsapp TEXT, cidade TEXT, mensagem TEXT, lido INTEGER, created_at TEXT);
INSERT INTO products VALUES
 ('notebook','notebook','Notebook Teste',1000,30,'Notebooks','assets/notebook.webp','',
  'Notebook de teste','Notebook de teste completo',1,0,0,1,2,35,5,25,''),
 ('mouse','mouse','Mouse Teste',100,2,'Perifericos','assets/mouse.webp','',
  'Mouse de teste','Mouse de teste completo',1,0,0,2,0.2,10,5,15,''),
 ('teclado','teclado','Teclado Teste',200,2,'Perifericos','assets/teclado.webp','',
  'Teclado de teste','Teclado de teste completo',1,0,0,3,0.8,15,4,45,''),
 ('appjus','appjus','APPJUS',99,100,'Sistemas','','','digital','digital',1,1,0,4,0,0,0,0,''),
 ('zerado','zerado','Produto Zerado',50,0,'Pecas','assets/x.webp','','x','produto zerado teste',0,0,0,5,1,10,10,10,'');
`);
await ensureAnunciosTables(env);
const stock = id => sqlite.prepare('SELECT stock FROM products WHERE id=?').get(id).stock;
assert.equal(CHANNELS.length, 13);

const base = {
  title: 'Notebook Teste', description: 'Notebook de teste completo e revisado',
  price: 1100, condition: 'new', brand: 'Marca', model: 'Modelo',
  gtin_exempt: true, weight: 2, width: 35, height: 5, length: 25,
  category_id: '123456', category_name: 'Notebooks',
};
const urls = {
  shopee: 'https://shopee.com.br/product/111/222',
  amazon: 'https://www.amazon.com.br/dp/B012345678',
  magalu: 'https://www.magazineluiza.com.br/notebook/p/123',
  americanas: 'https://www.americanas.com.br/produto/123',
  casasbahia: 'https://www.casasbahia.com.br/produto/123',
  tiktok: 'https://www.tiktok.com/@loja/product/123',
  shein: 'https://br.shein.com/produto-p-123.html',
  facebook: 'https://www.facebook.com/marketplace/item/123',
  kabum: 'https://www.kabum.com.br/produto/123',
  carrefour: 'https://www.carrefour.com.br/produto/p/123',
  enjoei: 'https://www.enjoei.com.br/p/notebook-123',
};
for (const [canal, url] of Object.entries(urls)) {
  const data = { ...base, url, external_id: 'EXT-' + canal };
  if (canal === 'amazon') data.category_id = 'NOTEBOOK_COMPUTER';
  let r = await channelSetStatus(env, 'notebook', canal, data, 'publicado');
  assert.equal(r.listing && r.listing.status, 'publicado', canal + ' ' + JSON.stringify(r));
  const antes = stock('notebook');
  r = await channelMarkSold(env, 'notebook', canal, { qty: 1, price: 1100, idempotencyKey: 'venda-' + canal });
  assert.equal(r.ok, true, canal);
  assert.equal(stock('notebook'), antes - 1, canal);
  r = await channelMarkSold(env, 'notebook', canal, { qty: 1, price: 1100, idempotencyKey: 'venda-' + canal });
  assert.equal(r.duplicate, true, canal);
  assert.equal(stock('notebook'), antes - 1, canal + ' duplicou');
  const pedido = sqlite.prepare('SELECT origem FROM orders WHERE external_reference=?').get(r.ref);
  assert.equal(pedido.origem, canal);
}
// Mercado Livre assistido simples: sem ligar conta, sem categoria/GTIN
let r = await channelSetStatus(env, 'notebook', 'mercadolivre', {
  title: 'Notebook Teste', description: 'Notebook de teste completo e revisado',
  price: 1150, url: 'https://produto.mercadolivre.com.br/MLB-123456789',
  external_id: 'MLB123456789',
}, 'publicado');
assert.equal(r.listing && r.listing.status, 'publicado', JSON.stringify(r));
const antesMl = stock('notebook');
r = await channelMarkSold(env, 'notebook', 'mercadolivre', { qty: 1, price: 1150, idempotencyKey: 'venda-ml-assistido' });
assert.equal(r.ok, true); assert.equal(stock('notebook'), antesMl - 1);
r = await channelMarkSold(env, 'notebook', 'mercadolivre', { qty: 1, price: 1150, idempotencyKey: 'venda-ml-assistido' });
assert.equal(r.duplicate, true); assert.equal(stock('notebook'), antesMl - 1);
assert.equal(sqlite.prepare("SELECT origem FROM orders WHERE external_reference='ML-venda-ml-assistido'").get().origem, 'mercadolivre');

// OLX regressão
r = await olxSetStatus(env, 'notebook', { ...base, url: 'https://www.olx.com.br/anuncio-1' }, 'publicado');
assert.equal(r.listing.status, 'publicado');
r = await olxMarkSold(env, 'notebook', { qty: 1, price: 1100, idempotencyKey: 'venda-olx' });
assert.equal(r.ok, true);

// Estoque insuficiente: sem baixa parcial, sem pedido órfão
const antesInsuf = stock('notebook');
r = await channelMarkSold(env, 'notebook', 'magalu', { qty: 999, price: 1100, idempotencyKey: 'venda-grande' });
assert.ok(r.error); assert.equal(stock('notebook'), antesInsuf);
assert.equal(sqlite.prepare("SELECT COUNT(*) c FROM orders WHERE external_reference='MAGALU-venda-grande'").get().c, 0);

// Validações: digital, zerado, link de outro domínio, usado no KaBuM, título longo
r = await channelSetStatus(env, 'appjus', 'shopee', { ...base, url: urls.shopee }, 'publicado');
assert.ok(/digital/.test(r.error));
r = await channelSetStatus(env, 'zerado', 'facebook', { ...base, title: 'Produto Zerado', url: urls.facebook }, 'publicado');
assert.ok(/zerado/i.test(r.error));
r = await channelSetStatus(env, 'notebook', 'kabum', { ...base, url: 'https://exemplo.com/produto' }, 'publicado');
assert.ok(/não parece/.test(r.error));
const notebook = sqlite.prepare("SELECT * FROM products WHERE id='notebook'").get();
assert.ok(validateListingData(notebook, 'kabum', { ...base, condition: 'used' }, [{ publicUrl: 'x' }])
  .some(e => /produto novo/.test(e)));
assert.ok(validateListingData(notebook, 'enjoei', { ...base, title: 'x'.repeat(90) }, [{ publicUrl: 'x' }])
  .some(e => /limite/.test(e)));

// Filtros por canal/situação
let lista = await listAnuncios(env, { canal: 'shopee', situacao: 'publicado' });
assert.ok(lista.items.some(p => p.id === 'notebook'));
assert.equal(lista.channels.length, 13);
assert.ok(lista.items[0].listings);
lista = await listAnuncios(env, { canal: 'kabum', situacao: 'sem_anuncio' });
assert.ok(!lista.items.some(p => p.id === 'notebook'));

// Payloads
const sp = buildShopeePayload(notebook, { ...base, category_id: '123' }, ['img1'], [9001]);
assert.equal(sp.category_id, 123); assert.equal(sp.logistic_info[0].logistic_id, 9001);
const am = buildAmazonPayload(notebook, { ...base, category_id: 'notebook_computer' },
  [{ publicUrl: 'https://example.com/assets/notebook.webp' }], 'A2Q3Y263D00KWC');
assert.equal(am.productType, 'NOTEBOOK_COMPUTER');
assert.equal(am.attributes.fulfillment_availability[0].quantity, stock('notebook'));

// Shopee OAuth + publicar/pausar/sincronizar/pedidos (simulado)
const start = await createShopeeOAuthStart(env);
assert.ok(start.url.includes('open.shopee.com.br/auth'));
const state = new URL(new URL(start.url).searchParams.get('redirect')).searchParams.get('state');
let shopeeOrderStatus = 'READY_TO_SHIP';
const shopeeCalls = [];
const fetchShopee = async (url, options = {}) => {
  const u = String(url); shopeeCalls.push(u);
  const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
  if (u.includes('/auth/token/get')) return json({ access_token: 'tok-shopee', refresh_token: 'ref-shopee', expire_in: 14400 });
  if (u.includes('upload_image_by_url')) return json({ response: { image_info_list: [{ image_id: 'img1' }] } });
  if (u.includes('get_channel_list')) return json({ response: { logistics_channel_list: [{ logistics_channel_id: 9001, enabled: true }] } });
  if (u.includes('/product/add_item')) return json({ response: { item_id: 987654 } });
  if (u.includes('get_order_list')) {
    const status = new URL(u).searchParams.get('order_status');
    const match = (shopeeOrderStatus === 'CANCELLED' && status === 'CANCELLED') ||
      (shopeeOrderStatus !== 'CANCELLED' && status === shopeeOrderStatus);
    return json({ response: { order_list: match ? [{ order_sn: 'SN1' }] : [] } });
  }
  if (u.includes('get_order_detail')) return json({ response: { order_list: [{
    order_sn: 'SN1', order_status: shopeeOrderStatus, total_amount: 120,
    buyer_username: 'cliente.teste', create_time: Math.floor(Date.now() / 1000),
    item_list: [{ item_id: 987654, item_name: 'Mouse Teste', item_sku: 'mouse',
      model_quantity_purchased: 1, model_discounted_price: 120 }],
  }] } });
  return json({ response: {} });
};
const callback = new URL('https://example.com/api/anuncios?acao=shopee-callback');
callback.searchParams.set('code', 'codigo'); callback.searchParams.set('shop_id', '555');
callback.searchParams.set('state', state);
r = await handleShopeeCallback(env, callback, { fetchImpl: fetchShopee });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal((await shopeeConnectionStatus(env)).connected, true);
const storedShopee = sqlite.prepare('SELECT access_token_enc FROM marketplace_connection WHERE id=2').get();
assert.ok(!storedShopee.access_token_enc.includes('tok-shopee'));

r = await shopeePublishOrUpdate(env, 'mouse', {
  ...base, title: 'Mouse Teste', description: 'Mouse de teste completo', price: 120,
}, { fetchImpl: fetchShopee });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.listing.external_id, '987654');
r = await shopeeSetStatus(env, 'mouse', 'pausar', { fetchImpl: fetchShopee });
assert.equal(r.listing.status, 'pausado');
r = await shopeeSetStatus(env, 'mouse', 'reativar', { fetchImpl: fetchShopee });
assert.equal(r.listing.status, 'publicado');

r = await shopeeSyncOrders(env, { fetchImpl: fetchShopee });
assert.equal(r.processed, 1); assert.equal(stock('mouse'), 1);
r = await shopeeSyncOrders(env, { fetchImpl: fetchShopee });
assert.equal(stock('mouse'), 1, 'pedido Shopee duplicou baixa');
shopeeOrderStatus = 'CANCELLED';
r = await shopeeSyncOrders(env, { fetchImpl: fetchShopee });
assert.equal(stock('mouse'), 2, 'cancelamento Shopee não devolveu');
r = await shopeeSyncOrders(env, { fetchImpl: fetchShopee });
assert.equal(stock('mouse'), 2, 'cancelamento Shopee devolveu duas vezes');

// Sincronizar estoque Shopee: zerou pausa, voltou reativa
sqlite.prepare("UPDATE products SET stock=0 WHERE id='mouse'").run();
await syncShopeeStock(env, ['mouse'], { fetchImpl: fetchShopee });
assert.equal(sqlite.prepare("SELECT status FROM marketplace_listings WHERE product_id='mouse' AND channel='shopee'").get().status, 'pausado');
sqlite.prepare("UPDATE products SET stock=3 WHERE id='mouse'").run();
await syncShopeeStock(env, ['mouse'], { fetchImpl: fetchShopee });
assert.equal(sqlite.prepare("SELECT status FROM marketplace_listings WHERE product_id='mouse' AND channel='shopee'").get().status, 'publicado');

// Assinatura push Shopee
const corpo = JSON.stringify({ code: 3, data: { ordersn: 'SN1' } });
const assinatura = await shopeeSign(env.SHOPEE_PARTNER_KEY,
  'https://example.com/api/marketplace-webhook?canal=shopee|' + corpo);
assert.equal(await verifyShopeePush(env,
  'https://example.com/api/marketplace-webhook?canal=shopee', corpo, assinatura), true);
assert.equal(await verifyShopeePush(env,
  'https://example.com/api/marketplace-webhook?canal=shopee', corpo, 'errada'), false);

// Amazon publicar/pausar/pedidos (simulado)
Object.assign(env, {
  AMAZON_LWA_CLIENT_ID: 'amzn1.teste', AMAZON_LWA_CLIENT_SECRET: 'segredo-teste',
  AMAZON_REFRESH_TOKEN: 'refresh-teste', AMAZON_SELLER_ID: 'SELLERTESTE',
});
let amazonOrderStatus = 'Unshipped';
const fetchAmazon = async (url, options = {}) => {
  const u = String(url);
  const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
  if (u.includes('api.amazon.com/auth/o2/token')) return json({ access_token: 'tok-amazon', expires_in: 3600 });
  if (u.includes('/listings/2021-08-01/items/')) return json({ sku: 'teclado', status: 'ACCEPTED', issues: [] });
  if (u.includes('/orders/v0/orders/') && u.includes('orderItems')) return json({ payload: { OrderItems: [{
    SellerSKU: 'teclado', Title: 'Teclado Teste', QuantityOrdered: 1,
    ItemPrice: { Amount: 240 },
  }] } });
  if (u.includes('/orders/v0/orders')) return json({ payload: { Orders: [{
    AmazonOrderId: '701-1234567-1234567', OrderStatus: amazonOrderStatus,
    OrderTotal: { Amount: 240 }, PurchaseDate: new Date().toISOString(),
    BuyerInfo: { BuyerName: 'Cliente Teste' },
  }] } });
  return json({});
};
r = await amazonPublishOrUpdate(env, 'teclado', {
  ...base, title: 'Teclado Teste', description: 'Teclado de teste completo',
  price: 240, category_id: 'KEYBOARD',
}, { fetchImpl: fetchAmazon });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.listing.external_id, 'teclado');
const storedAmazon = sqlite.prepare('SELECT access_token_enc FROM marketplace_connection WHERE id=3').get();
assert.ok(!storedAmazon.access_token_enc.includes('tok-amazon'));
r = await amazonSetStatus(env, 'teclado', 'pausar', { fetchImpl: fetchAmazon });
assert.equal(r.listing.status, 'pausado');
r = await amazonSetStatus(env, 'teclado', 'reativar', { fetchImpl: fetchAmazon });
assert.equal(r.listing.status, 'publicado');

r = await amazonSyncOrders(env, { fetchImpl: fetchAmazon });
assert.equal(r.processed, 1); assert.equal(stock('teclado'), 1);
r = await amazonSyncOrders(env, { fetchImpl: fetchAmazon });
assert.equal(stock('teclado'), 1, 'pedido Amazon duplicou baixa');
amazonOrderStatus = 'Canceled';
r = await amazonSyncOrders(env, { fetchImpl: fetchAmazon });
assert.equal(stock('teclado'), 2, 'cancelamento Amazon não devolveu');
r = await amazonSyncOrders(env, { fetchImpl: fetchAmazon });
assert.equal(stock('teclado'), 2, 'cancelamento Amazon devolveu duas vezes');

// Desenho final: caixinhas (só uma por vez) + um botão Enviar
const front = readFileSync(new URL('../src/anuncios-admin.js', import.meta.url), 'utf8');
assert.ok(front.includes('type="radio" name="an-escolha-canal"'), 'caixinha do popup pequeno deve ser radio (só uma por vez)');
assert.ok(front.includes('renderEscolherCanal'), 'Enviar abre popup pequeno de escolha');
assert.ok(!front.includes('data-an-caixinha'), 'sem caixinhas ocupando a lista de produtos');
assert.ok(front.includes('data-an-enviar'), 'um botão Enviar por produto');
assert.ok(front.includes('Escolha um e-commerce e toque em Enviar'), 'Enviar sem seleção pede escolha');
assert.ok(front.includes('abrirProduto(p.id, marcada.value)'), 'Enviar abre só o canal escolhido');
assert.ok(front.includes('Copiar tudo mastigado'), 'copiar tudo mastigado');
assert.ok(front.includes('Baixar foto'), 'fotos baixáveis');
assert.ok(front.includes('A confirmação final é no e-commerce'), 'frase clara sem fingir envio direto');
assert.ok(!front.includes('data-an-canal='), 'sem botão separado por canal no card');
assert.ok(front.includes('Postar direto'), 'direto com botão claro quando ligado');
assert.ok(front.includes('Ligar conta'), 'ligar conta quando não ligado');
assert.ok(front.includes('Só assistido neste canal'), 'só assistido com motivo');
assert.ok(front.includes('Dos dois jeitos'), 'frase dos dois jeitos');
const { channelInfo } = await import('../src/functions/_anuncios.js');
assert.equal(channelInfo('mercadolivre').direct, 'possivel');
assert.equal(channelInfo('shopee').direct, 'possivel');
assert.equal(channelInfo('amazon').direct, 'possivel');
assert.equal(channelInfo('olx').direct, 'so-assistido');
assert.equal(channelInfo('facebook').direct, 'so-assistido');
assert.ok(channelInfo('magalu').falta.includes('CNPJ'));

console.log('TODOS OS TESTES DA EXPANSÃO PASSARAM');
