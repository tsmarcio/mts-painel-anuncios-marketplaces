# Painel de Anúncios — Mercado Livre oficial + OLX assistido

> Um local só para cuidar dos anúncios da loja, **um produto por vez**,
> com **botões separados por canal**. Nada de botão universal, nada de
> publicar em massa: o lojista escolhe o produto, clica em
> **Mercado Livre** ou em **OLX**, revisa no popup e confirma só naquele
> canal. O estoque é um só — vendeu em qualquer lugar, baixa no painel
> uma única vez.

Projeto de **Márcio Teles da Silva** (Analista de Sistemas Sênior),
nascido dentro do painel administrativo da MTS Informática e
Consultoria. Este repositório público contém a **versão de referência
generalizada e testável** do módulo, a documentação completa e o
tutorial visual. O código de produção da loja (site, painel, dados e
regras internas) continua em repositório privado — aqui não há senha,
token, chave, dado de cliente nem dado de pedido.

![Guia Anúncios no computador — tela de demonstração com dados fictícios](docs/imagens/01-guia-anuncios-desktop.png)

*Figura 1 — Guia Anúncios (tela de demonstração com dados fictícios,
marcações numeradas). Nenhum anúncio real foi publicado para esta
documentação.*

## O problema

Quem vende informática no Brasil anuncia no site próprio, no Mercado
Livre e na OLX — e cada canal tem sua tela, seu preço, sua taxa e seu
estoque. O resultado conhecido: produto vendido num canal continua
anunciado no outro, estoque furado, preço sem a taxa do canal e tempo
perdido copiando título e descrição de aba em aba.

## A decisão de desenho (regras das plataformas)

| Canal | O que a plataforma permite | Desenho adotado |
|---|---|---|
| Mercado Livre | API oficial completa: OAuth, publicar/atualizar/pausar/encerrar, pedidos, perguntas, envios e notificações | Integração oficial completa dentro do painel |
| OLX (informática) | A importação automática oficial de anúncios atende planos profissionais de Autos, autopeças, Agro e Celulares (Imóveis via XML). Computadores e acessórios, videogames e áudio/TV/fotografia **não são suportados** | Fluxo **assistido**: o painel prepara título/descrição/preço, abre a página oficial de anunciar da OLX, guarda link/status/expiração e registra a venda com baixa única. Sem scraping, sem automação escondida |

Fontes: ajuda e desenvolvedores da OLX
(`ajuda.olx.com.br`, `developers.olx.com.br`) e documentação da API do
Mercado Livre (`developers.mercadolivre.com.br`), consultadas em
dezembro de 2026.

## O que o módulo faz

- **Guia Anúncios** no painel: busca, filtro por canal e por situação,
  12 produtos por página, foto, preço do site, estoque e situação
  separada de Mercado Livre e OLX em cada produto.
- **Botões separados** `[Mercado Livre]` e `[OLX]` em cada produto;
  cada um abre o popup próprio daquele produto/canal para revisar
  título, descrição, preço do canal, fotos, estoque e campos exigidos
  antes do botão final daquele canal.
- **Mercado Livre oficial**: ligação por OAuth (authorization code +
  PKCE S256 + state de uso único), tokens criptografados em repouso
  (AES-GCM) com renovação automática, listar e vincular anúncios
  existentes um por vez, publicar/atualizar/pausar/reativar/encerrar,
  categoria sugerida e atributos obrigatórios dinâmicos, condição,
  marca/modelo, GTIN ou isenção, peso/medidas, tipo de anúncio e
  envio. Webhooks de pedidos, anúncios, perguntas e envios com
  idempotência: venda aprovada entra em Pedidos como Mercado Livre,
  baixa o estoque uma vez e gera aviso; cancelamento devolve uma vez.
  Estoque que zera pausa o anúncio; estoque que volta reativa só se a
  pausa foi por estoque (pausa manual nunca é desfeita sozinha).
