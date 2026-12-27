/* Guia Anúncios do painel MTS — desenho final pedido por Marcio.
   Sem interligação no caminho principal: em cada produto, todos os
   produto tem só o botão Enviar, que abre um popup pequeno com os
   principais e-commerces em caixinhas — SÓ UMA selecionada por vez
   (comportamento de radio). Enviar no popup abre o fluxo daquele
   canal somente,
   com tudo mastigado para copiar (título, descrição, preço,
   especificações e fotos) e o botão de abrir o site oficial.
   Ele só cola/confere/envia lá: sem ligação da conta, o painel
   não publica sozinho — a confirmação final é no e-commerce.
   Guardar link/status e vendido/baixa ficam como parte secundária
   discreta do popup. Dos dois jeitos (decisão de Marcio): assistido
   para todos e direto/interligado onde houver API oficial viável —
   no popup, situação da ligação, botão Postar direto quando a conta
   estiver ligada e Ligar conta/o que falta quando não estiver, sem
   travar o assistido. Canal sem API para o caso dele diz só
   assistido e o motivo em uma frase. */
'use strict';
(function () {
  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => new Intl.NumberFormat('pt-BR',
    { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
  const avisar = (t, ok = true) => { if (typeof msg === 'function') msg(t, ok); };
  const parsePreco = v => {
    const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  const STATUS = {
    sem_anuncio: '— sem anúncio', rascunho: '✏️ Rascunho',
    publicado: '🟢 Publicado', pausado: '⏸️ Pausado',
    encerrado: '🚫 Encerrado', vendido: '✅ Vendido',
  };
  const STATUS_CURTO = {
    sem_anuncio: 'sem anúncio', rascunho: '✏️ rascunho',
    publicado: '🟢 publicado', pausado: '⏸️ pausado',
    encerrado: '🚫 encerrado', vendido: '✅ vendido',
  };
  /* Mesma lista do servidor (functions/_anuncios.js); a lista que
     vem da API manda, esta é só para montar o filtro na hora. */
  const CANAIS_BASE = [
    ['mercadolivre', '🟡 Mercado Livre'], ['olx', '🟠 OLX'],
    ['shopee', '🟧 Shopee'], ['amazon', '🟦 Amazon'],
    ['magalu', '🔵 Magalu'], ['americanas', '🔴 Americanas'],
    ['casasbahia', '🟦 Casas Bahia'], ['tiktok', '⚫ TikTok Shop'],
    ['shein', '⬛ Shein'], ['facebook', '🔷 Facebook'],
    ['kabum', '🟣 KaBuM'], ['carrefour', '🟩 Carrefour'],
    ['enjoei', '🟪 Enjoei'],
  ];
  let pagina = 1, busca = '', filtroCanal = 'todos', filtroSituacao = 'todas';
  let itensPorId = {};
  let conexoes = null, canais = null, detalheAtual = null, chaveVenda = '';

  async function apiAnuncios(acao, options = {}) {
    const r = await fetch('/api/anuncios?acao=' + acao,
      { headers: { 'Content-Type': 'application/json' }, ...options });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'erro');
    return data;
  }
  const post = (acao, body) =>
    apiAnuncios(acao, { method: 'POST', body: JSON.stringify(body) });
  const infoDe = canal => (canais || []).find(c => c.id === canal) || null;

  function montar() {
    const app = el('anunciosApp');
    if (!app || app.dataset.pronto) return;
    app.dataset.pronto = '1';
    app.innerHTML = `
    <div id="anConexao"></div>
    <div class="an-filtros">
      <div class="field"><label for="anBusca">🔎 Procurar produto</label>
      <input id="anBusca" class="search" type="search" placeholder="🔎 Nome do produto…"></div>
      <div class="field"><label for="anCanal">Canal</label>
      <select id="anCanal">
        <option value="todos">Todos os canais</option>
        ${CANAIS_BASE.map(([id, nome]) => `<option value="${id}">${nome}</option>`).join('')}
      </select></div>
      <div class="field"><label for="anSituacao">Situação</label>
      <select id="anSituacao">
        <option value="todas">Todas</option>
        <option value="sem_anuncio">Sem anúncio</option>
        <option value="publicado">🟢 Publicado</option>
        <option value="pausado">⏸️ Pausado</option>
        <option value="encerrado">🚫 Encerrado</option>
        <option value="vendido">✅ Vendido</option>
      </select></div>
    </div>
    <p id="anCount" class="count"></p>
    <div id="anList">Carregando produtos…</div>
    <nav id="anPagination" class="pagination" aria-label="Páginas de anúncios"></nav>
    <div id="anModal" class="modal-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="anModalTitle">
      <div class="modal">
        <button class="modal-close" id="anModalClose" type="button" aria-label="Fechar">×</button>
        <div id="anModalBody"></div>
      </div>
    </div>`;
    let timer;
    el('anBusca').addEventListener('input', e => {
      clearTimeout(timer);
      timer = setTimeout(() => { busca = e.target.value.trim(); pagina = 1; carregar(); }, 300);
    });
    el('anCanal').addEventListener('change', e => { filtroCanal = e.target.value; pagina = 1; carregar(); });
    el('anSituacao').addEventListener('change', e => { filtroSituacao = e.target.value; pagina = 1; carregar(); });
    el('anModalClose').addEventListener('click', fecharPopup);
    /* Popup só fecha no X (padrão do painel, para copiar texto dentro). */
    const recado = new URLSearchParams(location.search).get('anuncios');
    if (recado === 'ml-ligado') avisar('✅ Conta do Mercado Livre ligada! Abra a guia Anúncios e escolha um produto.');
    if (recado === 'ml-erro') avisar('❌ Não consegui ligar o Mercado Livre. Tente de novo na guia Anúncios.', false);
    if (recado === 'shopee-ligado') avisar('✅ Loja da Shopee ligada! Abra a guia Anúncios e escolha um produto.');
    if (recado === 'shopee-erro') avisar('❌ Não consegui ligar a Shopee. Tente de novo na guia Anúncios.', false);
    if (recado) history.replaceState(null, '', location.pathname);
  }

  function fecharPopup() {
    el('anModal').classList.add('hidden');
    document.body.style.overflow = '';
    detalheAtual = null;
  }
  function abrirPopup() {
    el('anModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    el('anModal').scrollTop = 0;
  }

  function linhaConexao(rotulo, conexao, opcoes) {
    if (!conexao) return '';
    let texto, botoes = '';
    if (conexao.connected) {
      texto = `🟢 <b>${rotulo} ligado</b>${conexao.nickname ? ' — conta ' + esc(conexao.nickname) : ''}.`;
      if (opcoes.testar) botoes += `<button class="btn dark small" type="button" id="${opcoes.testar}">Testar ligação</button>`;
      if (opcoes.desligar) botoes += `<button class="btn dark small" type="button" id="${opcoes.desligar}">Desligar conta</button>`;
    } else if (conexao.configured) {
      texto = `🟡 <b>${rotulo}: ligação pendente.</b> Toque em Ligar conta, entre e autorize. Depois é só escolher um produto e tocar no botão ${rotulo} dele.`;
      if (opcoes.ligar) botoes += `<button class="btn small" type="button" id="${opcoes.ligar}">🔗 Ligar conta</button>`;
    } else {
      texto = `🟡 <b>${rotulo}: ligação pendente.</b> ${opcoes.falta}`;
    }
    if (conexao.lastError) texto += ` <small>⚠️ ${esc(conexao.lastError)}</small>`;
    return `<div class="an-conexao-linha"><span>${texto}</span><span class="an-conexao-botoes">${botoes}</span></div>`;
  }

  function renderConexao() {
    const box = el('anConexao');
    if (!box || !conexoes) return;
    box.innerHTML = `<div class="an-conexao">
      <div class="an-conexao-linha"><span>👆 <b>Dos dois jeitos:</b> toque em <b>Enviar</b> no produto,
      escolha <b>um e-commerce</b> no popup pequeno e toque em <b>Enviar</b> de novo. <b>Assistido</b> funciona para todos: tudo mastigado para copiar e abrir
      o site escolhido, você cola/confere/envia lá. <b>Direto</b> aparece no popup onde houver API
      oficial: com a conta ligada, botão <b>Postar direto</b>; sem ligação, o popup diz o que falta
      sem travar o assistido. Só um local por vez.</span></div>
      <details class="an-automatico"><summary>🔗 Ligações diretas (situação das contas)</summary>
      ${linhaConexao('Mercado Livre', conexoes.mercadolivre, {
        ligar: 'anMlLigar', desligar: 'anMlDesligar',
        falta: 'Automático guardado para o futuro; o assistido já funciona sem ligar conta.',
      })}
      ${linhaConexao('Shopee', conexoes.shopee, {
        ligar: 'anShopeeLigar', desligar: 'anShopeeDesligar', testar: 'anShopeeTestar',
        falta: 'Automático guardado para o futuro; o assistido já funciona sem ligar conta.',
      })}
      ${linhaConexao('Amazon', conexoes.amazon, {
        testar: 'anAmazonTestar',
        falta: 'Automático guardado para o futuro; o assistido já funciona sem ligar conta.',
      })}
      </details>
    </div>`;
    const ligar = (id, acao) => {
      if (!el(id)) return;
      el(id).addEventListener('click', async () => {
        try {
          const r = await post(acao, {});
          if (r.url) location.href = r.url;
        } catch (e) { avisar('❌ ' + e.message, false); }
      });
    };
    const desligar = (id, acao, nome) => {
      if (!el(id)) return;
      el(id).addEventListener('click', async () => {
        if (!confirm(`Desligar a conta de ${nome} do painel?\nOs anúncios continuam lá; o painel só para de mexer neles.`)) return;
        try { await post(acao, {}); avisar(`Conta de ${nome} desligada do painel.`); carregar(); }
        catch (e) { avisar('❌ ' + e.message, false); }
      });
    };
    const testar = (id, acao, nome) => {
      if (!el(id)) return;
      el(id).addEventListener('click', async () => {
        try {
          const r = await post(acao, {});
          avisar(`✅ Ligação com ${nome} conferida${r.shopName ? ' — loja ' + r.shopName : ''}${r.brasil ? ' — Brasil ativo' : ''}.`);
        } catch (e) { avisar('❌ ' + e.message, false); }
      });
    };
    ligar('anMlLigar', 'ml-ligar');
    ligar('anShopeeLigar', 'shopee-ligar');
    desligar('anMlDesligar', 'ml-desligar', 'Mercado Livre');
    desligar('anShopeeDesligar', 'shopee-desligar', 'Shopee');
    testar('anShopeeTestar', 'shopee-testar', 'Shopee');
    testar('anAmazonTestar', 'amazon-testar', 'Amazon');
  }

  function chipHtml(canal, listing) {
    if (!listing) return '';
    let html = `<span class="an-chip">${esc(canal.icon)} ${esc(canal.name)}: <b>${esc(STATUS[listing.status] || listing.status)}</b>`;
    if (listing.price > 0 && listing.status !== 'rascunho') html += ' · ' + brl(listing.price);
    if (listing.url) html += ` · <a href="${esc(listing.url)}" target="_blank" rel="noopener">ver</a>`;
    if (listing.expires_at) html += ' · expira ' + esc(listing.expires_at.split('-').reverse().join('/'));
    html += '</span>';
    if (listing.last_error) html += `<small class="an-erro">⚠️ ${esc(canal.name)}: ${esc(listing.last_error)}</small>`;
    return html;
  }

  async function carregar() {
    montar();
    const list = el('anList');
    if (!list) return;
    try {
      const qs = new URLSearchParams({
        q: busca, canal: filtroCanal, situacao: filtroSituacao, pagina: String(pagina),
      });
      const data = await apiAnuncios('lista&' + qs.toString());
      canais = data.channels || canais;
      conexoes = data.connections || { mercadolivre: data.connection };
      renderConexao();
      pagina = data.pagina;
      itensPorId = {};
      data.items.forEach(p => { itensPorId[p.id] = p; });
      el('anCount').textContent = data.total + ' produto(s) · página ' + data.pagina + ' de ' + data.paginas + ' · 12 por página';
      const listaCanais = canais || CANAIS_BASE.map(([id, nome]) => ({ id, name: nome, icon: '' }));
      if (!data.items.length) {
        list.innerHTML = '<p class="hint">Nenhum produto neste filtro.</p>';
      } else {
        list.innerHTML = data.items.map(p => {
          const listings = p.listings || { mercadolivre: p.mercadolivre, olx: p.olx };
          const chips = listaCanais.map(c => chipHtml(c, listings[c.id])).filter(Boolean).join('');
          return `
        <article class="an-card">
          <div class="an-foto">${p.photo
            ? '<img src="' + esc(p.photo) + '" alt="Foto de ' + esc(p.name) + '">'
            : '<span>sem foto</span>'}</div>
          <div class="an-info">
            <h3>${esc(p.name)}</h3>
            <p class="an-meta">Site: <b>${brl(p.price)}</b> · Estoque: <b>${p.stock}</b>${p.digital ? ' · <b>digital</b>' : ''}${p.active ? '' : ' · fora da loja'}</p>
            <div class="an-chips">${chips || '<span class="an-chip">Nenhum anúncio ainda — toque em Enviar e escolha o e-commerce 👇</span>'}</div>
          </div>
          <button class="btn an-enviar" type="button" data-an-enviar="${esc(p.id)}">📤 Enviar</button>
        </article>`;
        }).join('');
        list.querySelectorAll('[data-an-enviar]').forEach(btn => {
          btn.addEventListener('click', () => renderEscolherCanal(itensPorId[btn.dataset.anEnviar]));
        });
      }
      const nav = el('anPagination');
      nav.innerHTML = data.paginas > 1
        ? '<button class="btn dark small" type="button" data-an-page="prev" ' + (pagina <= 1 ? 'disabled' : '') + '>← Anterior</button>'
          + '<span>Página ' + pagina + ' de ' + data.paginas + '</span>'
          + '<button class="btn dark small" type="button" data-an-page="next" ' + (pagina >= data.paginas ? 'disabled' : '') + '>Próxima →</button>'
        : '';
      nav.querySelectorAll('[data-an-page]').forEach(btn =>
        btn.addEventListener('click', () => {
          pagina += btn.dataset.anPage === 'next' ? 1 : -1;
          carregar();
          el('tab-anuncios').scrollIntoView({ block: 'start' });
        }));
    } catch (e) {
      list.innerHTML = '<p class="hint">❌ Não consegui carregar os anúncios. Toque na guia de novo.</p>';
    }
  }

  function fotosHtml(photos) {
    if (!photos.length) return '<p class="an-erro">⚠️ Sem foto neste produto. Coloque foto na guia Produtos antes de anunciar.</p>';
    return '<div class="an-fotos">' + photos.map((p, i) =>
      '<figure class="an-foto-item"><img src="' + esc(p.display) + '" alt="Foto ' + (i + 1) + ' do produto">'
      + '<a href="' + esc(p.display) + '" download target="_blank" rel="noopener">⬇️ Baixar foto ' + (i + 1) + '</a></figure>').join('') + '</div>';
  }
  function campo(id, rotulo, valor, extra) {
    return '<div class="field"><label for="' + id + '">' + rotulo + '</label>'
      + '<input id="' + id + '" value="' + esc(valor ?? '') + '" ' + (extra || '') + '></div>';
  }
  function lerDados(canal) {
    const v = id => (el(id) ? el(id).value.trim() : '');
    const dados = {
      title: v('anTitulo'), description: v('anDescricao'),
      price: parsePreco(v('anPreco')),
      url: v('anUrl'), expires_at: v('anExpira'),
      external_id: v('anExternalId'),
    };
    if (el('anCategoriaId')) dados.category_id = v('anCategoriaId');
    if (el('anCategoriaNome')) dados.category_name = v('anCategoriaNome');
    if (el('anCondicao')) dados.condition = v('anCondicao') || 'new';
    if (el('anMarca')) dados.brand = v('anMarca');
    if (el('anModelo')) dados.model = v('anModelo');
    if (el('anGtin')) dados.gtin = v('anGtin');
    if (el('anSemGtin')) dados.gtin_exempt = !!el('anSemGtin').checked;
    if (el('anPeso')) dados.weight = parsePreco(v('anPeso'));
    if (el('anLargura')) dados.width = parsePreco(v('anLargura'));
    if (el('anAltura')) dados.height = parsePreco(v('anAltura'));
    if (el('anComprimento')) dados.length = parsePreco(v('anComprimento'));
    if (canal === 'mercadolivre') {
      dados.listing_type = v('anTipoAnuncio') || 'gold_special';
      dados.shipping_mode = v('anEnvio') || 'me2';
      dados.free_shipping = !!(el('anFreteGratis') && el('anFreteGratis').checked);
      dados.attributes = {};
      document.querySelectorAll('[data-an-attr]').forEach(input => {
        if (input.value.trim()) dados.attributes[input.dataset.anAttr] = input.value.trim();
      });
    }
    if (el('anAtributosJson')) {
      const texto = v('anAtributosJson');
      dados.attributes = {};
      if (texto) {
        try {
          const parsed = JSON.parse(texto);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('formato');
          dados.attributes = parsed;
        } catch {
          throw new Error('Campos extras da categoria: use o formato {"codigo":"valor"} ou deixe vazio.');
        }
      }
    }
    return dados;
  }

  /* Popup pequeno do Enviar: opções clicáveis, só uma por vez. */
  function renderEscolherCanal(p) {
    if (!p) return;
    const listaCanais = canais || CANAIS_BASE.map(([id, nome]) => ({ id, name: nome, icon: '' }));
    const listings = p.listings || {};
    el('anModalTitle').textContent = '📤 Enviar anúncio — ' + p.name;
    el('anModalBody').innerHTML = '<div class="an-escolha">'
      + '<p class="hint" style="text-align:left">Escolha <b>um e-commerce</b> e toque em <b>Enviar</b>. '
      + 'Só um local por vez. Assistido funciona para todos; direto aparece no popup seguinte '
      + 'quando a conta estiver ligada.</p>'
      + '<div class="an-caixinhas an-escolha-grade" role="radiogroup" aria-label="E-commerce">'
      + listaCanais.map(c => {
          const listing = listings[c.id];
          const status = listing ? listing.status : 'sem_anuncio';
          return '<label class="an-caixinha"><input type="radio" name="an-escolha-canal" value="'
            + esc(c.id) + '"><span class="an-caixinha-nome">' + esc(c.icon || '') + ' ' + esc(c.name)
            + '</span><small>' + esc(STATUS_CURTO[status] || status) + '</small></label>';
        }).join('')
      + '</div>'
      + '<button class="btn an-enviar" type="button" id="anEscolhaEnviar">📤 Enviar</button>'
      + '</div>';
    abrirPopup();
    el('anEscolhaEnviar').addEventListener('click', () => {
      const marcada = document.querySelector('input[name="an-escolha-canal"]:checked');
      if (!marcada) {
        avisar('👆 Escolha um e-commerce e toque em Enviar.', false);
        const primeira = document.querySelector('input[name="an-escolha-canal"]');
        if (primeira) primeira.focus();
        return;
      }
      abrirProduto(p.id, marcada.value);
    });
  }

  async function abrirProduto(productId, canal) {
    try {
      const qs = new URLSearchParams({ produto: productId, canal });
      const d = await apiAnuncios('detalhe&' + qs.toString());
      detalheAtual = d;
      chaveVenda = 'venda-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      renderAssistido(d);
      abrirPopup();
    } catch (e) { avisar('❌ ' + e.message, false); }
  }

  function cabecalho(d) {
    const p = d.product;
    const info = d.channelInfo || {};
    return '<h2 id="anModalTitle">' + esc(info.icon || '') + ' ' + esc(info.name || d.channel)
      + ' — ' + esc(p.name) + '</h2>'
      + '<p class="sub">Um produto e um e-commerce por vez: revise tudo aqui e só confirme neste canal. '
      + 'Estoque no painel: <b>' + p.stock + '</b> · preço no site: <b>' + brl(p.price) + '</b></p>'
      + (p.digital ? '<p class="an-erro">⚠️ Produto digital fica fora desta etapa (regras de categoria diferentes).</p>' : '')
      + (p.stock <= 0 ? '<p class="an-erro">⚠️ Estoque zerado: reponha antes de anunciar.</p>' : '')
      + fotosHtml(d.photos);
  }
  function infoCanalHtml(d) {
    const info = d.channelInfo || {};
    return '<div class="an-info-canal">'
      + '<p><b>' + esc(info.modeLabel || '') + '</b></p>'
      + (info.requirement ? '<p>' + esc(info.requirement) + '</p>' : '')
      + (info.feeNote ? '<p>💰 ' + esc(info.feeNote) + '</p>' : '')
      + (info.rules && info.rules.length
        ? '<ul class="an-regras">' + info.rules.map(r => '<li>' + esc(r) + '</li>').join('') + '</ul>' : '')
      + '</div>';
  }
  function camposBase(d) {
    const info = d.channelInfo || {};
    const maxTitulo = info.titleMax || 60;
    return campo('anTitulo', 'Título do anúncio (até ' + maxTitulo + ' letras)', d.data.title, 'maxlength="250"')
      + '<div class="field"><label for="anDescricao">Descrição</label>'
      + '<textarea id="anDescricao" rows="7">' + esc(d.data.description) + '</textarea></div>'
      + campo('anPreco', 'Preço neste canal (R$) — já pensando em taxa e frete daqui',
          String(d.data.price).replace('.', ','), 'inputmode="decimal"');
  }
  function camposExtras(d, completo) {
    const info = d.channelInfo || {};
    const rotuloCategoriaId = d.channel === 'shopee'
      ? 'Código numérico da categoria na Shopee'
      : d.channel === 'amazon'
        ? 'Tipo de produto na Amazon (productType)'
        : 'Código da categoria (se souber)';
    let html = '<div class="grid">'
      + '<div class="field"><label for="anCondicao">Condição</label><select id="anCondicao">'
      + '<option value="new"' + (d.data.condition === 'new' ? ' selected' : '') + '>Novo</option>'
      + '<option value="used"' + (d.data.condition === 'used' ? ' selected' : '') + '>Usado</option></select></div>'
      + campo('anCategoriaNome', 'Categoria neste canal', d.data.category_name,
          'placeholder="Ex.: ' + esc(d.product.category || 'Informática') + '"');
    if (completo) {
      html += campo('anCategoriaId', rotuloCategoriaId, d.data.category_id)
        + campo('anMarca', 'Marca', d.data.brand, 'placeholder="Ex.: Logitech ou Sem marca"')
        + campo('anModelo', 'Modelo', d.data.model)
        + campo('anGtin', 'Código de barras (GTIN/EAN)', d.data.gtin, 'inputmode="numeric"')
        + '<div class="field"><label class="check"><input id="anSemGtin" type="checkbox"'
        + (d.data.gtin_exempt ? ' checked' : '') + '> Produto não tem código de barras</label></div>'
        + campo('anPeso', 'Peso da embalagem (kg)', String(d.data.weight).replace('.', ','), 'inputmode="decimal"')
        + campo('anComprimento', 'Comprimento (cm)', d.data.length, 'inputmode="decimal"')
        + campo('anLargura', 'Largura (cm)', d.data.width, 'inputmode="decimal"')
        + campo('anAltura', 'Altura (cm)', d.data.height, 'inputmode="decimal"');
    } else {
      html += campo('anMarca', 'Marca (se tiver)', d.data.brand)
        + campo('anModelo', 'Modelo (se tiver)', d.data.model);
    }
    html += '</div>';
    if (d.channel === 'shopee' || d.channel === 'amazon') {
      const attrs = d.data.attributes && Object.keys(d.data.attributes).length
        ? JSON.stringify(d.data.attributes) : '';
      html += '<div class="field"><label for="anAtributosJson">Campos extras da categoria (opcional, formato {"codigo":"valor"})</label>'
        + '<textarea id="anAtributosJson" rows="2" placeholder=\'{"cor":"preto"}\'>'
        + esc(attrs) + '</textarea></div>';
    }
    return html;
  }
  function camposLink(d) {
    const info = d.channelInfo || {};
    return '<div class="grid">'
      + campo('anUrl', 'Link do anúncio publicado em ' + (info.name || 'canal'), d.data.url,
          'placeholder="https://…"')
      + campo('anExternalId', info.idLabel || 'Código do anúncio', d.data.external_id)
      + campo('anExpira', 'Data em que expira (se souber)', d.data.expires_at, 'type="date"')
      + '</div>';
  }
  function secaoVendido(d, avisoExtra) {
    const listing = d.listing;
    if (!listing || !['publicado', 'pausado'].includes(listing.status)) return '';
    const info = d.channelInfo || {};
    return `<hr class="an-sep">
      <h3>💰 Vendeu em ${esc(info.name || 'canal')}?</h3>
      <p class="hint" style="text-align:left">Informe a quantidade: baixa do estoque <b>uma única vez</b>,
      entra em Pedidos como ${esc(info.name || 'canal')} e avisa para pausar/encerrar nos outros canais se zerar.
      ${avisoExtra || ''}</p>
      <div class="grid">
        ${campo('anQtdVendida', 'Quantidade vendida', '1', 'inputmode="numeric"')}
        ${campo('anCliente', 'Nome do cliente (opcional)', '')}
      </div>
      <button class="btn" type="button" id="anVendido">✅ Marcar vendido e baixar estoque</button>`;
  }
  function ligarVendido(d) {
    if (!el('anVendido')) return;
    const info = d.channelInfo || {};
    el('anVendido').addEventListener('click', async () => {
      const qty = Math.trunc(Number(el('anQtdVendida').value) || 0);
      let dados;
      try { dados = lerDados(d.channel); } catch (e) { avisar('❌ ' + e.message, false); return; }
      if (!confirm(`Marcar ${qty}x "${d.product.name}" como vendido em ${info.name}?\nBaixa do estoque uma única vez e entra em Pedidos.`)) return;
      try {
        const acao = d.channel === 'olx' ? 'olx-vendido' : 'canal-vendido';
        const r = await post(acao, {
          product_id: d.product.id, channel: d.channel, qty, price: dados.price,
          idempotency_key: chaveVenda, cliente: el('anCliente').value.trim(),
        });
        avisar(r.duplicate
          ? 'Essa venda já estava registrada — não baixou de novo.'
          : `✅ Venda de ${info.name} registrada. Restam ${r.stock} em estoque.`
            + (r.saiuDaVenda ? ' Zerou: pause/encerre nos outros canais e confira o site.' : ''));
        fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    });
  }
  function textoMastigado(d) {
    const info = d.channelInfo || {};
    const dados = lerDados(d.channel);
    const linhas = [
      'Título: ' + dados.title,
      'Preço: ' + brl(dados.price),
    ];
    if (dados.category_name) linhas.push('Categoria: ' + dados.category_name);
    if (dados.condition) linhas.push('Condição: ' + (dados.condition === 'used' ? 'Usado' : 'Novo'));
    if (dados.brand) linhas.push('Marca: ' + dados.brand);
    if (dados.model) linhas.push('Modelo: ' + dados.model);
    if (dados.gtin) linhas.push('Código de barras (GTIN/EAN): ' + dados.gtin);
    if (dados.weight) linhas.push('Peso da embalagem: ' + dados.weight + ' kg');
    if (dados.length || dados.width || dados.height) {
      linhas.push('Medidas da embalagem: ' + (dados.length || '-') + ' x '
        + (dados.width || '-') + ' x ' + (dados.height || '-') + ' cm');
    }
    linhas.push('Estoque: ' + d.product.stock);
    linhas.push('', 'Descrição:', dados.description);
    return linhas.join('\n');
  }
  function ligarCopiarEAbrir(d) {
    const info = d.channelInfo || {};
    const copiar = async (texto, nome) => {
      try { await navigator.clipboard.writeText(texto); avisar(`📋 ${nome} copiado. Cole em ${info.name}.`); }
      catch { avisar('Não consegui copiar sozinho: selecione o texto e copie.', false); }
    };
    if (el('anCopiarTudo')) el('anCopiarTudo').addEventListener('click', () => {
      try { copiar(textoMastigado(d), 'Tudo mastigado'); }
      catch (e) { avisar('❌ ' + e.message, false); }
    });
    if (el('anCopiarTitulo')) el('anCopiarTitulo').addEventListener('click', () => copiar(el('anTitulo').value, 'Título'));
    if (el('anCopiarDescricao')) el('anCopiarDescricao').addEventListener('click', () => copiar(el('anDescricao').value, 'Descrição'));
    if (el('anAbrirCanal')) el('anAbrirCanal').addEventListener('click', async () => {
      try {
        await post('salvar-rascunho', { product_id: d.product.id, channel: d.channel, data: lerDados(d.channel) });
      } catch {}
      window.open(d.sellerUrl || info.sellerUrl, '_blank', 'noopener');
    });
  }
  async function salvarStatusManual(d, status) {
    const info = d.channelInfo || {};
    try {
      const acao = d.channel === 'olx' ? 'olx-status' : 'canal-status';
      await post(acao, {
        product_id: d.product.id, channel: d.channel, status, data: lerDados(d.channel),
      });
      avisar(status === 'publicado' ? `✅ Anúncio de ${info.name} guardado como publicado.`
        : status === 'rascunho' ? `✏️ Rascunho de ${info.name} guardado. Nada foi publicado.`
        : `✅ Situação de ${info.name} atualizada: ${status}.`);
      fecharPopup(); carregar();
    } catch (e) { avisar('❌ ' + e.message, false); }
  }

  /* ---------- Direto/interligado (segundo jeito) ---------- */
  function secaoDireto(d) {
    const info = d.channelInfo || {};
    const ligado = d.connection && d.connection.connected;
    const configurado = d.connection && d.connection.configured;
    let html = '<hr class="an-sep"><div class="an-direto"><h3>🚀 Postar direto (interligado)</h3>';
    if (info.direct === 'possivel') {
      if (ligado) {
        html += '<p class="hint" style="text-align:left">🟢 <b>Conta ligada.</b> Dá para postar direto '
          + 'deste painel: um produto, um canal, com revisão e confirmação antes.</p>'
          + '<button class="btn" type="button" id="anPostarDireto">🚀 Postar direto em '
          + esc(info.name) + '</button>';
      } else {
        html += '<p class="hint" style="text-align:left">🟡 <b>Conta ainda não ligada</b> — o assistido '
          + 'acima já funciona. ' + esc(info.falta || '') + '</p>'
          + (configurado && (d.channel === 'mercadolivre' || d.channel === 'shopee')
            ? '<button class="btn" type="button" id="anLigarConta">🔗 Ligar conta de '
              + esc(info.name) + '</button>' : '')
          + '<button class="btn dark" type="button" id="anVerDireto">Ver como fica o direto</button>';
      }
    } else {
      html += '<p class="hint" style="text-align:left">'
        + (info.direct === 'so-assistido' ? '🖐️ <b>Só assistido neste canal.</b> ' : '🟡 <b>Direto ainda não liberado.</b> ')
        + esc(info.falta || '') + '</p>';
    }
    return html + '</div>';
  }
  function ligarDireto(d) {
    const abrirDireto = () => d.channel === 'mercadolivre' ? renderMl(d) : renderApi(d);
    if (el('anPostarDireto')) el('anPostarDireto').addEventListener('click', abrirDireto);
    if (el('anVerDireto')) el('anVerDireto').addEventListener('click', abrirDireto);
    if (el('anLigarConta')) el('anLigarConta').addEventListener('click', async () => {
      try {
        const r = await post(d.channel === 'mercadolivre' ? 'ml-ligar' : 'shopee-ligar', {});
        if (r.url) location.href = r.url;
      } catch (e) { avisar('❌ ' + e.message, false); }
    });
  }

  /* ---------- Assistido / requer aprovação ---------- */
  function renderAssistido(d) {
    const listing = d.listing;
    const info = d.channelInfo || {};
    const completo = info.mode === 'aprovacao' || d.channel === 'shopee' || d.channel === 'amazon';
    el('anModalBody').innerHTML = cabecalho(d)
      + infoCanalHtml(d)
      + '<p class="hint" style="text-align:left">Tudo mastigado para <b>' + esc(info.name) + '</b>: '
      + 'confira título, descrição, preço e fotos, copie e abra o site para só colar/conferir/enviar lá. '
      + '<b>A confirmação final é no e-commerce</b> — sem ligação da conta, o painel não publica sozinho.</p>'
      + (listing && listing.last_error ? '<p class="an-erro">⚠️ ' + esc(listing.last_error) + '</p>' : '')
      + camposBase(d)
      + camposExtras(d, completo)
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anCopiarTudo">📋 Copiar tudo mastigado</button>'
      + '<button class="btn dark" type="button" id="anCopiarTitulo">📋 Copiar título</button>'
      + '<button class="btn dark" type="button" id="anCopiarDescricao">📋 Copiar descrição</button>'
      + '<button class="btn" type="button" id="anAbrirCanal">' + esc(info.icon || '')
      + ' Abrir ' + esc(info.name) + ' para anunciar</button></div>'
      + '<p class="hint" style="text-align:left">Lá: escolha a categoria, cole título e descrição, '
      + 'suba as fotos deste produto, confira preço/envio e confirme. Depois volte aqui e cole o link.</p>'
      + '<details class="an-secundario"' + (listing && listing.status !== 'rascunho' ? ' open' : '') + '>'
      + '<summary>📌 Depois de anunciar: guardar link/status e vendido</summary>'
      + camposLink(d)
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anPublicado">✅ Guardar como publicado</button>'
      + '<button class="btn dark" type="button" id="anRascunho">✏️ Guardar rascunho</button>'
      + (listing && ['publicado', 'pausado'].includes(listing.status)
          ? '<button class="btn dark" type="button" id="anPausar">⏸️ Pausado lá</button>'
            + '<button class="btn dark" type="button" id="anEncerrar">🚫 Encerrado lá</button>' : '')
      + '</div>'
      + secaoVendido(d, d.connection && d.connection.connected
          ? 'Se a venda já entrou pelo automático, <b>não</b> marque de novo aqui.' : '')
      + '</details>'
      + secaoDireto(d);
    ligarCopiarEAbrir(d);
    ligarDireto(d);
    el('anPublicado').addEventListener('click', () => salvarStatusManual(d, 'publicado'));
    el('anRascunho').addEventListener('click', () => salvarStatusManual(d, 'rascunho'));
    if (el('anPausar')) el('anPausar').addEventListener('click', () => salvarStatusManual(d, 'pausado'));
    if (el('anEncerrar')) el('anEncerrar').addEventListener('click', () => salvarStatusManual(d, 'encerrado'));
    ligarVendido(d);
  }

  /* ---------- Shopee / Amazon (API oficial + assistido) ---------- */
  function renderApi(d) {
    const listing = d.listing;
    const info = d.channelInfo || {};
    const ligado = d.connection && d.connection.connected;
    const configurado = d.connection && d.connection.configured;
    el('anModalBody').innerHTML = cabecalho(d)
      + infoCanalHtml(d)
      + (!configurado
        ? '<p class="an-erro">🟡 Ligação pendente: falta configurar a aplicação/credenciais no servidor. '
          + 'Você já pode deixar o rascunho pronto e usar o modo assistido no fim deste popup.</p>'
        : !ligado
          ? '<p class="an-erro">🟡 Conta ainda não ligada. Feche este popup e toque em <b>Ligar conta</b> '
            + 'no topo da guia Anúncios. Você já pode deixar o rascunho pronto e usar o assistido abaixo.</p>'
          : '<p class="hint" style="text-align:left">🟢 Conta ligada. Revise e toque no botão final para '
            + (listing && listing.external_id ? 'atualizar' : 'publicar')
            + ' <b>só este produto</b> em ' + esc(info.name) + '.</p>')
      + (listing && listing.external_id
          ? '<p class="hint" style="text-align:left">Anúncio atual: <b>' + esc(listing.external_id) + '</b> · '
            + esc(STATUS[listing.status] || listing.status)
            + (listing.url ? ' · <a href="' + esc(listing.url) + '" target="_blank" rel="noopener">ver em ' + esc(info.name) + '</a>' : '') + '</p>'
          : '')
      + (listing && listing.last_error ? '<p class="an-erro">⚠️ ' + esc(listing.last_error) + '</p>' : '')
      + camposBase(d)
      + camposExtras(d, true)
      + camposLink(d)
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anApiPublicar" ' + (ligado ? '' : 'disabled') + '>'
      + (listing && listing.external_id && listing.status !== 'encerrado'
          ? '🚀 Atualizar direto em ' + esc(info.name) : '🚀 Postar direto em ' + esc(info.name)) + '</button>'
      + '<button class="btn dark" type="button" id="anApiRascunho">✏️ Guardar rascunho</button>'
      + (listing && listing.external_id && listing.status === 'publicado'
          ? '<button class="btn dark" type="button" id="anApiPausar">⏸️ Pausar</button>' : '')
      + (listing && listing.external_id && listing.status === 'pausado'
          ? '<button class="btn dark" type="button" id="anApiReativar">▶️ Reativar</button>' : '')
      + (listing && listing.external_id && listing.status !== 'encerrado'
          ? '<button class="btn dark" type="button" id="anApiEncerrar">🚫 Encerrar</button>' : '')
      + '</div>'
      + (ligado
        ? '<div class="an-acoes"><button class="btn dark" type="button" id="anApiPedidos">🧾 Conferir pedidos de '
          + esc(info.name) + ' agora</button></div>'
          + '<hr class="an-sep"><h3>🔗 Já tem este produto anunciado lá?</h3>'
          + '<p class="hint" style="text-align:left">Veja seus anúncios de ' + esc(info.name)
          + ' e ligue <b>um</b> deles a este produto, sem criar outro.</p>'
          + '<button class="btn dark" type="button" id="anApiExistentes">Ver meus anúncios de '
          + esc(info.name) + '</button><div id="anExistentes"></div>'
        : '')
      + '<hr class="an-sep"><h3>🖐️ Modo assistido</h3>'
      + '<p class="hint" style="text-align:left">Prefere publicar direto no site, ou a conta ainda não está ligada? '
      + 'Copie título/descrição, abra ' + esc(info.name) + ', publique lá e guarde o link/código aqui.</p>'
      + '<div class="an-acoes">'
      + '<button class="btn dark" type="button" id="anCopiarTitulo">📋 Copiar título</button>'
      + '<button class="btn dark" type="button" id="anCopiarDescricao">📋 Copiar descrição</button>'
      + '<button class="btn dark" type="button" id="anAbrirCanal">' + esc(info.icon || '')
      + ' Abrir ' + esc(info.name) + '</button>'
      + '<button class="btn dark" type="button" id="anPublicado">✅ Guardar como publicado</button>'
      + '</div>'
      + secaoVendido(d, ligado
          ? 'Se a venda já entrou pela conferência de pedidos, <b>não</b> marque de novo aqui.'
          : '');

    ligarCopiarEAbrir(d);
    el('anPublicado').addEventListener('click', () => salvarStatusManual(d, 'publicado'));
    el('anApiRascunho').addEventListener('click', async () => {
      try {
        await post('salvar-rascunho', { product_id: d.product.id, channel: d.channel, data: lerDados(d.channel) });
        avisar(`✏️ Rascunho de ${info.name} guardado. Nada foi publicado.`);
        fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    });
    el('anApiPublicar').addEventListener('click', async () => {
      let dados;
      try { dados = lerDados(d.channel); } catch (e) { avisar('❌ ' + e.message, false); return; }
      if (!confirm(`Publicar/atualizar "${d.product.name}" em ${info.name} por ${brl(dados.price)}?\nÉ só este produto, só neste canal.`)) return;
      const btn = el('anApiPublicar');
      btn.disabled = true; btn.textContent = 'Enviando para ' + info.name + '…';
      try {
        const r = await post(d.channel + '-publicar', { product_id: d.product.id, data: dados });
        avisar(r.warning || `✅ Anúncio salvo em ${info.name}.`);
        fecharPopup(); carregar();
      } catch (e) {
        avisar('❌ ' + e.message, false);
        btn.disabled = false; btn.textContent = '🚀 Postar direto em ' + info.name;
      }
    });
    const acaoAnuncio = async (acao, pergunta, sucesso) => {
      if (!confirm(pergunta)) return;
      try {
        await post(d.channel + '-acao', { product_id: d.product.id, acao_anuncio: acao });
        avisar(sucesso); fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    };
    if (el('anApiPausar')) el('anApiPausar').addEventListener('click', () =>
      acaoAnuncio('pausar', `Pausar este anúncio em ${info.name}?`, `⏸️ Anúncio pausado em ${info.name}.`));
    if (el('anApiReativar')) el('anApiReativar').addEventListener('click', () =>
      acaoAnuncio('reativar', `Reativar este anúncio em ${info.name}?`, `▶️ Anúncio reativado em ${info.name}.`));
    if (el('anApiEncerrar')) el('anApiEncerrar').addEventListener('click', () =>
      acaoAnuncio('encerrar', `Encerrar este anúncio em ${info.name}?\nPara voltar, será republicado.`, `🚫 Anúncio encerrado em ${info.name}.`));
    if (el('anApiPedidos')) el('anApiPedidos').addEventListener('click', async () => {
      const btn = el('anApiPedidos');
      btn.disabled = true; btn.textContent = 'Conferindo pedidos…';
      try {
        const r = await post(d.channel + '-pedidos', {});
        avisar(`🧾 Pedidos de ${info.name} conferidos (${r.processed || 0}). Veja Pedidos e Avisos.`);
        fecharPopup(); carregar();
      } catch (e) {
        avisar('❌ ' + e.message, false);
        btn.disabled = false; btn.textContent = '🧾 Conferir pedidos de ' + info.name + ' agora';
      }
    });
    if (el('anApiExistentes')) el('anApiExistentes').addEventListener('click', async () => {
      const box = el('anExistentes');
      box.innerHTML = '<p class="hint">Buscando seus anúncios…</p>';
      try {
        const r = await apiAnuncios(d.channel + '-existentes');
        box.innerHTML = r.items.length ? r.items.map(item => `
          <div class="an-existente">
            <div><b>${esc(item.title)}</b><br><small>${esc(item.id)} · ${esc(item.status)} · ${brl(item.price)} · estoque lá: ${item.available_quantity}</small>
            ${item.linked_product_id ? '<br><small>já ligado a: ' + esc(item.linked_product_id) + '</small>' : ''}</div>
            <button class="btn small" type="button" data-vincular="${esc(item.id)}"
              ${item.linked_product_id && item.linked_product_id !== d.product.id ? 'disabled' : ''}>Ligar neste produto</button>
          </div>`).join('')
          : '<p class="hint">Nenhum anúncio encontrado na sua conta.</p>';
        box.querySelectorAll('[data-vincular]').forEach(btn =>
          btn.addEventListener('click', async () => {
            try {
              await post(d.channel + '-vincular', { product_id: d.product.id, external_id: btn.dataset.vincular });
              avisar('🔗 Anúncio ligado a este produto. Estoque e vendas passam a conversar com o painel.');
              fecharPopup(); carregar();
            } catch (e) { avisar('❌ ' + e.message, false); }
          }));
      } catch (e) { box.innerHTML = '<p class="an-erro">❌ ' + esc(e.message) + '</p>'; }
    });
    ligarVendido(d);
  }

  /* ---------- Mercado Livre oficial ---------- */
  function renderMl(d) {
    const listing = d.listing;
    const ligado = d.connection && d.connection.connected;
    const configurado = d.connection && d.connection.configured;
    el('anModalBody').innerHTML = cabecalho(d)
      + infoCanalHtml(d)
      + (!configurado
        ? '<p class="an-erro">🟡 Ligação pendente: falta cadastrar a aplicação no servidor '
          + '(ML_CLIENT_ID e ML_CLIENT_SECRET no Cloudflare). Você já pode deixar o rascunho pronto aqui.</p>'
        : !ligado
          ? '<p class="an-erro">🟡 Conta ainda não ligada. Feche este popup e toque em '
            + '<b>Ligar conta</b> no topo da guia Anúncios. Você já pode deixar o rascunho pronto aqui.</p>'
          : '<p class="hint" style="text-align:left">🟢 Conta ligada. Revise e toque no botão final '
            + 'para ' + (listing && listing.external_id ? 'atualizar' : 'publicar') + ' <b>só este produto</b> no Mercado Livre.</p>')
      + (listing && listing.external_id
          ? '<p class="hint" style="text-align:left">Anúncio atual: <b>' + esc(listing.external_id) + '</b> · '
            + esc(STATUS[listing.status] || listing.status)
            + (listing.url ? ' · <a href="' + esc(listing.url) + '" target="_blank" rel="noopener">ver no Mercado Livre</a>' : '') + '</p>'
          : '')
      + (listing && listing.last_error ? '<p class="an-erro">⚠️ ' + esc(listing.last_error) + '</p>' : '')
      + camposBase(d)
      + '<div class="field"><label for="anCategoriaNome">Categoria do Mercado Livre</label>'
      + '<div class="an-linha"><input id="anCategoriaNome" value="' + esc(d.data.category_name) + '" placeholder="Toque em Sugerir categoria">'
      + '<button class="btn dark" type="button" id="anSugerirCategoria">🔎 Sugerir categoria</button></div>'
      + '<input id="anCategoriaId" type="hidden" value="' + esc(d.data.category_id) + '">'
      + '<div id="anCategorias"></div></div>'
      + '<div id="anAtributos"></div>'
      + '<div class="grid">'
      + '<div class="field"><label for="anCondicao">Condição</label><select id="anCondicao">'
      + '<option value="new"' + (d.data.condition === 'new' ? ' selected' : '') + '>Novo</option>'
      + '<option value="used"' + (d.data.condition === 'used' ? ' selected' : '') + '>Usado</option></select></div>'
      + '<div class="field"><label for="anTipoAnuncio">Tipo de anúncio</label><select id="anTipoAnuncio">'
      + '<option value="gold_special"' + (d.data.listing_type === 'gold_special' ? ' selected' : '') + '>Clássico</option>'
      + '<option value="gold_pro"' + (d.data.listing_type === 'gold_pro' ? ' selected' : '') + '>Premium (mais exposição, taxa maior)</option>'
      + '<option value="free"' + (d.data.listing_type === 'free' ? ' selected' : '') + '>Grátis (quando a categoria permite)</option></select></div>'
      + campo('anMarca', 'Marca', d.data.brand, 'placeholder="Ex.: Logitech ou Sem marca"')
      + campo('anModelo', 'Modelo', d.data.model)
      + campo('anGtin', 'Código de barras (GTIN/EAN)', d.data.gtin, 'inputmode="numeric"')
      + '<div class="field"><label class="check"><input id="anSemGtin" type="checkbox"'
      + (d.data.gtin_exempt ? ' checked' : '') + '> Produto não tem código de barras</label></div>'
      + '<div class="field"><label for="anEnvio">Envio</label><select id="anEnvio">'
      + '<option value="me2"' + (d.data.shipping_mode === 'me2' ? ' selected' : '') + '>Mercado Envios</option>'
      + '<option value="custom"' + (d.data.shipping_mode === 'custom' ? ' selected' : '') + '>Envio próprio / combinar</option>'
      + '<option value="not_specified"' + (d.data.shipping_mode === 'not_specified' ? ' selected' : '') + '>Retirada / não especificado</option></select></div>'
      + '<div class="field"><label class="check"><input id="anFreteGratis" type="checkbox"'
      + (d.data.free_shipping ? ' checked' : '') + '> Frete grátis (sai do seu preço)</label></div>'
      + campo('anPeso', 'Peso da embalagem (kg)', String(d.data.weight).replace('.', ','), 'inputmode="decimal"')
      + campo('anComprimento', 'Comprimento (cm)', d.data.length, 'inputmode="decimal"')
      + campo('anLargura', 'Largura (cm)', d.data.width, 'inputmode="decimal"')
      + campo('anAltura', 'Altura (cm)', d.data.height, 'inputmode="decimal"')
      + '</div>'
      + camposLink(d)
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anMlPublicar" ' + (ligado ? '' : 'disabled') + '>'
      + (listing && listing.external_id && listing.status !== 'encerrado'
          ? '🚀 Atualizar direto no Mercado Livre' : '🚀 Postar direto no Mercado Livre') + '</button>'
      + '<button class="btn dark" type="button" id="anMlRascunho">✏️ Guardar rascunho</button>'
      + (listing && listing.external_id && listing.status === 'publicado'
          ? '<button class="btn dark" type="button" id="anMlPausar">⏸️ Pausar</button>' : '')
      + (listing && listing.external_id && listing.status === 'pausado'
          ? '<button class="btn dark" type="button" id="anMlReativar">▶️ Reativar</button>' : '')
      + (listing && listing.external_id && listing.status !== 'encerrado'
          ? '<button class="btn dark" type="button" id="anMlEncerrar">🚫 Encerrar</button>' : '')
      + '</div>'
      + (ligado ? '<hr class="an-sep"><h3>🔗 Já tem este produto anunciado lá?</h3>'
        + '<p class="hint" style="text-align:left">Veja seus anúncios do Mercado Livre e ligue <b>um</b> deles a este produto, sem criar outro.</p>'
        + '<button class="btn dark" type="button" id="anMlExistentes">Ver meus anúncios do Mercado Livre</button>'
        + '<div id="anExistentes"></div>' : '');

    if (d.data.category_id) carregarAtributos(d.data.category_id, d.data.attributes);
    el('anSugerirCategoria').addEventListener('click', async () => {
      const box = el('anCategorias');
      box.innerHTML = '<p class="hint">Procurando categoria…</p>';
      try {
        const r = await apiAnuncios('ml-categorias&q=' + encodeURIComponent(el('anTitulo').value));
        box.innerHTML = r.categories.length
          ? r.categories.map(c => '<button class="btn dark small an-cat" type="button" data-cat-id="'
              + esc(c.id) + '" data-cat-nome="' + esc(c.name) + '">' + esc(c.name)
              + (c.domain ? ' <small>(' + esc(c.domain) + ')</small>' : '') + '</button>').join('')
          : '<p class="hint">Nenhuma categoria sugerida. Ajuste o título e tente de novo.</p>';
        box.querySelectorAll('[data-cat-id]').forEach(btn =>
          btn.addEventListener('click', () => {
            el('anCategoriaId').value = btn.dataset.catId;
            el('anCategoriaNome').value = btn.dataset.catNome;
            box.innerHTML = '';
            carregarAtributos(btn.dataset.catId, {});
          }));
      } catch (e) { box.innerHTML = '<p class="an-erro">❌ ' + esc(e.message) + '</p>'; }
    });
    el('anMlRascunho').addEventListener('click', async () => {
      try {
        await post('salvar-rascunho', { product_id: d.product.id, channel: 'mercadolivre', data: lerDados('mercadolivre') });
        avisar('✏️ Rascunho do Mercado Livre guardado. Nada foi publicado.');
        fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    });
    el('anMlPublicar').addEventListener('click', async () => {
      const dados = lerDados('mercadolivre');
      if (!confirm('Publicar/atualizar "' + d.product.name + '" no Mercado Livre por ' + brl(dados.price) + '?\nÉ só este produto, só neste canal.')) return;
      const btn = el('anMlPublicar');
      btn.disabled = true; btn.textContent = 'Enviando ao Mercado Livre…';
      try {
        const r = await post('ml-publicar', { product_id: d.product.id, data: dados });
        avisar(r.warning || '✅ Anúncio salvo no Mercado Livre.');
        fecharPopup(); carregar();
      } catch (e) {
        avisar('❌ ' + e.message, false);
        btn.disabled = false; btn.textContent = '🚀 Postar direto no Mercado Livre';
      }
    });
    const acaoAnuncio = async (acao, pergunta, sucesso) => {
      if (!confirm(pergunta)) return;
      try {
        await post('ml-acao', { product_id: d.product.id, acao_anuncio: acao });
        avisar(sucesso); fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    };
    if (el('anMlPausar')) el('anMlPausar').addEventListener('click', () =>
      acaoAnuncio('pausar', 'Pausar este anúncio no Mercado Livre?', '⏸️ Anúncio pausado no Mercado Livre.'));
    if (el('anMlReativar')) el('anMlReativar').addEventListener('click', () =>
      acaoAnuncio('reativar', 'Reativar este anúncio no Mercado Livre?', '▶️ Anúncio reativado no Mercado Livre.'));
    if (el('anMlEncerrar')) el('anMlEncerrar').addEventListener('click', () =>
      acaoAnuncio('encerrar', 'Encerrar este anúncio no Mercado Livre?\nPara voltar, será republicado.', '🚫 Anúncio encerrado no Mercado Livre.'));
    if (el('anMlExistentes')) el('anMlExistentes').addEventListener('click', async () => {
      const box = el('anExistentes');
      box.innerHTML = '<p class="hint">Buscando seus anúncios…</p>';
      try {
        const r = await apiAnuncios('ml-existentes');
        box.innerHTML = r.items.length ? r.items.map(item => `
          <div class="an-existente">
            ${item.thumbnail ? '<img src="' + esc(item.thumbnail) + '" alt="">' : ''}
            <div><b>${esc(item.title)}</b><br><small>${esc(item.id)} · ${esc(item.status)} · ${brl(item.price)} · estoque lá: ${item.available_quantity}</small>
            ${item.linked_product_id ? '<br><small>já ligado a: ' + esc(item.linked_product_id) + '</small>' : ''}</div>
            <button class="btn small" type="button" data-vincular="${esc(item.id)}"
              ${item.linked_product_id && item.linked_product_id !== d.product.id ? 'disabled' : ''}>Ligar neste produto</button>
          </div>`).join('')
          : '<p class="hint">Nenhum anúncio encontrado na sua conta.</p>';
        box.querySelectorAll('[data-vincular]').forEach(btn =>
          btn.addEventListener('click', async () => {
            try {
              await post('ml-vincular', { product_id: d.product.id, external_id: btn.dataset.vincular });
              avisar('🔗 Anúncio ligado a este produto. Estoque e vendas passam a conversar com o painel.');
              fecharPopup(); carregar();
            } catch (e) { avisar('❌ ' + e.message, false); }
          }));
      } catch (e) { box.innerHTML = '<p class="an-erro">❌ ' + esc(e.message) + '</p>'; }
    });
  }

  async function carregarAtributos(categoryId, valores) {
    const box = el('anAtributos');
    if (!box) return;
    box.innerHTML = '<p class="hint">Conferindo o que a categoria exige…</p>';
    try {
      const r = await apiAnuncios('ml-atributos&categoria=' + encodeURIComponent(categoryId));
      if (r.category.path) {
        box.innerHTML = '<p class="hint" style="text-align:left">Categoria: <b>' + esc(r.category.path) + '</b></p>';
      } else box.innerHTML = '';
      const jaTem = ['BRAND', 'MODEL', 'GTIN', 'ITEM_CONDITION', 'SELLER_SKU', 'EMPTY_GTIN_REASON'];
      const extras = r.attributes.filter(a => !jaTem.includes(a.id));
      if (extras.length) {
        box.innerHTML += '<h3>Campos exigidos por esta categoria</h3><div class="grid">'
          + extras.map(a => {
              const valor = (valores && valores[a.id]) || '';
              if (a.values && a.values.length) {
                return '<div class="field"><label>' + esc(a.name) + (a.required ? ' *' : '') + '</label>'
                  + '<select data-an-attr="' + esc(a.id) + '"><option value="">Escolher…</option>'
                  + a.values.map(v => '<option' + (v === valor ? ' selected' : '') + '>' + esc(v) + '</option>').join('')
                  + '</select></div>';
              }
              return '<div class="field"><label>' + esc(a.name) + (a.required ? ' *' : '') + '</label>'
                + '<input data-an-attr="' + esc(a.id) + '" value="' + esc(valor) + '"></div>';
            }).join('') + '</div>';
      }
    } catch (e) {
      box.innerHTML = '<p class="an-erro">⚠️ Não consegui conferir os campos da categoria agora: ' + esc(e.message) + '</p>';
    }
  }

  window.carregarAnuncios = function () { montar(); carregar(); };
})();
