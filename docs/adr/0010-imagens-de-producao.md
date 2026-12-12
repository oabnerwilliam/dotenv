# ADR 0010 — Imagens de produção: front próprio, CSP com nonce e migração à parte

**Estado:** aceita (fase 3, história 02) · **Data:** 2026-12-12 · **Spec:** [infra em VPS](../superpowers/specs/2026-12-01-infra-vps-design.md)

## Contexto

Os Dockerfiles que existiam eram de um estágio, rodavam como root, levavam as dependências de desenvolvimento e serviam o front por `vite preview`. O front não enviava Content-Security-Policy, e os componentes do Radix criam `<style>` em tempo de execução, que uma política estrita bloqueia.

## Decisões

1. **O front é uma imagem própria:** os arquivos estáticos e um Caddy pequeno, na porta 8080, só em http. O Caddy da borda (história 03) apenas repassa. Assim o site é testável e versionado sozinho, e atualizá-lo não reinicia o proxy.
2. **CSP com nonce por carregamento.** O Caddy da imagem troca um marcador do `index.html` por um valor novo a cada pedido e o repete no cabeçalho; o app entrega esse valor ao Radix. A política fica `style-src 'self' 'nonce-…'`, sem `unsafe-inline`. Os endereços de `connect-src` são gerados no build, dos mesmos `VITE_*` que entram no JavaScript.
3. **A migração é uma imagem à parte** (alvo `migrate` do Dockerfile da API), que roda uma vez e encerra. A imagem da API não leva o CLI do Prisma.

## Alternativas descartadas

- Arquivos dentro do Caddy da borda (cada mudança no site reiniciaria o proxy) e contêiner que só copia os arquivos para um volume (versão e rollback confusos).
- `style-src 'unsafe-inline'`: mais simples, mas aceita qualquer estilo injetado na página.
- CLI do Prisma na imagem da API, com outro comando para migrar.

## Consequências

- Trocar o domínio exige **reconstruir** a imagem do front.
- O `index.html` não pode ser guardado em cache (`Cache-Control: no-store`); os arquivos de `/assets`, que têm o hash no nome, são guardados para sempre.
- Uma biblioteca nova que crie `<style>` ou use `eval` quebra no app publicado e não no `pnpm dev`: quem pega isso é o `pnpm smoke:images` (job `images` do CI).
- O `@prisma/client` declara o `prisma` como dependência par opcional, e o pnpm o instala junto. `apps/api/docker/prune.mjs` tira da imagem o que não é alcançável pelas dependências de produção.
