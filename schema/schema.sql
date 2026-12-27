-- Schema genérico da integração de anúncios (SQLite/D1).
-- As tabelas products, orders e support_messages pertencem à loja/painel
-- que adota o módulo; aqui ficam só as tabelas próprias da integração.
-- O código também cria estas tabelas sozinho na primeira chamada
-- (ensureAnunciosTables), então este arquivo é referência/migração manual.

CREATE TABLE IF NOT EXISTS marketplace_listings (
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
