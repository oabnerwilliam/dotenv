# Imagens da API. O contexto é a raiz do repositório:
#   docker build -f apps/api/Dockerfile -t env-api .
#   docker build -f apps/api/Dockerfile --target migrate -t env-migrate .
# Nenhum segredo entra aqui: tudo vem por variável de ambiente na hora de rodar.

FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# Os pacotes baixados ficam num cache do Docker: uma queda de rede no meio não recomeça do zero.
ENV npm_config_store_dir=/pnpm/store npm_config_fetch_retries=5
RUN corepack enable
WORKDIR /repo
# Primeiro só os manifestos: enquanto eles não mudam, o Docker reaproveita a instalação.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --filter @env/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @env/api run generate && pnpm --filter @env/api... build
# Separa o que a API precisa para rodar: o `dist` e as dependências de produção.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter @env/api deploy --prod --legacy /out
# O CLI do Prisma entra junto, como dependência par opcional: sai aqui.
RUN node apps/api/docker/prune.mjs /out

# Job de uma vez só: aplica as migrações e encerra. É a única imagem com o CLI do Prisma.
FROM build AS migrate
WORKDIR /repo/apps/api
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# A API. É o último estágio para ser o alvo padrão.
FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
COPY apps/api/docker/healthcheck.mjs ./
USER node
EXPOSE 3333
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --start-interval=2s --retries=3 \
  CMD ["node", "healthcheck.mjs"]
CMD ["node", "dist/main.js"]
