import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import {
  ensureAnunciosTables, saveListingDraft, olxSetStatus, olxMarkSold,
  processMlOrder, processMlNotification, validateListingData,
  buildMlPayload, mlPublishOrUpdate, encryptSecret, decryptSecret,
  createMlOAuthStart, handleMlCallback, mlConnectionStatus, syncMlStock,
} from '../src/functions/_anuncios.js';

const sqlite = new DatabaseSync(':memory:');
function stmt(sql) {
  let binds = [];
  return {
    bind(...args) { binds = args; return this; },
    async run() {
      const r = sqlite.prepare(sql).run(...binds);
      return { meta: { changes: Number(r.changes) } };
    },
    async first() { return sqlite.prepare(sql).get(...binds) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...binds) }; },
  };
}
const env = {
  DB: {
    prepare: stmt,
    async batch(stmts) { const out = []; for (const s of stmts) out.push(await s.run()); return out; },
  },
  ADMIN_PASSWORD: 'senha-ficticia-de-teste',
  ML_CLIENT_ID: '123456',
  ML_CLIENT_SECRET: 'segredo-ficticio-de-teste',
  PUBLIC_SITE_URL: 'https://example.com',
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
 ('notebook-teste','notebook-teste','Notebook Teste',1000,2,'Notebooks','assets/notebook.webp','',
  'Notebook de teste','Notebook de teste completo',1,0,0,1,2,35,5,25,''),
 ('appjus','appjus','APPJUS',99,100,'Sistemas','','','digital','digital',1,1,0,2,0,0,0,0,''),
 ('zerado','zerado','Produto Zerado',50,0,'Pecas','assets/x.webp','','x','produto zerado teste',0,0,0,3,1,10,10,10,'');
`);
await ensureAnunciosTables(env);
const stock = id => sqlite.prepare('SELECT stock FROM products WHERE id=?').get(id).stock;

// Validações: digital, estoque zero, título, foto/categoria ML
const digital = sqlite.prepare("SELECT * FROM products WHERE id='appjus'").get();
assert.ok(validateListingData(digital, 'olx', { title: 'APPJUS teste', description: 'descricao longa o bastante', price: 99 }, []).some(e => /digital/.test(e)));
const zerado = sqlite.prepare("SELECT * FROM products WHERE id='zerado'").get();
assert.ok(validateListingData(zerado, 'olx', { title: 'Produto zerado', description: 'descricao longa o bastante', price: 50 }, []).some(e => /zerado/i.test(e)));
const notebook = sqlite.prepare("SELECT * FROM products WHERE id='notebook-teste'").get();
assert.ok(validateListingData(notebook, 'mercadolivre',
  { title: 'x'.repeat(70), description: 'descricao longa o bastante', price: 1200 }, []).length >= 3);

// Payload ML
const payload = buildMlPayload(notebook, {
  title: 'Notebook Teste', category_id: 'MLB1652', price: 1200, condition: 'used',
  brand: 'Marca', model: 'Modelo', gtin: '', gtin_exempt: true,
  listing_type: 'gold_special', shipping_mode: 'me2', free_shipping: false,
  weight: 2, width: 35, height: 5, length: 25, attributes: { RAM: '16 GB' },
}, [{ publicUrl: 'https://example.com/assets/notebook.webp' }]);
assert.equal(payload.available_quantity, 2);
assert.equal(payload.shipping.dimensions, '25x35x5,2000');
assert.ok(payload.attributes.some(a => a.id === 'SELLER_SKU' && a.value_name === 'notebook-teste'));

// Criptografia de token
const enc = await encryptSecret(env, 'token-ficticio');
assert.ok(!enc.includes('token-ficticio'));
assert.equal(await decryptSecret(env, enc), 'token-ficticio');

// OLX assistido + vendido sem duplicar
await saveListingDraft(env, 'notebook-teste', 'olx', {
  title: 'Notebook Teste', description: 'Notebook de teste completo', price: 1100,
  url: 'https://www.olx.com.br/anuncio-teste',
});
let r = await olxSetStatus(env, 'notebook-teste', {
  title: 'Notebook Teste', description: 'Notebook de teste completo', price: 1100,
  url: 'https://www.olx.com.br/anuncio-teste',
}, 'publicado');
assert.equal(r.listing.status, 'publicado');
r = await olxMarkSold(env, 'notebook-teste', { qty: 1, price: 1100, idempotencyKey: 'venda-1' });
assert.equal(r.ok, true); assert.equal(stock('notebook-teste'), 1);
r = await olxMarkSold(env, 'notebook-teste', { qty: 1, price: 1100, idempotencyKey: 'venda-1' });
assert.equal(r.duplicate, true); assert.equal(stock('notebook-teste'), 1);
r = await olxMarkSold(env, 'notebook-teste', { qty: 5, price: 1100, idempotencyKey: 'venda-2' });
assert.ok(r.error); assert.equal(stock('notebook-teste'), 1);

// OAuth ML simulado (sem rede real)
const start = await createMlOAuthStart(env);
assert.ok(start.url.includes('code_challenge_method=S256'));
const state = new URL(start.url).searchParams.get('state');
const fetchOAuth = async (url) => {
  if (String(url).includes('/oauth/token')) {
    return { ok: true, status: 200, json: async () => ({
      access_token: 'access-ficticio', refresh_token: 'refresh-ficticio',
      expires_in: 21600, user_id: 999, scope: 'offline_access',
    }) };
  }
  return { ok: true, status: 200, json: async () => ({ id: 999, nickname: 'MTS_TESTE' }) };
};
const callback = new URL('https://example.com/api/anuncios?acao=ml-callback');
callback.searchParams.set('code', 'codigo-teste');
callback.searchParams.set('state', state);
r = await handleMlCallback(env, callback, { fetchImpl: fetchOAuth });
assert.equal(r.ok, true);
assert.equal((await mlConnectionStatus(env)).connected, true);
const stored = sqlite.prepare('SELECT access_token_enc FROM marketplace_connection WHERE id=1').get();
assert.ok(!stored.access_token_enc.includes('access-ficticio'));

// Publicar ML simulado: validate -> items -> description
const calls = [];
const fetchPublish = async (url, options = {}) => {
  calls.push(String(url) + ' ' + (options.method || 'GET'));
  if (String(url).endsWith('/items/validate')) return { ok: true, status: 200, json: async () => ({}) };
  if (String(url).endsWith('/items')) return { ok: true, status: 201, json: async () => ({
    id: 'MLB123456789', status: 'active', price: 1200, title: 'Notebook Teste',
    permalink: 'https://produto.mercadolivre.com.br/MLB-123456789',
  }) };
  if (String(url).includes('/description')) return { ok: true, status: 201, json: async () => ({}) };
  throw new Error('chamada inesperada ' + url);
};
r = await mlPublishOrUpdate(env, 'notebook-teste', {
  title: 'Notebook Teste', description: 'Notebook de teste completo', price: 1200,
  category_id: 'MLB1652', category_name: 'Notebooks', condition: 'used',
  brand: 'Marca', model: 'Modelo', gtin_exempt: true,
  listing_type: 'gold_special', shipping_mode: 'me2',
  weight: 2, width: 35, height: 5, length: 25, attributes: {},
}, { fetchImpl: fetchPublish });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.listing.external_id, 'MLB123456789');
assert.equal(calls.length, 3);

// Webhook ML: venda paga baixa uma vez; repetição não baixa; cancelamento devolve uma vez
const orderPaid = {
  id: 555, status: 'paid', total_amount: 1200,
  buyer: { first_name: 'Cliente', last_name: 'Teste' },
  order_items: [{ item: { id: 'MLB123456789', title: 'Notebook Teste' }, quantity: 1, unit_price: 1200 }],
};
const fetchOrder = async () => ({ ok: true, status: 200, json: async () => orderPaid });
r = await processMlNotification(env,
  { topic: 'orders_v2', resource: '/orders/555', application_id: '123456', _id: 'evt1' },
  { fetchImpl: fetchOrder });
assert.equal(stock('notebook-teste'), 0);
r = await processMlNotification(env,
  { topic: 'orders_v2', resource: '/orders/555', application_id: '123456', _id: 'evt2' },
  { fetchImpl: fetchOrder });
assert.equal(stock('notebook-teste'), 0);
const orderRow = sqlite.prepare("SELECT * FROM orders WHERE external_reference='ML-555'").get();
assert.equal(orderRow.origem, 'mercadolivre');
assert.equal(orderRow.status, 'baixado');

const orderCancelled = { ...orderPaid, status: 'cancelled' };
r = await processMlOrder(env, orderCancelled, { fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
assert.equal(r.devolveu, true); assert.equal(stock('notebook-teste'), 1);
r = await processMlOrder(env, orderCancelled, { fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
assert.equal(stock('notebook-teste'), 1);

// Sincronizar estoque: zerou pausa; voltou reativa só se pausa foi por estoque
sqlite.prepare("UPDATE products SET stock=0 WHERE id='notebook-teste'").run();
const syncCalls = [];
const fetchSync = async (url, options) => {
  syncCalls.push(JSON.parse(options.body));
  return { ok: true, status: 200, json: async () => ({ id: 'MLB123456789', status: 'paused' }) };
};
await syncMlStock(env, ['notebook-teste'], { fetchImpl: fetchSync });
assert.deepEqual(syncCalls[0], { available_quantity: 0, status: 'paused' });
sqlite.prepare("UPDATE products SET stock=3 WHERE id='notebook-teste'").run();
await syncMlStock(env, ['notebook-teste'], { fetchImpl: fetchSync });
assert.deepEqual(syncCalls[1], { available_quantity: 3, status: 'active' });

console.log('TODOS OS TESTES PASSARAM');
