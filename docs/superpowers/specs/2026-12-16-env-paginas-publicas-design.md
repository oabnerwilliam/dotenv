# Páginas públicas: sobre, privacidade e termos

Design de uma mudança pequena. **Estado:** aprovado em 2026-12-16.

## Por quê

O formulário do Google (app OAuth de produção) pede os links da política de privacidade e dos termos. A verificação de marca pede ainda uma página inicial aberta, sem login, que explique o app e tenha link para a política ([página inicial](https://support.google.com/cloud/answer/13807376), [política](https://support.google.com/cloud/answer/13806988), [verificação de marca](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)).

## Objetivos

- `/sobre`, `/privacidade` e `/termos` abrem sem login, por link direto, e também para quem está logado (sem redirecionar).
- O texto da política diz o que o app faz de verdade.
- A tela de login tem link para a política e os termos.

## Fora de escopo

- Landing page de divulgação. O `/` não muda e continua livre para ela.
- Botão de excluir conta. A exclusão é por e-mail, feita à mão.
- Aviso de cookies: o app não tem cookie de propaganda nem medição de acesso.

## Abordagens

| Abordagem | A favor | Contra |
|---|---|---|
| **Telas do app, em React (escolhida)** | Mesmo visual, tokens e testes | O texto só aparece com JavaScript |
| HTML puro em `apps/web/public` | Qualquer robô lê | Estilo duplicado, fora do Tailwind; contato mais difícil de inserir |
| Hospedar fora (Google Sites etc.) | Sem código | O Google exige um domínio verificável |

Escolha do usuário. Se a verificação do Google recusar por não ler o texto, converte-se para HTML puro.

## Desenho

- Três rotas sem guarda, carregadas sob demanda, com a moldura `AuthLayout` e links entre si.
- **Responsável e contato** (nome e e-mail) entram por variáveis de build do front. Nunca no repositório, que é público. Precisam chegar ao `compose.yml`, ao workflow de Build e ao `.env.example`. Sem elas, o build de produção falha com mensagem clara; em desenvolvimento aparece um valor fictício.
- **Política**, com os dados conferidos no código:
  - do Google: nome, e-mail e foto (só `openid`, e-mail e perfil);
  - do uso: equipes, projetos, ambientes, reservas, bloqueios, histórico, convites, pedidos de entrada e nomes de Dev e QA, digitados ou lidos das plataformas;
  - do login: IP e navegador, registrados pelo serviço de autenticação; a sessão fica no armazenamento do navegador;
  - das conexões: tokens do GitHub e do Jira, cifrados, usados só para ler repositórios e tarefas;
  - quem vê: os membros da mesma equipe; uma equipe marcada como visível aparece na busca pelo nome;
  - terceiros: Google (login), o provedor do servidor e o de armazenamento do backup; sem venda, publicidade ou treino de IA;
  - proteção e prazo: HTTPS, backup cifrado, que guarda cópias por até 9 semanas;
  - direitos (LGPD): acesso, correção e exclusão, por e-mail, com resposta em até 15 dias.
- **Exclusão:** o histórico aponta para a pessoa, então a conta é **anonimizada** (nome, e-mail e foto apagados; o login removido) e as entradas do histórico ficam sem identificação. Um guia em `docs/operacao/` traz o passo a passo, para a promessa ser cumprível.
- **Termos:** serviço gratuito, oferecido como está, sem garantia de disponibilidade, que pode mudar ou encerrar; uso lícito; lei brasileira.

## Decisões do responsável pelo plano

Ajustáveis na leitura: a anonimização em vez de apagar o histórico, o prazo de 15 dias, a lei brasileira nos termos e o build que falha sem o contato.

## Passos do usuário

- Escolher o nome e o e-mail que ficarão públicos e colocá-los no `.env` da VPS e nos segredos do GitHub.
- Depois do deploy: preencher os três links no Google (Branding), com o domínio em "Domínios autorizados".
- Se quiser nome e logo na tela de login do Google: verificar o domínio no Search Console e pedir a verificação de marca.

## Limite

O texto não é revisão jurídica.
