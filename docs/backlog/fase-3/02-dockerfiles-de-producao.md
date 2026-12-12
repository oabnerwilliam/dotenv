# 02 — Dockerfiles de produção e `trust proxy`

**Estado:** a planejar · **Branch:** `chore/f3-02-dockerfiles-de-producao` · **Depende de:** 01 (o login decide se algo muda nas variáveis) · **Spec:** infra em VPS, "Desenho" itens 5 e 6 · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero imagens de produção enxutas e seguras da API e do front, e a API identificando o IP real do cliente atrás de um proxy, para o compose (03) rodar o que vai para a VPS sem remendo.

## Direção

Retoma os Dockerfiles do PR #25 ("para brincar"), já na `main`. Problemas conhecidos hoje:

- `EXPOSE 3000` com `PORT` padrão 3333.
- Imagens de um estágio só, com devDependencies.
- Front servido por `vite preview`.
- Nenhum passo de migração.
- Sem usuário sem privilégio e sem `HEALTHCHECK`.

A meta, da spec: **multi-estágio**, só dependências de produção na imagem final, usuário sem privilégio, `EXPOSE` e `PORT` coerentes, `HEALTHCHECK`, e o front como arquivos estáticos (servidos pelo Caddy, ou numa imagem própria), não mais `vite preview`.

**`trust proxy`:** hoje o `main.ts` e o `app.setup.ts` não configuram isso; sem ela, todo mundo parece vir do IP do proxy e o limite de requisições por IP (`RATE_LIMIT_PER_MINUTE`) vira um limite global. Conferir o IP real do cliente atrás do Caddy, com teste.

## A ver no planejamento

- `NODE_ENV=production` na imagem: a API já se recusa a subir com `AUTH_TEST_MODE=true` fora de `test`; conferir o que mais muda em produção (a antiga 12 propunha recusar também `WEB_ORIGIN` sem `https`).
- Como o `TRUST_PROXY` é configurado (número de saltos, padrão 0, para ignorar `X-Forwarded-For` sem proxy confiável) e o teste do limite de requisições com e sem cabeçalho.
- `PUBLIC_API_URL` obrigatória em produção, com `https`, e a validação de `?` e `#` (pendência da história 05 da fase 2, hoje em [`pendencias.md`](../pendencias.md)): mover para cá o que for desta história.
- Onde roda a migração (`prisma migrate deploy`): na imagem da API, numa imagem de migração à parte ou só no compose (03). O Prisma 7 precisa do CLI e do `prisma.config.ts` na imagem que migra.
- Cabeçalhos de segurança e CSP no front servido (antiga 12): aqui ou no Caddyfile da 03? Lembrar das fontes servidas pelo próprio app e do `<style>` injetado pelo `Dialog` e `Select` do Radix, que `style-src 'self'` bloqueia.
- `VITE_*` entram no build do front: documentar que trocar o domínio exige reconstruir a imagem.
- Dividir o JavaScript por rota (o pacote chegou a 896 kB) e dar prazo às requisições do front: pendências da antiga 12; decidir se entram aqui ou ficam registradas.
