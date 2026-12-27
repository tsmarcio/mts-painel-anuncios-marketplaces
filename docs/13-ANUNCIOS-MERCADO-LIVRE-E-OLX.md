# Anúncios Mercado Livre e OLX no Painel MTS

## Um produto por vez, botões separados, estoque um só

**Autor:** Márcio Teles da Silva — Analista de Sistemas Sênior
**Data:** dezembro de 2026
**Endereço do sistema:** painel administrativo da MTS Informática e Consultoria (acesso com login)
**Repositório público do módulo:** `mts-painel-anuncios-marketplaces` (versão de referência generalizada)

> Este documento não contém senhas, chaves, tokens, dados de clientes
> nem dados de pedidos. O que foi testado está dito; o que depende da
> autorização da conta do lojista também está dito, sem fingimento.
> Nenhum anúncio real foi publicado para produzir esta documentação.

---

## 1. O que é e para quem

A **guia Anúncios** é a nona guia do painel administrativo da MTS. Ela
reúne, num local só, o cuidado com os anúncios de dois canais de venda
externos — **Mercado Livre** e **OLX** — sem sair do sistema onde já
vivem produtos, estoque, pedidos, clientes, avisos e cupons.

A regra de uso foi definida pelo lojista e é o coração do desenho:

- **Um local só** dentro do painel.
- **Um anúncio/produto por vez.**
- **Botões separados por e-commerce**: em cada produto há um botão
  **Mercado Livre** e um botão **OLX**; ele clica no canal que quer.
- **Nada de botão universal**, nada de selecionar vários, nada de
  publicar em todos de uma vez.

Quem usa é o próprio lojista, no computador ou no celular, no mesmo
padrão visual do painel: botões amarelos de texto preto em negrito e
mesmo tamanho, 12 itens por página, popup que só fecha no **×**,
foto inteira dentro do quadrado e nenhuma rolagem horizontal.

![Guia Anúncios no computador, tela de demonstração com dados fictícios e marcações numeradas](imagens/01-guia-anuncios-desktop.png)

*Figura 1 — Guia Anúncios (demonstração com dados fictícios): 1 estado
da ligação com o Mercado Livre; 2 busca e filtros; 3 botão Mercado
Livre do produto; 4 botão OLX do mesmo produto. Cada botão abre só o
seu canal.*

## 2. O problema que resolve

Vender o mesmo estoque em três lugares — site próprio, Mercado Livre e
OLX — sem um centro de controle gera quatro problemas clássicos:

1. **Estoque furado**: vendeu num canal e o anúncio continua ativo no
   outro; o próximo comprador paga por algo que não existe mais.
2. **Preço errado por canal**: cada canal tem taxa e frete próprios;
   usar o preço do site em todo lugar come a margem.
3. **Retrabalho**: título, descrição e fotos copiados de aba em aba,
   com erro de digitação no caminho.
4. **Cegueira**: ninguém sabe, num olhar só, o que está publicado,
   pausado, encerrado ou vencendo em cada canal.

A guia resolve os quatro sem tirar o lojista do painel: situação de
cada canal visível no produto, preço separado por canal, texto
preparado a partir do cadastro e baixa de estoque única quando a
venda acontece em qualquer canal.

## 3. As regras das plataformas que determinaram o desenho

Antes de escrever código, as regras oficiais dos dois canais foram
pesquisadas. Elas são diferentes — e o desenho respeita a diferença
em vez de fingir que os dois canais são iguais.

| Canal | Regra oficial encontrada | Consequência no desenho |
|---|---|---|
| Mercado Livre | API oficial completa para vendedores: OAuth, publicar/atualizar/pausar/reativar/encerrar anúncios, pedidos, perguntas, envios e notificações por webhook | Integração oficial completa dentro do painel |
| OLX | A importação automática oficial de anúncios atende planos profissionais de Autos, autopeças, Agro e Celulares; Imóveis usa XML. Computadores e acessórios, videogames e áudio/TV/fotografia não são suportados pela API de importação | Para informática, fluxo **assistido** dentro do painel, sem automação escondida e sem scraping |

Fontes consultadas em dezembro de 2026: ajuda e portal de
desenvolvedores da OLX e documentação da API do Mercado Livre. A
criação da aplicação no DevCenter do Mercado Livre pode passar por
análise da plataforma; isso é um passo do lojista, fora do código, e
está registrado como pendência honesta na seção 12.

## 4. Arquitetura e stack

