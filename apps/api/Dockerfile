FROM node:22-alpine

WORKDIR /app

RUN corepack enable

# Copia configurações da raiz
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tsconfig.base.json ./

# Copia somente a API e pacotes compartilhados
COPY apps/api ./apps/api
COPY packages/shared ./packages/shared

RUN pnpm install --frozen-lockfile

# Gera o client do Prisma a partir do schema.prisma
RUN pnpm --filter @env/api run generate

# Compila a API e, antes dela, o pacote shared
RUN pnpm --filter @env/api... build

EXPOSE 3000

CMD ["node", "apps/api/dist/main.js"]