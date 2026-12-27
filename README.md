# Painel de Anúncios — Enviar, popup pequeno e tudo mastigado

> Sem interligação no caminho principal: em cada produto, todos os
> principais e-commerces do Brasil aparecem como **caixinhas**, mas
> **só uma pode ficar selecionada por vez**. Um único botão
> **📤 Enviar** abre o fluxo daquele canal somente, com **tudo
> mastigado para copiar** e o botão de abrir o site oficial. O
> lojista só cola, confere e envia lá — **a confirmação final é no
> e-commerce**, porque sem ligação da conta o painel não publica
> sozinho.

Projeto de **Márcio Teles da Silva** (Analista de Sistemas Sênior),
nascido dentro do painel administrativo da MTS Informática e
Consultoria. Este repositório público contém a **versão de referência
generalizada e testável** do módulo, a documentação completa e o
tutorial visual. O código de produção da loja continua em repositório
privado — aqui não há senha, token, chave, dado de cliente nem dado
de pedido.

![Guia Anúncios — botão Enviar e popup pequeno de escolha](docs/imagens/01-guia-anuncios-desktop.png)

*Tela de demonstração com dados fictícios. Nenhum anúncio real foi
publicado para esta documentação.*

## 🛠️ Ferramentas
- Cloudflare
- APIs de marketplaces (Mercado Livre, Shopee e Amazon, como integração opcional)
- 13 e-commerces como canais de anúncio
- GitHub

## 💻 Linguagens usadas
- JavaScript
- SQL
- JSON

## O desenho final

- **Uma caixinha por vez** (comportamento de radio, visual de
  caixinha): selecionar outra desmarca a anterior. Nada de enviar
  para vários, seleção múltipla ou publicação em massa.
- **Um botão Enviar por produto:** sem seleção, pede a escolha; com
  seleção, abre só o canal escolhido.
- **Tudo mastigado:** título no limite do canal, descrição, preço
  daquele canal editável, categoria/condição/marca/modelo/
  especificações, fotos visíveis e baixáveis, **Copiar tudo
  mastigado**, copiar título/descrição e **Abrir [e-commerce]**.
- **Secundário discreto:** guardar link/código/status/expiração e
  marcar vendido com baixa única, pedido com origem do canal e aviso.
- **Automático opcional/futuro:** Mercado Livre, Shopee e Amazon têm
  integração oficial guardada no código como opção recolhível, sem
  exigir ligar conta para anunciar pelo caminho principal.

## Canais

| Canal | Caminho principal | Quem pode vender / requisito | Taxa que afeta o preço (conferir no canal) | Página oficial |
|---|---|---|---|---|
| Mercado Livre | Assistido simples (automático opcional/futuro) | Conta de vendedor; sem ligar conta no painel para o assistido | Comissão por categoria/tipo de anúncio; frete pode sair do preço | mercadolivre.com.br/anunciar |
| OLX | Assistido | Conta na OLX; API oficial não cobre informática | Plano/limite/destaque por categoria e região | olx.com.br/anunciar |
| Shopee | Assistido simples (automático opcional/futuro) | Loja na Central do Vendedor; automático exigiria empresa aprovada + app Open Platform | Comissão e taxa de envio por categoria/faixa/campanha | seller.shopee.com.br |
| Amazon | Assistido simples (automático opcional/futuro) | Conta de vendedor; automático exigiria Professional + SP-API | Mensalidade Professional (se aplicável) + comissão por categoria | sellercentral.amazon.com.br |
| Magalu | Assistido, conta aprovada lá | CNPJ ativo há mais de 3 meses (MEI pode), NF-e em toda venda | Comissão de referência de 18% (promoção de novo pode baixar) + tarifa fixa por item | marketplace.magalu.com |
| Americanas | Assistido, conta aprovada lá | CNPJ com CNAE de varejista, NF-e, conta da empresa; confirmar MEI no cadastro | Comissão por categoria (referência 12%–19%), sem mensalidade | marketplace.americanas.com.br |
| Casas Bahia | Assistido, conta aprovada lá | CNPJ (MEI aceito), NF-e, conta da empresa; um cadastro vende em Casas Bahia, Ponto e Extra | Comissão por categoria (informática em torno de 18,5%; faixa 18,5%–21%) | marketplace.grupocasasbahia.com.br |
| TikTok Shop | Assistido, conta aprovada lá | CNPJ (MEI aceito), NF-e e análise; usado só para convidados em categorias específicas | Comissão por faixa de preço + programa de envio | seller-br.tiktok.com |
| Shein | Assistido, conta aprovada lá | Pré-cadastro de empresa com documentação e aprovação; eletrônicos são categoria secundária | Comissão por categoria sobre o preço final (demais categorias em torno de 18%) | seller-br.shein.com |
| Facebook Marketplace | Assistido | Conta pessoal; sem API oficial pública de anúncio; bom para usado/local | Venda local negociada com o comprador; conferir condições na tela | facebook.com/marketplace |
| KaBuM | Assistido, conta aprovada lá | CNPJ ativo há pelo menos 3 meses, NF-e, estoque físico, só novos de tecnologia/games | Comissão de 18% nos departamentos | kabum.com.br/hotsite/marketplace |
| Carrefour | Assistido, conta aprovada lá | CNPJ ativo, NF-e, entrega para todo o Brasil e aprovação | Comissão de 16% em todas as categorias (página oficial) | marketplace.carrefour.com.br |
| Enjoei | Assistido | Pessoa física 18+, CPF e conta bancária no mesmo CPF; novo e usado | Modo Grátis/Clássico/Turbinado muda comissão e exposição | enjoei.com.br |