A integração foi acrescentada ao painel existente sem reescrever site
nem painel: arquivos novos e separados, alterações mínimas nos
arquivos antigos.

| Peça | Papel |
|---|---|
| Guia **Anúncios** no painel | Lista, busca, filtros, cards e popups por canal |
| `anuncios-admin.js` | Interface da guia: um produto por vez, botões separados |
| `functions/_anuncios.js` | Núcleo: tabelas, OAuth, tokens, OLX assistido, Mercado Livre, webhooks, sincronização |
| `functions/api/anuncios.js` | API da guia, com a mesma sessão do painel; callback OAuth protegido por state + PKCE |
| `functions/api/mercadolivre-webhook.js` | Recebe notificações, responde rápido e processa em segundo plano |
| Banco D1 da loja | Tabelas próprias da integração + reaproveitamento de produtos, pedidos e avisos |
| Cloudflare Pages | Hospedagem do site/painel e das funções; segredos só em variáveis do servidor |

O núcleo não importa o módulo de banco da loja, para não criar
dependência circular: ele cria as próprias tabelas e consulta
`products`, `orders` e `support_messages` existentes. Avisos de venda,
pergunta, envio e erro caem na guia **Avisos** que já existia; pedidos
dos canais entram na guia **Pedidos** com origem própria
(Mercado Livre ou OLX), ao lado de site e presencial/manual.

## 5. Funcionalidades

### 5.1 Lista de produtos e situação por canal

Busca por nome, filtro por canal e filtro por situação, 12 produtos
por página. Cada card mostra foto, nome, preço do site, estoque e a
situação separada de Mercado Livre e OLX (sem anúncio, rascunho,
publicado, pausado, encerrado, vendido), com link do anúncio e erro
do canal quando houver. No topo, o estado da ligação com a conta do
Mercado Livre: ligado, ligação pendente ou falta de configuração no
servidor — sempre honesto, nunca fingindo conexão.

### 5.2 Popup Mercado Livre

![Popup Mercado Livre no computador, tela de demonstração com marcações numeradas](imagens/02-popup-mercado-livre-desktop.png)

*Figura 2 — Popup do Mercado Livre (demonstração): 1 título e
descrição; 2 preço do canal e categoria; 3 marca, modelo, código de
barras ou isenção, envio, peso e medidas; 4 botão final só deste
canal.*

Clicar em **Mercado Livre** abre o popup daquele produto naquele
canal: título (até 60 caracteres), descrição, preço separado do canal,
fotos públicas do cadastro, categoria sugerida pela API a partir do
título, atributos obrigatórios da categoria renderizados como campos,
condição (novo/usado), marca, modelo, GTIN ou marcação de sem código,
tipo de anúncio, modo de envio, frete grátis opcional e peso/medidas
da embalagem. Antes de publicar, o código valida o anúncio na própria
API (`/items/validate`) e mostra os erros em linguagem simples.

Ações do popup, sempre um produto por vez: **publicar**, **atualizar**,
**pausar**, **reativar**, **encerrar**, **guardar rascunho** e
**vincular anúncio existente** (lista os anúncios da conta e liga um
deles ao produto, sem duplicar). Se a descrição falhar depois de o
anúncio ser criado, o vínculo fica salvo e a tela pede para atualizar
— nunca cria um segundo anúncio por engano.

### 5.3 Popup OLX assistido

![Popup OLX assistido no computador, tela de demonstração com marcações numeradas](imagens/03-popup-olx-desktop.png)

*Figura 3 — Popup da OLX (demonstração): 1 copiar título e descrição
preparados; 2 abrir a página oficial de anunciar da OLX; 3 colar o
link do anúncio publicado; 4 guardar como publicado.*

Como a API oficial não cobre informática, o painel prepara tudo e o
lojista publica na OLX com poucos cliques: título e descrição prontos
para copiar, preço próprio da OLX, botão que abre a página oficial de
anunciar, campo para guardar o **link** do anúncio, **status** e
**data de expiração**. Depois, o mesmo popup permite marcar
publicado, pausado, encerrado ou vendido.

### 5.4 Vendido, baixa, pedido e aviso

![Tela de vendido com baixa de estoque, pedido e aviso, demonstração com marcações numeradas](imagens/04-vendido-baixa-pedido-aviso.png)

*Figura 4 — Marcar vendido (demonstração): 1 quantidade; 2 confirmar
a baixa; 3 resultado e alerta dos outros canais; 4 onde conferir em
Pedidos e Avisos.*

