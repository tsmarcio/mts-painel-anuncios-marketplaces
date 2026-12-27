# Segurança, operação e troubleshooting

## Segurança

- Segredos só em variáveis do servidor; tokens criptografados em
  repouso (AES-GCM); states de OAuth de uso único; push da Shopee
  com assinatura HMAC conferida; webhook nunca confia só no corpo —
  busca o recurso na API oficial.
- Endpoints da guia exigem a mesma sessão do painel; callbacks de
  OAuth se protegem com state (e PKCE no Mercado Livre).
- Nada de senha/código/chave em chat, repositório ou documentação.
  Varredura antes de publicar material público.
- Sem scraping/automação escondida; sem criar conta, aceitar termo
  ou assinar plano pelo lojista.

## Operação do dia a dia

1. Enviar no produto, escolha um e-commerce no popup pequeno, Enviar, copie tudo mastigado, abra o site,
   cole/confira/envie lá.
2. Guarde link/status no popup depois de anunciar.
3. Vendeu? Marque vendido com a quantidade: baixa uma vez, pedido
   com origem do canal e aviso.
4. Zerou o estoque? Pause/encerre manualmente nos outros canais —
   sem interligação, o painel avisa em vez de fingir sincronizar.

## Problemas comuns

- **Enviar não abre nada:** nenhuma caixinha marcada — escolha um
  e-commerce naquele produto.
- **Link recusado ao guardar publicado:** o link precisa ser do
  domínio daquele canal; cole o link do anúncio, não da busca.
- **Título recusado:** cada canal tem limite próprio; encurte o
  título do anúncio (o nome do produto na loja não muda).
- **Usado bloqueado:** varejistas aprovados são só de novos; usado
  vai para OLX, Facebook ou Enjoei.
- **Automático pendente:** é opcional; o assistido continua
  funcionando sem ligar conta.
