# 04 — Preparar a VPS e primeiro deploy

**Estado:** a planejar · **Branch:** `chore/f3-04-vps-e-primeiro-deploy` · **Depende de:** 03 e dos passos do usuário (domínio e VPS) · **Spec:** infra em VPS, "Restrições" e "Desenho" item 8 · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história. **É a primeira história que toca a produção real:** vale a regra "parar e perguntar" do `CLAUDE.md` (DNS, firewall, segredos e Google de produção são do usuário).

Como dono do app, quero o app no ar na minha VPS, com domínio e HTTPS, para convidar colegas.

## Direção

- **Passos do usuário, antes de começar:** contratar a VPS (4 GB ou mais). O domínio já existe e o cliente OAuth do Google foi criado no teste da 03 (2026-12-12), com o endereço que vale para a produção; falta publicar o app em Audience, porque em "Testing" só entram os usuários de teste.
- **DNS:** os três endereços apontados para a VPS (`seudominio.example`, `api.` e `auth.`).
- **Endurecimento da VPS:** usuário sem root, SSH só por chave, firewall liberando só 22, 80 e 443, atualizações automáticas de segurança.
- **Segredos:** `.env` de produção na VPS, fora do git, com `CONNECTION_ENCRYPTION_KEY` guardada com os demais segredos (perdê-la inutiliza as conexões), `OWNER_EMAIL`, a chave de assinatura ES256 e a chave de serviço do login (um JWT com validade: anotar a data e como trocar; ADR 0009) e `PUBLIC_API_URL` com `https`.
- **Primeiro deploy** com o compose da 03 (a imagem pode ser construída na VPS no começo; a 05 muda isso), e o **Google em produção** (redirect `https://auth.seudominio.example/auth/v1/callback`).
- **Anti-objetivos:** banco exposto na internet, segredo em imagem, no git ou em `VITE_*`, e produção com `AUTH_TEST_MODE=true`.
- **Roteiro de fumaça** no ar, com duas contas: login, convite, reserva, bloqueio e histórico.

## A ver no planejamento

- Que verificações provam o endurecimento: portas abertas vistas de fora, a chave pública sem ler tabelas, cadastro por e-mail desativado, CORS recusando outra origem, link direto para qualquer rota funcionando no front.
- Vindo da 03, não conferido no teste com o usuário: quem está logado continua logado depois de um `down` e `up` e de recriar o `auth` com o app aberto; uma segunda conta convidada entra e a troca entre as duas funciona.
- URLs de retorno no login: testar se outros caminhos e subdomínios são recusados (risco da antiga 12).
- Conferir no ar que o login por e-mail e senha está desligado (a 01 provou como): ligado, uma conta criada antes com o e-mail de outra pessoa pode fazer a API recusar o login dela.
- Conferir que `SUPABASE_URL` e a chave são do GoTrue certo: apontada para outro, a API vê as contas antigas como inexistentes e passa a religar membros (ADR 0004).
- Guia de religação de membro (história 15 da fase 1): se a conta antiga ainda existe no GoTrue, a saída é excluí-la de vez, depois de confirmar quem controla o e-mail.
- Conferir, num banco recém-criado, que uma tabela nova em `public` não recebe `GRANT` automático (lembrança da antiga 12).
- O board busca a cada 30 s por aba: conferir o limite de 300 requisições por minuto por IP com a equipe atrás do mesmo endereço, já com o `trust proxy` da 02.
- Conferir na VPS que o IP contado é o do cliente, e não o da rede do Docker (a 02 provou a regra; o caminho real só existe no ar).
- Conferência no navegador e nos celulares (retorno de foco no Safari, leitor de tela, zoom de 200%) e o resto da lista de acessibilidade herdada da antiga 12: decidir o que entra e o que vira pendência.
- **Webhooks** do GitHub e do gerenciador de tarefas (pendência da história 07 da fase 2): com a URL pública existindo, decidir se viram uma história desta fase ou da seguinte.
- Da revisão da 03, não verificado em Linux:
  - Com registro AAAA no DNS e a rede do compose sem IPv6, o Docker entrega os clientes IPv6 pelo proxy interno, todos com o IP do gateway: o limite do login e o da API virariam um só para todos. Ligar IPv6 na rede ou não publicar AAAA, e conferir o IP que chega.
  - Com `umask 077` no clone, o `Caddyfile` fica ilegível para o Caddy (root sem `DAC_OVERRIDE`) e o `01-auth.sql` para o Postgres, que deixaria o banco sem o papel do login. Conferir as permissões antes do primeiro `up`.
  - O `chaves.mjs servico` troca o dono do `.env` pelo de quem o roda: com `sudo`, o usuário do deploy deixa de lê-lo. Rodar como ele.