> Taxas e regras mudam: os valores acima são referência consultada em
> dezembro de 2026 nas páginas oficiais/ajuda de cada canal e servem
> para montar o **preço separado de cada canal**. Antes de anunciar,
> confira a tabela vigente dentro da sua conta de vendedor.

## Dos dois jeitos: assistido pronto e o que falta para interligar

Prioridade do lojista: **inicialmente o modo mais simples, e
continua**. O assistido está pronto para todos os canais e não
depende de API. O direto é a segunda camada: no popup de cada canal
aparece a situação da ligação, o botão **🚀 Postar direto** quando a
conta estiver ligada e **🔗 Ligar conta** ou o que falta exatamente
quando não estiver — sem travar o assistido.

| Canal | Assistido pronto? | Direto possível? | O que falta exatamente para interligar | Depende só do lojista? |
|---|---|---|---|---|
| Mercado Livre | Sim | Sim, código pronto | Criar aplicação no DevCenter, guardar `ML_CLIENT_ID`/`ML_CLIENT_SECRET` no Cloudflare, cadastrar redirect/webhook, autorizar a conta uma vez, testar com 1 produto | Autorizar a conta; aplicação/credenciais são configuração do servidor |
| OLX | Sim | Não para informática | Nada a ligar: API oficial não cobre computadores/acessórios; fica só assistido | Conta na OLX para anunciar lá |
| Shopee | Sim | Sim, código pronto | Loja de empresa aprovada (documentos da empresa, ao menos 1 pedido em 30 dias), app Seller In-house no Open Platform, `SHOPEE_PARTNER_ID`/`SHOPEE_PARTNER_KEY` no Cloudflare, redirect/push, autorizar a loja, testar com 1 produto | Ter a loja aprovada e autorizar; app/credenciais são configuração |
| Amazon | Sim | Sim, código pronto | Conta Professional (plano pago), aplicação privada SP-API, `AMAZON_LWA_CLIENT_ID`/`AMAZON_LWA_CLIENT_SECRET`/`AMAZON_REFRESH_TOKEN`/`AMAZON_SELLER_ID` no Cloudflare, testar com 1 produto | Assinar/ter o plano e gerar as credenciais na conta dele |
| Magalu | Sim | Depois da aprovação | Conta aprovada (CNPJ há mais de 3 meses, NF-e) e credencial de integração liberada pelo Magalu/integrador | Pedir aprovação da conta |
| Americanas | Sim | Depois da aprovação | Conta aprovada (CNPJ, CNAE de varejista, NF-e) e credencial liberada pela Americanas/integrador | Pedir aprovação da conta |
| Casas Bahia | Sim | Depois da aprovação | Conta aprovada no grupo (CNPJ, NF-e) e credencial liberada pelo grupo/integrador | Pedir aprovação da conta |
| TikTok Shop | Sim | Depois da aprovação | Loja aprovada (CNPJ/MEI, NF-e, análise) e app revisado no Partner Center com credenciais no servidor | Pedir aprovação da loja |
| Shein | Sim | Só via parceiro | Empresa aprovada e ERP/hub parceiro homologado; sem API pública direta localizada | Pedir aprovação; parceiro é contratação à parte |
| Facebook Marketplace | Sim | Não | Nada a ligar: sem API oficial pública para o Marketplace comum; só assistido | Conta pessoal para anunciar lá |
| KaBuM | Sim | Depois do contrato | Contrato aprovado (CNPJ há pelo menos 3 meses, NF-e, estoque físico) e chave de API da loja (Mirakl) no servidor | Pedir aprovação/contrato |
| Carrefour | Sim | Depois da aprovação | Conta aprovada (CNPJ, NF-e, entrega nacional) e credencial de conexão direta/integrador no servidor | Pedir aprovação da conta |
| Enjoei | Sim | Não | Nada a ligar: sem API pública oficial de vendedor; só assistido | Conta de pessoa física para anunciar lá |

Nenhuma conta foi criada, nenhum termo aceito, nenhum plano assinado
e nenhum anúncio real publicado. Quando uma conta for ligada, o
primeiro teste do direto é sempre com **1 produto**, com revisão e
confirmação, antes de usar no dia a dia.

## Como rodar os testes

```bash
npm test
```

Os testes usam banco SQLite em memória e APIs simuladas: cada canal
assistido vendido sem duplicar, validações, filtros, Mercado Livre
assistido sem ligar conta, Shopee/Amazon simulados e o desenho final
da tela (Enviar, popup pequeno de escolha única, copiar mastigado).

## Estrutura

- `src/anuncios-admin.js` — guia Anúncios (Enviar, popup pequeno, popup mastigado)
- `src/functions/_anuncios.js` — canais, regras, assistido, vendido/baixa, APIs opcionais
- `src/functions/api/anuncios.js` — endpoints da guia (sessão do painel)
- `src/functions/api/marketplace-webhook.js` — push assinado da Shopee (opcional)
- `src/functions/api/mercadolivre-webhook.js` — notificações do Mercado Livre (opcional)
- `schema/schema.sql` — tabelas próprias do módulo
- `docs/` — documentação completa, tutorial visual, imagens e PDFs
- `tests/` — testes locais simulados

## Segurança

Segredos só em variáveis de ambiente (`.env.example` lista os nomes,
sem valores). Tokens do modo automático ficam criptografados em
repouso. Sem scraping, sem automação escondida, sem fingir vínculo
ou publicação. Licença ainda não definida pelo autor.
