# Segurança, operação e troubleshooting

## Segurança

- Segredos só em variáveis do servidor (`ML_CLIENT_ID`,
  `ML_CLIENT_SECRET`, opcionalmente `MARKETPLACE_TOKEN_KEY`). Nada de
  senha, código ou chave em código, documentação, print ou chat.
- OAuth oficial com authorization code, PKCE S256 e state de uso
  único com expiração de 10 minutos. O retorno do OAuth nunca expõe
  código ou token na tela.
- Tokens criptografados em repouso (AES-GCM), com chave derivada de
  variável do servidor. Refresh token é de uso único: a renovação usa
  trava otimista no banco para chamadas simultâneas não se queimarem.
- A API da guia exige a mesma sessão do painel. A única exceção é o
  callback OAuth, protegido por state + PKCE.
- Webhook não confia no corpo da notificação: confere a aplicação
  quando configurada e busca o recurso na API oficial com o token do
  vendedor antes de mexer em estoque, pedido ou aviso.
- Sem credencial, a tela mostra “ligação pendente”. Nunca finja
  conectado/publicado.
- Repositório público separado do código de produção: aqui só a
  versão de referência generalizada, sem dados da loja, de clientes
  ou de pedidos. Varredura de segredos antes de publicar.

## Operação do dia a dia

1. Situação de cada canal no card do produto; erro em vermelho quando
   algo falha naquele canal.
2. Venda no Mercado Livre: conferir pedido e aviso; cuidar do envio
   no fluxo normal do canal.
3. Venda na OLX: marcar vendido com a quantidade no popup; se zerou,
   pausar/encerrar nos outros canais.
4. Anúncio da OLX perto de expirar: a data guardada aparece no card;
   renove na OLX e atualize link/data no popup.
5. Conta do Mercado Livre desligada ou expirada: a guia mostra o
   estado e o botão de religar; OLX e o restante do painel seguem.

## Troubleshooting

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| “Ligação pendente” no Mercado Livre | Conta ainda não autorizada ou variáveis ausentes | Cadastrar variáveis no servidor e clicar em Ligar conta; autorizar na página oficial |
| Erro de categoria/atributo ao publicar | Categoria exige campo que faltou | Abrir o popup, preencher os campos obrigatórios que apareceram e publicar de novo |
| “Foto precisa ser pública” | Produto fora da loja com foto só do painel | Deixar o produto aparecendo na loja ou usar foto com URL pública |
| Anúncio pausou sozinho | Estoque zerou e a sincronização pausou | Repor estoque: reativa sozinho se a pausa foi por estoque |
| Pausa manual não reativou | Pausa manual nunca é desfeita sozinha, por desenho | Reativar no popup do produto |
| Venda do Mercado Livre sem baixa | Pedido sem anúncio vinculado ao produto | Vincular o anúncio existente ao produto no popup; conferir o aviso gerado |
| OLX vendido clicado duas vezes | Repetição da mesma venda | Nada: a chave de idempotência impede a segunda baixa |
| Webhook repetido | A plataforma reenvia notificações | Nada: evento e trava do pedido impedem duplicar |

## Rollback

A integração entra em arquivos novos e alterações mínimas, com tabelas
aditivas. Voltar é republicar o commit anterior do painel: produtos,
pedidos, clientes e cupons não são tocados, e as tabelas da
integração podem ficar sem uso sem quebrar nada.
