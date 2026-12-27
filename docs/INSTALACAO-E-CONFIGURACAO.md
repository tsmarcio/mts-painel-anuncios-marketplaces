# Instalação e configuração

## Caminho principal (assistido, sem interligação)

Não precisa de nenhuma credencial de marketplace: a guia Anúncios
funciona com o banco da loja, prepara tudo mastigado e abre a página
oficial de anunciar/seller center de cada canal. O lojista precisa
apenas das contas dele nos canais que exigem aprovação (CNPJ/NF-e na
maioria dos varejistas), criadas por ele nos sites oficiais.

## Variáveis do servidor

Copie os nomes de `.env.example` para as variáveis do seu servidor
(Cloudflare Pages: Settings > Environment variables, marcando como
secret). Nunca commite valores reais.

- `PUBLIC_SITE_URL` — domínio público da loja (fotos públicas e
  redirects do modo automático).
- `MARKETPLACE_TOKEN_KEY` — recomendada para criptografar tokens do
  modo automático.
- Opcional, automático Mercado Livre: `ML_CLIENT_ID`,
  `ML_CLIENT_SECRET`, `ML_REDIRECT_URI`.
- Opcional, automático Shopee: `SHOPEE_PARTNER_ID`,
  `SHOPEE_PARTNER_KEY`, `SHOPEE_REDIRECT_URI`.
- Opcional, automático Amazon: `AMAZON_LWA_CLIENT_ID`,
  `AMAZON_LWA_CLIENT_SECRET`, `AMAZON_REFRESH_TOKEN`,
  `AMAZON_SELLER_ID`, `AMAZON_MARKETPLACE_ID`.
- Opcional, e-mail de venda: `RESEND_API_KEY`,
  `MARKETPLACE_EMAIL_TO`, `MARKETPLACE_EMAIL_FROM`.

## URLs para cadastrar (só no modo automático opcional)

- Mercado Livre redirect: `<PUBLIC_SITE_URL>/api/anuncios?acao=ml-callback`
- Mercado Livre webhook: `<PUBLIC_SITE_URL>/api/mercadolivre-webhook`
- Shopee redirect: `<PUBLIC_SITE_URL>/api/anuncios?acao=shopee-callback`
- Shopee push: `<PUBLIC_SITE_URL>/api/marketplace-webhook?canal=shopee`
- Amazon: pedidos por reconciliação no botão Conferir pedidos.

## Testes

```bash
npm test
```