Ao marcar vendido na OLX com a quantidade, o painel pede confirmação,
baixa o estoque **uma única vez**, registra o pedido com origem OLX,
gera aviso e alerta para pausar/encerrar o mesmo produto nos outros
canais. No Mercado Livre, a venda aprovada chega por webhook, entra
em Pedidos como Mercado Livre, baixa uma vez e gera aviso (e e-mail de
venda quando configurado). Cancelamento no Mercado Livre devolve o
estoque uma vez. Clique repetido, webhook repetido ou reenvio da
mesma venda não baixam nem devolvem de novo: é a **idempotência**
protegendo o estoque.

### 5.5 Sincronização de estoque

Mudança de estoque feita no painel ou no site — edição do produto,
baixa manual, venda do site, comprovante de cupom, exclusão/edição de
pedido — sincroniza o anúncio do Mercado Livre quando a conta está
ligada: estoque zerado pausa o anúncio; estoque que volta reativa
**só se a pausa foi por estoque**. Pausa manual do lojista nunca é
desfeita sozinha. Erro de sincronização fica visível no card do
produto, sem derrubar o fluxo principal que mexeu no estoque.

## 6. Fluxos principais, passo a passo

**Anunciar no Mercado Livre:** guia Anúncios → achar o produto →
botão **Mercado Livre** → revisar título, descrição, preço do canal,
categoria, atributos, envio e medidas → **Publicar no Mercado
Livre** → conferir situação no card.

**Anunciar na OLX:** guia Anúncios → achar o produto → botão **OLX** →
copiar título e descrição → **Abrir a OLX para anunciar** → publicar
na OLX → colar o link no popup → **Guardar como publicado**.

**Vendeu na OLX:** popup OLX do produto → quantidade → **Marcar
vendido e baixar estoque** → conferir em Pedidos e Avisos → pausar ou
encerrar nos outros canais se o estoque zerou.

**Vendeu no Mercado Livre:** nada a clicar para baixar — o webhook
registra pedido, baixa e aviso; o lojista confere em Pedidos/Avisos e
cuida do envio no fluxo normal do canal.

O passo a passo com telas numeradas, computador e celular, está no
**tutorial visual** que acompanha este documento.

## 7. Modelo de dados

Quatro tabelas próprias, criadas pelo código na primeira chamada:

| Tabela | Guarda |
|---|---|
| `marketplace_listings` | Um registro por produto/canal: título, descrição, preço do canal, status, link, código externo, categoria, atributos, envio, medidas, expiração, último erro |
| `marketplace_connection` | Ligação da conta Mercado Livre: vendedor, apelido, tokens **criptografados**, validade e estado |
| `marketplace_oauth_states` | State OAuth de uso único com expiração de 10 minutos e verificador PKCE |
| `marketplace_events` | Eventos de webhook recebidos, para idempotência e auditoria |

Pedidos dos canais usam a tabela `orders` existente, com origens
`mercadolivre` e `olx` e a mesma trava `stock_decremented` que já
protegia a venda do site. Avisos usam `support_messages`, a mesma
tabela da guia Avisos.

## 8. Segurança e privacidade

- **Segredos só no servidor**: `ML_CLIENT_ID`, `ML_CLIENT_SECRET` e,
  opcionalmente, `ML_REDIRECT_URI` e `MARKETPLACE_TOKEN_KEY` vivem
  como variáveis/segredos do Cloudflare. Nenhum valor aparece em
  código, documentação ou print.
- **OAuth oficial** com authorization code, **PKCE S256** e state de
  uso único com expiração curta; o retorno nunca mostra código ou
  token na tela.
- **Tokens criptografados em repouso** com AES-GCM; a chave é derivada
  de variável do servidor. Refresh token do Mercado Livre é de uso
  único: a renovação usa trava otimista no banco para duas chamadas
  simultâneas não queimarem o token uma da outra.
- **Webhook desconfiado**: a notificação não é aceita pelo corpo; o
  código confere a aplicação quando configurada e busca o recurso
  (pedido, anúncio, pergunta, envio) na API oficial com o token do
  vendedor antes de mexer em estoque, pedido ou aviso.
- **Sessão do painel reaproveitada**: a API da guia exige o mesmo
  login do painel; a única exceção é o callback OAuth, protegido por
  state + PKCE.
- **Sem credencial, tela honesta**: faltando configuração, a guia
  mostra “ligação pendente” e o caminho; o OLX assistido funciona
  mesmo assim.

## 9. Validações e regras de negócio

- Só **produto físico** nesta etapa; digital (sistema, assinatura,
  série) é bloqueado com explicação simples.
