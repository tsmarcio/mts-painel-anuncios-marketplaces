# Arquitetura e regras — Anúncios mastigados, um por vez

## Desenho final

Sem interligação no caminho principal. Cada produto mostra os 13
canais como caixinhas de seleção única (input radio com visual de
caixinha) dentro de um popup pequeno aberto pelo botão Enviar de cada produto. Enviar no popup
sem seleção pede a escolha; com seleção, busca o detalhe daquele
produto/canal e abre o popup mastigado somente dele.

## Camadas

- **Frontend** (`anuncios-admin.js`): lista 12/página com busca e
  filtros, cards com foto/preço/estoque/situação por canal, grade de
  caixinhas alinhada no popup pequeno (3 colunas no computador, 2 no celular, mesmo
  tamanho, sem rolagem horizontal), botão Enviar, popup só fecha no
  ×, copiar tudo/título/descrição, fotos baixáveis, área secundária
  recolhível de link/status/vendido e automático opcional recolhível.
- **Backend** (`functions/_anuncios.js`): registro central de canais
  (nome, modo, URL oficial, limite de título, domínios aceitos,
  requisito, taxa, regras), validações (físico, estoque, título,
  descrição, preço, foto, usado onde não aceita), rascunho por
  produto/canal, status manual com validação de link por domínio,
  vendido idempotente com pedido/origem/aviso e APIs opcionais.
- **Banco** (D1/SQLite): `marketplace_listings` único por
  (produto, canal) e por (canal, código externo),
  `marketplace_connection`, `marketplace_oauth_states` e
  `marketplace_events` para o modo automático opcional. Pedidos e
  avisos reusam as tabelas existentes da loja.

## Regras que não quebram

1. Só uma caixinha por vez no popup pequeno; Enviar abre um canal só.
2. Preço separado por canal, pensado com taxa e frete daquele canal.
3. Digital fora desta etapa; estoque zerado bloqueia; foto obrigatória.
4. Vendido baixa uma vez por chave, sem parcial, com pedido e aviso.
5. Link guardado precisa ser do domínio do canal; código duplicado
   em outro produto é recusado.
6. Sem credencial, nada finge conectado/publicado; a confirmação
   final do assistido é no e-commerce.
7. Automático opcional falha sozinho sem derrubar venda, edição de
   produto, comprovante ou os outros canais.
