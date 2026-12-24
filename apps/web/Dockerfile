# Imagem do front: os arquivos estáticos e um Caddy pequeno. O contexto é a raiz do repositório:
#   docker build -f apps/web/Dockerfile -t env-web \
#     --build-arg VITE_API_URL=https://api.seudominio.example \
#     --build-arg VITE_SUPABASE_URL=https://auth.seudominio.example \
#     --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=... \
#     --build-arg VITE_CONTATO_NOME=... --build-arg VITE_CONTATO_EMAIL=... .
# Os `VITE_*` entram no JavaScript e na CSP: trocar o domínio exige reconstruir. Nenhum é segredo,
# e segredo nenhum pode entrar aqui.

FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# Os pacotes baixados ficam num cache do Docker: uma queda de rede no meio não recomeça do zero.
ENV npm_config_store_dir=/pnpm/store npm_config_fetch_retries=5
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --filter @env/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG VITE_API_URL
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_CONTATO_NOME
ARG VITE_CONTATO_EMAIL
# Antes do build: sem um deles, para aqui com a mensagem clara.
RUN mkdir /out && node apps/web/docker/csp.mjs /out/csp.caddy
RUN pnpm --filter @env/web... build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS web
COPY apps/web/docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /out/csp.caddy /etc/caddy/csp.caddy
COPY --from=build /repo/apps/web/dist /srv
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
# Sem certificado nem estado para guardar.
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --start-interval=2s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
