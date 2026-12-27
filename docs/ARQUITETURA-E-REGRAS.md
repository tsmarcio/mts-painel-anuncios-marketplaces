# Arquitetura e regras

## Desenho em uma frase

Um módulo aditivo dentro do painel existente: arquivos novos e
separados, tabelas próprias, reaproveitamento de produtos/pedidos/
avisos e **um produto por vez com botões separados por canal** — sem
botão universal e sem publicação em massa, por decisão do lojista.

## Componentes

| Componente | Responsabilidade |
|---|---|
| `anuncios-admin.js` | Interface da guia: lista 12/página, busca, filtros, cards, popup Mercado Livre, popup OLX, vendido, vínculo de anúncio existente |
| `functions/api/anuncios.js` | Porta de entrada da guia: exige a sessão do painel em todas as ações, exceto o callback OAuth (state + PKCE) |
| `functions/_anuncios.js` | Núcleo: schema, criptografia, OAuth/refresh, validações, payload, publicar/atualizar/pausar/reativar/encerrar, OLX assistido, pedidos, webhooks, sincronização |
| `functions/api/mercadolivre-webhook.js` | Recebe a notificação, responde 200 rápido e processa em segundo plano (`waitUntil`) |

O núcleo não importa o módulo de banco da loja: evita dependência
circular e deixa o módulo extraível — é esta versão generalizada que
está neste repositório público. O que roda no painel privado é o
mesmo desenho, ligado às tabelas e ao e-mail reais da loja.

## Regras das plataformas

- **Mercado Livre**: API oficial completa (OAuth, anúncios, pedidos,
  perguntas, envios, notificações). Publicar valida antes
  (`/items/validate`), cria (`POST /items`), envia a descrição em
  chamada separada e republica encerrado via relist. Categoria é
  sugerida por descoberta de domínio e os atributos obrigatórios vêm
  da categoria.
- **OLX**: importação automática oficial só para planos profissionais
  de Autos, autopeças, Agro e Celulares (Imóveis via XML);
  computadores/acessórios, videogames e áudio/TV/fotografia não são
  suportados. Para informática, o fluxo é assistido: preparar,
  copiar, abrir a OLX oficial, guardar link/status/expiração e
  registrar a venda. Sem scraping, sem automação escondida.

## Estoque, pedidos e avisos

- Estoque é um só, no cadastro do produto.
- Venda no Mercado Livre (webhook) e venda marcada na OLX baixam uma
  única vez, registram pedido com origem do canal e geram aviso.
- Idempotência em três camadas: trava `stock_decremented` do pedido,
  chave de idempotência da venda OLX e registro de eventos de webhook.
  Repetição não baixa nem devolve de novo.
- Cancelamento no Mercado Livre devolve uma vez.
- Venda maior que o estoque é recusada sem baixa parcial e sem pedido
  órfão.
- Sincronização: estoque zerado pausa o anúncio do Mercado Livre;
  estoque de volta reativa só se a pausa foi por estoque. Pausa
  manual nunca é desfeita sozinha. Erro fica visível no card.

## Validações

Produto físico apenas nesta etapa; estoque maior que zero; preço do
canal válido e separado; foto pública obrigatória no Mercado Livre;
título até 60 caracteres; descrição mínima; categoria, condição,
marca, modelo, GTIN ou isenção, tipo de anúncio, envio e
peso/medidas conforme a categoria. Erros são devolvidos em linguagem
simples, campo a campo, antes de qualquer chamada de publicação.

## Dados

`marketplace_listings` (um registro por produto/canal),
`marketplace_connection` (conta e tokens criptografados),
`marketplace_oauth_states` (state de uso único, 10 minutos) e
`marketplace_events` (webhooks e idempotência). Pedidos e avisos
reaproveitam as tabelas existentes da loja.
