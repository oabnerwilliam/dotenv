# 12 — Publicação

**Estado:** substituída pela hospedagem em VPS com Docker ([spec](../../superpowers/specs/2026-12-01-infra-vps-design.md)), a [fase 3](../fase-3/README.md), em execução desde 2026-12-12. Não será feita como está abaixo; o texto fica só para consulta. A fase 1 foi dada por concluída em 2026-12-09 sem esta história.

**Estado original:** a fazer · **Depende de:** 04, 11, 15, 16 e 21 · **Spec:** §11

Como dono do app, quero a fase 1 no ar para convidar colegas.

## Decisões em aberto (resolver antes de começar)
- Hospedagem da API (Render foi sugerido).
- Confirmar o Cloudflare Pages para o front, verificando a recomendação atual da Cloudflare.
- Conferir termos e limites dos planos para uso no trabalho.
- Confirmar com a empresa o uso do app.

## Critérios de aceite
- [ ] Projeto Supabase na nuvem com migrações aplicadas, RLS conferido e Google configurado.
- [ ] Front e API publicados com HTTPS; deploy a partir da `main`.
- [ ] CORS aceita só o domínio do front.
- [ ] Segredos só nos provedores.
- [ ] O front envia CSP e cabeçalhos de segurança; a API identifica o IP real atrás do proxy; a Data API do Supabase está desligada.
- [ ] Link direto para qualquer rota funciona no front publicado.
- [ ] `docs/operacao/publicacao.md` com passos, variáveis, backup e como voltar versão.
- [ ] Roteiro de fumaça no ambiente publicado: login, convite, reserva, bloqueio e histórico.

## Fora de escopo
Domínio próprio, monitoramento avançado.

## Riscos vindos da revisão da 03 (conferir na publicação)
- URLs de retorno: o Auth local aceita qualquer porta e caminho em `localhost`. Testar na nuvem se outros caminhos e subdomínios são recusados.
- Desligar o login por e-mail e senha: ligado, uma conta criada antes com o e-mail de outra pessoa pode fazer a API recusar o login dela.
- Limite de requisições: rota inexistente (404) e corpo recusado (400/413) não contam.

## Pendências das revisões (resolver antes de publicar)
- [ ] Dividir o JavaScript por rota: o `router.tsx` importa todas as páginas e o pacote chegou a 896 kB (PRs #9 a #11).
- [ ] Dar prazo às requisições do front (`lib/api.ts`), que hoje podem esperar sem fim (PR #3).
- [ ] Conferir retorno de foco no Safari, leitor de tela e zoom de 200% (PR #5).
- [ ] Passada de acessibilidade: foco que cai no `body`, `useRescueFocus` levando o foco ao título depois de clique em área vazia, foco no `body` depois de um "Tentar de novo" bem-sucedido na falha da conta (PR da história 13), falha ao arquivar levando o foco ao diálogo, área rolável sem foco com nomes longos em tela pequena e "Tentar de novo" ou consulta sem rede sem retorno visível (PRs #3, #9, #10 e #11).
- [ ] CSP: `Dialog` e `Select` do Radix injetam `<style>`, o que `style-src 'self'` bloqueia (PR #5; detalhe na história 02).
- [ ] Conferir, num banco recém-criado e na nuvem, que uma tabela nova em `public` não recebe `GRANT` automático. O teste da história 14 confere só a linha `auto_expose_new_tables = false` do `supabase/config.toml`, e um volume local antigo só muda com `supabase db reset`, que apaga os dados (revisão da história 14).
- [ ] Guia de operação, religação de membro (história 15, ADR 0004): se quem teve a conta recriada vê "sem permissão", a conta antiga ainda existe no Supabase. A saída é excluí-la de vez (a exclusão "soft delete" não religa), só depois de confirmar quem controla o e-mail, porque quem o controlar entra com o papel do membro. Quem saiu da equipe deve ser removido dela.
- [ ] Ao publicar, conferir que `SUPABASE_URL` e a chave são do projeto certo: apontada para outro projeto, a API vê todas as contas antigas como inexistentes e passa a religar membros (revisão da história 15).
- [ ] O board busca a cada 30 s por aba (e ao focar). Conferir o limite de 300 pedidos por minuto por IP com a equipe atrás do mesmo endereço, junto da configuração do proxy (revisão da história 07).

## Plano de implementação

**Não é história autônoma:** depende de decisões, contas e segredos do usuário. Só a Tarefa 1 pode rodar em segundo plano.

### Tarefa 1 — Preparação [back] (autônoma)
**Arquivos:** `apps/web/public/_redirects` (`/* /index.html 200`, conferir na documentação atual da Cloudflare), `apps/api/Dockerfile`, `.dockerignore`, `docs/operacao/publicacao.md`
- [ ] `docker build` da API funciona e o contêiner responde `/health` contra o banco local.
- [ ] Teste: com `NODE_ENV=production`, a API recusa `AUTH_TEST_MODE=true` e `WEB_ORIGIN` sem `https`.
- [ ] O build gera `_headers` com `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`; em `connect-src` a API e o Supabase; liberar só o necessário para fontes, estilos e avatares do Google), `X-Content-Type-Options`, `Referrer-Policy` e `Strict-Transport-Security`. Um e2e serve o build com esses cabeçalhos e falha em qualquer violação de CSP.
- [ ] `TRUST_PROXY` (padrão 0 saltos) configura o proxy; teste: o limite de requisições conta o IP do cliente e ignora `X-Forwarded-For` sem proxy confiável.
- [ ] Guia: variáveis de cada serviço, `prisma migrate deploy`, desativar login por e-mail e senha no Supabase, desligar a Data API, cadastrar as URLs de retorno, valor de `TRUST_PROXY`, conferir RLS, backup, voltar versão, e comparação atualizada das hospedagens para a API (preços, hibernação, termos) para o usuário escolher.
- [ ] Commit `chore: preparação para publicação`.

### Tarefa 2 — Contas e configuração (usuário, com o guia)
- [ ] Escolher a hospedagem da API; confirmar o uso com a empresa; criar o projeto Supabase, os serviços e as credenciais Google de produção; cadastrar os segredos nos provedores.

### Tarefa 3 — Publicar e verificar (sessão interativa)
- [ ] Aplicar as migrações; publicar API e web a partir da `main`.
- [ ] Verificar: a chave pública não lê tabelas; cadastro por e-mail desativado; CORS recusa outra origem; link direto funciona.
- [ ] Roteiro de fumaça com duas contas: login, convite, reserva, bloqueio, histórico.
- [ ] Commit `docs: registro da publicação`.
