/* Guia Anúncios (versão pública de referência).
   Um produto por vez, botões separados: [Mercado Livre] e [OLX] em
   cada produto. Nada de botão universal nem publicar em massa.
   Mercado Livre é integração oficial; OLX de informática é assistido
   (o painel prepara, ele publica na OLX e guarda link/status). */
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
  let pagina = 1, busca = '', filtroCanal = 'todos', filtroSituacao = 'todas';
  let conexao = null, detalheAtual = null, chaveVendaOlx = '';

  async function apiAnuncios(acao, options = {}) {
    const r = await fetch('/api/anuncios?acao=' + acao,
      { headers: { 'Content-Type': 'application/json' }, ...options });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'erro');
    return data;
  }
  const post = (acao, body) =>
    apiAnuncios(acao, { method: 'POST', body: JSON.stringify(body) });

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
        <option value="mercadolivre">Mercado Livre</option>
        <option value="olx">OLX</option>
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

  function renderConexao() {
    const box = el('anConexao');
    if (!box || !conexao) return;
    if (conexao.connected) {
      box.innerHTML = `<div class="an-conexao ok">
        <span>🟢 <b>Mercado Livre ligado</b>${conexao.nickname ? ' — conta ' + esc(conexao.nickname) : ''}.
        OLX funciona no modo assistido (você publica lá e guarda o link aqui).</span>
        <button class="btn dark small" type="button" id="anMlDesligar">Desligar conta</button></div>`;
      el('anMlDesligar').addEventListener('click', async () => {
        if (!confirm('Desligar a conta do Mercado Livre do painel?\nOs anúncios continuam lá; o painel só para de mexer neles.')) return;
        try { await post('ml-desligar', {}); avisar('Conta do Mercado Livre desligada do painel.'); carregar(); }
        catch (e) { avisar('❌ ' + e.message, false); }
      });
    } else if (conexao.configured) {
      box.innerHTML = `<div class="an-conexao">
        <span>🟡 <b>Mercado Livre: ligação pendente.</b> Toque em Ligar conta, entre na sua
        conta e autorize. Depois é só escolher um produto e tocar no botão Mercado Livre dele.</span>
        <button class="btn small" type="button" id="anMlLigar">🔗 Ligar conta</button></div>`;
      el('anMlLigar').addEventListener('click', async () => {
        try {
          const r = await post('ml-ligar', {});
          if (r.url) location.href = r.url;
        } catch (e) { avisar('❌ ' + e.message, false); }
      });
    } else {
      box.innerHTML = `<div class="an-conexao">
        <span>🟡 <b>Mercado Livre: ligação pendente.</b> Falta cadastrar a aplicação no
        servidor (variáveis ML_CLIENT_ID e ML_CLIENT_SECRET no Cloudflare). Assim que isso
        estiver feito, aparece aqui o botão <b>Ligar conta</b> para você autorizar.
        A OLX já funciona no modo assistido.</span></div>`;
    }
  }

  function statusHtml(listing) {
    if (!listing) return '<span class="an-status">' + STATUS.sem_anuncio + '</span>';
    let html = '<span class="an-status">' + esc(STATUS[listing.status] || listing.status) + '</span>';
    if (listing.price > 0 && listing.status !== 'rascunho') html += ' <small>' + brl(listing.price) + '</small>';
    if (listing.url) html += ' <a href="' + esc(listing.url) + '" target="_blank" rel="noopener">ver anúncio</a>';
    if (listing.last_error) html += '<small class="an-erro">⚠️ ' + esc(listing.last_error) + '</small>';
    if (listing.expires_at) html += '<small>expira ' + esc(listing.expires_at.split('-').reverse().join('/')) + '</small>';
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
      conexao = data.connection;
      renderConexao();
      pagina = data.pagina;
      el('anCount').textContent = data.total + ' produto(s) · página ' + data.pagina + ' de ' + data.paginas + ' · 12 por página';
      if (!data.items.length) {
        list.innerHTML = '<p class="hint">Nenhum produto neste filtro.</p>';
      } else {
        list.innerHTML = data.items.map(p => `
        <article class="an-card">
          <div class="an-foto">${p.photo
            ? '<img src="' + esc(p.photo) + '" alt="Foto de ' + esc(p.name) + '">'
            : '<span>sem foto</span>'}</div>
          <div class="an-info">
            <h3>${esc(p.name)}</h3>
            <p class="an-meta">Site: <b>${brl(p.price)}</b> · Estoque: <b>${p.stock}</b>${p.digital ? ' · <b>digital</b>' : ''}${p.active ? '' : ' · fora da loja'}</p>
            <p class="an-canal"><b>Mercado Livre:</b> ${statusHtml(p.mercadolivre)}</p>
            <p class="an-canal"><b>OLX:</b> ${statusHtml(p.olx)}</p>
          </div>
          <div class="an-botoes">
            <button class="btn" type="button" data-an-canal="mercadolivre" data-an-produto="${esc(p.id)}">Mercado Livre</button>
            <button class="btn" type="button" data-an-canal="olx" data-an-produto="${esc(p.id)}">OLX</button>
          </div>
        </article>`).join('');
        list.querySelectorAll('[data-an-canal]').forEach(btn =>
          btn.addEventListener('click', () => abrirProduto(btn.dataset.anProduto, btn.dataset.anCanal)));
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
      '<img src="' + esc(p.display) + '" alt="Foto ' + (i + 1) + ' do produto">').join('') + '</div>';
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
    };
    if (canal === 'mercadolivre') {
      dados.category_id = v('anCategoriaId');
      dados.category_name = v('anCategoriaNome');
      dados.condition = v('anCondicao') || 'new';
      dados.brand = v('anMarca'); dados.model = v('anModelo');
      dados.gtin = v('anGtin');
      dados.gtin_exempt = !!(el('anSemGtin') && el('anSemGtin').checked);
      dados.listing_type = v('anTipoAnuncio') || 'gold_special';
      dados.shipping_mode = v('anEnvio') || 'me2';
      dados.free_shipping = !!(el('anFreteGratis') && el('anFreteGratis').checked);
      dados.weight = parsePreco(v('anPeso'));
      dados.width = parsePreco(v('anLargura'));
      dados.height = parsePreco(v('anAltura'));
      dados.length = parsePreco(v('anComprimento'));
      dados.attributes = {};
      document.querySelectorAll('[data-an-attr]').forEach(input => {
        if (input.value.trim()) dados.attributes[input.dataset.anAttr] = input.value.trim();
      });
    }
    return dados;
  }

  async function abrirProduto(productId, canal) {
    try {
      const qs = new URLSearchParams({ produto: productId, canal });
      const d = await apiAnuncios('detalhe&' + qs.toString());
      detalheAtual = d;
      chaveVendaOlx = 'venda-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      if (canal === 'olx') renderOlx(d); else renderMl(d);
      abrirPopup();
    } catch (e) { avisar('❌ ' + e.message, false); }
  }

  function cabecalho(d, canalNome) {
    const p = d.product;
    return '<h2 id="anModalTitle">' + canalNome + ' — ' + esc(p.name) + '</h2>'
      + '<p class="sub">Um produto por vez: revise tudo aqui e só confirme neste canal. '
      + 'Estoque no painel: <b>' + p.stock + '</b> · preço no site: <b>' + brl(p.price) + '</b></p>'
      + (p.digital ? '<p class="an-erro">⚠️ Produto digital fica fora desta etapa (regras de categoria diferentes).</p>' : '')
      + (p.stock <= 0 ? '<p class="an-erro">⚠️ Estoque zerado: reponha antes de anunciar.</p>' : '')
      + fotosHtml(d.photos);
  }
  function camposBase(d, canal) {
    const maxTitulo = canal === 'olx' ? 90 : 60;
    return campo('anTitulo', 'Título do anúncio (até ' + maxTitulo + ' letras)', d.data.title, 'maxlength="140"')
      + '<div class="field"><label for="anDescricao">Descrição</label>'
      + '<textarea id="anDescricao" rows="7">' + esc(d.data.description) + '</textarea></div>'
      + campo('anPreco', 'Preço neste canal (R$) — já pensando em taxa e frete daqui',
          String(d.data.price).replace('.', ','), 'inputmode="decimal"');
  }

  /* ---------- OLX assistido ---------- */
  function renderOlx(d) {
    const listing = d.listing;
    el('anModalBody').innerHTML = cabecalho(d, '🟠 OLX')
      + '<p class="hint" style="text-align:left">Na OLX, anúncio de informática é <b>assistido</b>: '
      + 'o painel prepara tudo, você publica lá e guarda o link aqui. Assim o estoque continua um só.</p>'
      + camposBase(d, 'olx')
      + '<div class="an-acoes">'
      + '<button class="btn dark" type="button" id="anCopiarTitulo">📋 Copiar título</button>'
      + '<button class="btn dark" type="button" id="anCopiarDescricao">📋 Copiar descrição</button>'
      + '<button class="btn" type="button" id="anAbrirOlx">🟠 Abrir a OLX para anunciar</button></div>'
      + '<p class="hint" style="text-align:left">Na OLX: escolha a categoria, cole título e descrição, '
      + 'suba as fotos deste produto, confira preço/CEP e toque em <b>Enviar anúncio</b>. '
      + 'Depois volte aqui e cole o link.</p>'
      + campo('anUrl', 'Link do anúncio publicado na OLX', d.data.url, 'placeholder="https://www.olx.com.br/…"')
      + campo('anExpira', 'Data em que expira (se souber)', d.data.expires_at, 'type="date"')
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anOlxPublicado">✅ Guardar como publicado</button>'
      + '<button class="btn dark" type="button" id="anOlxRascunho">✏️ Guardar rascunho</button>'
      + (listing && listing.status === 'publicado'
          ? '<button class="btn dark" type="button" id="anOlxPausar">⏸️ Pausado na OLX</button>'
            + '<button class="btn dark" type="button" id="anOlxEncerrar">🚫 Encerrado na OLX</button>' : '')
      + '</div>'
      + (listing && ['publicado', 'pausado'].includes(listing.status) ? `
      <hr class="an-sep">
      <h3>💰 Vendeu na OLX?</h3>
      <p class="hint" style="text-align:left">Informe a quantidade: baixa do estoque <b>uma única vez</b>,
      entra em Pedidos como OLX e avisa para pausar/encerrar nos outros canais se zerar.</p>
      <div class="grid">
        ${campo('anQtdVendida', 'Quantidade vendida', '1', 'inputmode="numeric"')}
        ${campo('anClienteOlx', 'Nome do cliente (opcional)', '')}
      </div>
      <button class="btn" type="button" id="anOlxVendido">✅ Marcar vendido e baixar estoque</button>` : '');

    const copiar = async (texto, nome) => {
      try { await navigator.clipboard.writeText(texto); avisar('📋 ' + nome + ' copiado. Cole na OLX.'); }
      catch { avisar('Não consegui copiar sozinho: selecione o texto e copie.', false); }
    };
    el('anCopiarTitulo').addEventListener('click', () => copiar(el('anTitulo').value, 'Título'));
    el('anCopiarDescricao').addEventListener('click', () => copiar(el('anDescricao').value, 'Descrição'));
    el('anAbrirOlx').addEventListener('click', async () => {
      await post('salvar-rascunho', { product_id: d.product.id, channel: 'olx', data: lerDados('olx') }).catch(() => {});
      window.open(d.olxUrl, '_blank', 'noopener');
    });
    const salvarStatus = async status => {
      try {
        await post('olx-status', { product_id: d.product.id, status, data: lerDados('olx') });
        avisar(status === 'publicado' ? '✅ Anúncio da OLX guardado como publicado.'
          : status === 'rascunho' ? '✏️ Rascunho da OLX guardado.'
          : '✅ Situação da OLX atualizada: ' + status + '.');
        fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    };
    el('anOlxPublicado').addEventListener('click', () => salvarStatus('publicado'));
    el('anOlxRascunho').addEventListener('click', () => salvarStatus('rascunho'));
    if (el('anOlxPausar')) el('anOlxPausar').addEventListener('click', () => salvarStatus('pausado'));
    if (el('anOlxEncerrar')) el('anOlxEncerrar').addEventListener('click', () => salvarStatus('encerrado'));
    if (el('anOlxVendido')) el('anOlxVendido').addEventListener('click', async () => {
      const qty = Math.trunc(Number(el('anQtdVendida').value) || 0);
      const dados = lerDados('olx');
      if (!confirm('Marcar ' + qty + 'x "' + d.product.name + '" como vendido na OLX?\nBaixa do estoque uma única vez e entra em Pedidos.')) return;
      try {
        const r = await post('olx-vendido', {
          product_id: d.product.id, qty, price: dados.price,
          idempotency_key: chaveVendaOlx, cliente: el('anClienteOlx').value.trim(),
        });
        avisar(r.duplicate
          ? 'Essa venda já estava registrada — não baixou de novo.'
          : '✅ Venda da OLX registrada. Restam ' + r.stock + ' em estoque.'
            + (r.saiuDaVenda ? ' Zerou: pause/encerre no Mercado Livre e confira o site.' : ''));
        fecharPopup(); carregar();
      } catch (e) { avisar('❌ ' + e.message, false); }
    });
  }

  /* ---------- Mercado Livre oficial ---------- */
  function renderMl(d) {
    const listing = d.listing;
    const ligado = d.connection && d.connection.connected;
    const configurado = d.connection && d.connection.configured;
    el('anModalBody').innerHTML = cabecalho(d, '🟡 Mercado Livre')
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
      + camposBase(d, 'mercadolivre')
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
      + '<div class="an-acoes">'
      + '<button class="btn" type="button" id="anMlPublicar" ' + (ligado ? '' : 'disabled') + '>'
      + (listing && listing.external_id && listing.status !== 'encerrado'
          ? '✅ Atualizar no Mercado Livre' : '✅ Publicar no Mercado Livre') + '</button>'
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
        btn.disabled = false; btn.textContent = '✅ Publicar no Mercado Livre';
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
