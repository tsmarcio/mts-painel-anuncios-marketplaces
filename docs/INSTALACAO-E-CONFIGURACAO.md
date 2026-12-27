# Instalação e configuração

Guia para ligar o módulo de anúncios num painel existente
(Cloudflare Pages + D1, ou equivalente com funções serverless e
SQLite). Nenhum valor real de segredo aparece neste documento: só
nomes de variáveis.

## 1. Pré-requisitos

- Painel com login próprio e tabelas `products`, `orders` e
  `support_messages` (avisos). O módulo reaproveita a sessão do
  painel: a API da guia exige o mesmo login.
- Banco SQLite/D1 acessível nas funções como `env.DB`, com
  `prepare/bind/first/all/run`.
- Produtos físicos com foto pública (URL acessível sem login) para o
  Mercado Livre.
- Conta vendedora no Mercado Livre e aplicação criada no DevCenter.

## 2. Arquivos

Copie para o projeto, mantendo os caminhos:

```text
anuncios-admin.js                  -> raiz pública do painel
functions/_anuncios.js             -> núcleo
functions/api/anuncios.js          -> API da guia + callback OAuth
functions/api/mercadolivre-webhook.js
```

No HTML do painel: uma guia a mais (**Anúncios**), uma seção com
`<div id="anunciosApp"></div>`, o CSS da guia no padrão visual do
painel e `<script src="/anuncios-admin.js?v=1"></script>`. Ao abrir a
guia, chamar `window.carregarAnuncios()`.

Opcional, recomendado: depois de qualquer fluxo que mexe em estoque
(edição de produto, baixa manual, venda do site, cupom), chamar
`syncMlStock(env, [produtoId])` em modo best-effort (`.catch(() => {})`),
para o anúncio do Mercado Livre acompanhar sem derrubar o fluxo
principal se o canal falhar.

As tabelas próprias (`marketplace_listings`,
`marketplace_connection`, `marketplace_oauth_states`,
`marketplace_events`) são criadas pelo código na primeira chamada;
`schema/schema.sql` é a referência para migração manual.

## 3. Aplicação no DevCenter do Mercado Livre

1. Crie a aplicação da loja no DevCenter (aplicação Mercado Livre,
   separada de Mercado Pago). A plataforma pode pedir análise antes
   de liberar — isso é dela, não do código.
2. Habilite o fluxo **authorization code** com **PKCE**.
3. Cadastre o redirect URI:
   `https://SEU-DOMINIO/api/anuncios?acao=ml-callback`
4. Cadastre a URL de notificações (webhook):
   `https://SEU-DOMINIO/api/mercadolivre-webhook`
   e assine os tópicos de pedidos (`orders_v2`), anúncios (`items`),
   perguntas (`questions`) e envios (`shipments`).

A própria guia Anúncios mostra essas duas URLs já montadas com o seu
domínio, para copiar sem erro.

## 4. Variáveis de ambiente (só nomes)

No Cloudflare Pages: **Settings → Environment variables**, marcando
como secret. Veja `.env.example`.

| Variável | Obrigatória | Para quê |
|---|---|---|
| `ML_CLIENT_ID` | sim | Identificador da aplicação no DevCenter |
| `ML_CLIENT_SECRET` | sim | Segredo da aplicação (nunca em código/print) |
| `PUBLIC_SITE_URL` | recomendada | Domínio público da loja, para fotos e URLs |
| `ML_REDIRECT_URI` | não | Só se o redirect cadastrado for diferente do padrão |
| `MARKETPLACE_TOKEN_KEY` | não, recomendada | Chave própria para criptografar os tokens em repouso |
| `RESEND_API_KEY`, `MARKETPLACE_EMAIL_TO`, `MARKETPLACE_EMAIL_FROM` | não | Aviso de venda por e-mail |

Sem `ML_CLIENT_ID`/`ML_CLIENT_SECRET`, a guia funciona em modo
honesto: OLX assistido completo e Mercado Livre como “ligação
pendente”, sem fingir conexão.

## 5. Ligar a conta (uma vez)

1. Abra a guia Anúncios logado no painel.
2. Clique em **Ligar conta do Mercado Livre**.
3. Autorize na página oficial do Mercado Livre com a conta vendedora.
4. Você volta para a guia com a conta ligada; os tokens ficam
   criptografados no banco e renovam sozinhos.

Para desligar, use o botão de desligar na própria guia: os tokens são
apagados e os anúncios existentes não são tocados.

## 6. Primeiro teste seguro

1. Escolha **um** produto físico com foto pública e estoque.
2. Publique pelo popup do Mercado Livre e confira o anúncio no canal.
3. Pause e reative pelo painel; confira no canal.
4. Encerre ou deixe pausado, conforme a sua operação.
5. Repita o caminho da OLX com o mesmo produto, guardando o link.
6. Só então amplie, produto a produto.

Nunca teste com produto digital nem com estoque que você não tem: as
validações bloqueiam, mas o teste bom é o que imita a operação real.

## 7. Testes automatizados

```bash
node tests/anuncios.test.mjs
```

Banco e API simulados; nenhuma chamada real. Cobre validações,
payload, criptografia, OAuth, publicação, OLX vendido idempotente,
webhook de venda/cancelamento idempotente e sincronização de estoque.