- **OLX assistido**: preparar/copiar título e descrição, abrir a OLX
  oficial, guardar link/status/data de expiração,
  publicado/pausado/encerrado/vendido. Marcar vendido com quantidade
  baixa o estoque uma única vez (chave de idempotência), registra
  pedido e aviso e alerta para pausar/encerrar nos outros canais.
- **Regras**: só produto físico nesta etapa (digital bloqueado com
  explicação simples), estoque zero bloqueia anunciar, preço válido,
  foto pública obrigatória no Mercado Livre, preço separado por canal
  para absorver taxa/frete, status e erro de cada canal sempre
  visíveis.
- **Sem credencial, sem fingimento**: se faltarem as variáveis do
  Mercado Livre no servidor, a tela mostra “ligação pendente” e o
  caminho para ligar; nada aparece como conectado/publicado sem estar.

## Telas

| Computador | Celular |
|---|---|
| ![Popup Mercado Livre](docs/imagens/02-popup-mercado-livre-desktop.png) | ![Guia no celular](docs/imagens/05-guia-anuncios-celular.png) |
| ![Popup OLX assistido](docs/imagens/03-popup-olx-desktop.png) | ![Popup no celular](docs/imagens/06-popup-celular.png) |

![Vendido, baixa, pedido e aviso](docs/imagens/04-vendido-baixa-pedido-aviso.png)

Todas as imagens são **telas de demonstração** fiéis ao layout real,
com dados fictícios e marcações numeradas — porque o painel de
produção exige login e nenhum anúncio real foi publicado para a
documentação. O tutorial explica cada número.

## Documentação

- [Tutorial visual passo a passo](docs/TUTORIAL-VISUAL.md) — ensina a
  usar, com telas numeradas, computador e celular.
- [Documentação completa da integração](docs/13-ANUNCIOS-MERCADO-LIVRE-E-OLX.md)
  — problema, regras, arquitetura, dados, segurança, testes, limites.
- [Instalação e configuração](docs/INSTALACAO-E-CONFIGURACAO.md) —
  como ligar no seu painel, variáveis, OAuth e webhooks.
- [Arquitetura e regras](docs/ARQUITETURA-E-REGRAS.md)
- [Segurança, operação e troubleshooting](docs/SEGURANCA-OPERACAO-TROUBLESHOOTING.md)
- PDFs em [`docs/pdf/`](docs/pdf/) com as imagens embutidas.

## Código

```text
src/
  anuncios-admin.js                  interface da guia (popup por canal)
  functions/
    _anuncios.js                     núcleo: OAuth, tokens, OLX, ML, webhooks
    api/anuncios.js                  API do painel + callback OAuth
    api/mercadolivre-webhook.js      notificações do Mercado Livre
schema/schema.sql                    tabelas próprias da integração
tests/anuncios.test.mjs              testes com banco e API simulados
.env.example                         só nomes de variáveis, sem valores
```

O núcleo espera um painel com tabelas `products`, `orders` e
`support_messages` (avisos) e um banco SQLite/D1 compatível com
`prepare/bind/first/all/run`. A autenticação do painel é reaproveitada:
a API de anúncios exige a mesma sessão do painel, exceto o callback
OAuth, protegido por state de uso único + PKCE.

## Testes

```bash
node tests/anuncios.test.mjs
# TODOS OS TESTES PASSARAM
```

Cobertura: validações (digital, estoque zero, título, foto, categoria),
payload do Mercado Livre, criptografia de token, OAuth simulado,
publicação simulada (validate → criar → descrição), OLX vendido sem
duplicar, webhook de venda paga sem duplicar, cancelamento devolvendo
uma vez e sincronização de estoque pausando/reativando.

## Segurança em uma frase

Segredos só em variáveis do servidor; tokens criptografados em
repouso; nenhuma senha, código ou chave em código, documentação ou
print; webhook não confia no corpo da notificação — busca o recurso
na API oficial com o token do vendedor antes de mexer em estoque.

## Licença

Sem licença aberta por enquanto: o código está público para leitura e
portfólio. Para reutilizar comercialmente, fale com o autor.