- **Estoque zero** bloqueia anunciar nos dois canais.
- Preço do canal precisa ser válido e é **separado** do preço do site,
  para absorver taxa e frete de cada canal.
- Mercado Livre exige **foto pública**: produto fora da loja com foto
  enviada pelo painel é orientado a aparecer na loja ou usar foto do
  site antes de publicar.
- Título do Mercado Livre até 60 caracteres; descrição mínima;
  categoria, marca, modelo e GTIN ou isenção conforme a categoria;
  peso e medidas da embalagem obrigatórios para o envio.
- Venda maior que o estoque é recusada sem baixa parcial e sem pedido
  órfão.
- Status e **erro de cada canal** ficam visíveis no card e no popup.

## 10. Como a inteligência artificial foi usada

A IA pesquisou as regras oficiais dos dois canais, desenhou a
arquitetura a partir da decisão do lojista (um local só, um produto
por vez, botões separados), escreveu o código em arquivos separados
para não desestabilizar o painel aprovado, criou os testes com banco
e API simulados, publicou, conferiu o domínio público e produziu esta
documentação e o tutorial visual. As decisões de regra — nada de
botão universal, preço separado por canal, OLX assistido em vez de
automação escondida — foram do lojista; a palavra final sobre o
visual continua sendo dele, na tela dele.

## 11. Testes realizados e resultados

Testes locais automatizados com banco SQLite e API do Mercado Livre
simulados (nenhuma chamada real, nenhum anúncio real):

- validações: digital bloqueado, estoque zero, título longo, foto e
  categoria ausentes;
- montagem do anúncio do Mercado Livre (quantidade, dimensões,
  atributos, SKU do vendedor);
- criptografia de token: o valor guardado não contém o token e a
  leitura devolve o original;
- OAuth simulado completo, com state e PKCE, e token guardado
  criptografado;
- publicação simulada na ordem validar → criar → descrição;
- OLX vendido baixando uma vez, repetição sem baixar, venda maior que
  o estoque recusada sem pedido órfão;
- webhook de venda paga baixando uma vez, repetição sem baixar,
  pedido com origem Mercado Livre;
- cancelamento devolvendo uma vez, repetição sem devolver;
- sincronização: estoque zerado pausa, estoque de volta reativa.

Resultado: **todos os testes passaram**. Em produção, foram conferidos
sem login: página pública do site respondendo, `/admin` respondendo
com a nova guia no código publicado, arquivo da guia servido e API de
anúncios recusando acesso sem sessão. O fluxo logado real e a
autorização da conta do Mercado Livre dependem do lojista e estão na
seção 12 — não foram fingidos.

## 12. Pendências honestas e próximos passos

1. **Autorizar a conta do Mercado Livre** (passo do lojista): criar/
   confirmar a aplicação no DevCenter com o redirect e o webhook
   indicados na tela da guia, cadastrar as variáveis no Cloudflare e
   clicar em **Ligar conta do Mercado Livre** uma única vez. Se a
   plataforma pedir análise da aplicação, aguardar a aprovação dela.
2. **Primeiro anúncio real de teste**: um produto físico, conferir no
   canal, pausar/encerrar pelo painel e só então ampliar.
3. **Primeira venda real no Mercado Livre**: confirmar pedido, baixa,
   aviso e e-mail na prática.
4. **Olhada visual do lojista** na guia e nos popups, computador e
   celular, como nas demais guias.
5. Futuro, só se o lojista pedir: outros canais, cada um com seu
   botão separado — nunca universal.

## 13. Operação, suporte e rollback

Operar é usar a guia: situação por canal no card, erro visível quando
algo falha, pedido e aviso registrados para auditoria. Se a ligação
com o Mercado Livre cair, a tela mostra o estado e o botão de religar;
o OLX assistido e o restante do painel continuam funcionando. A
publicação desta integração foi feita em um commit único sobre a
branch de produção, com o commit anterior registrado como **rollback**
imediato: voltar é republicar o estado anterior, sem tocar em dados
de produtos, pedidos ou clientes (as tabelas novas são aditivas).

## 14. Links públicos

- Site da loja: página pública da MTS Informática e Consultoria.
- Repositório público do módulo: `mts-painel-anuncios-marketplaces`
  (código de referência generalizado, documentação, tutorial visual,
  schema e testes; sem licença aberta por enquanto).
- Tutorial visual e PDFs acompanham este documento no portfólio, com
  link dentro do quadrado do projeto — sem seção separada.
