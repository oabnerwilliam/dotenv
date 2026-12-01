FROM node:22-alpine

WORKDIR /app

RUN corepack enable

# Copia configurações da raiz
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tsconfig.base.json ./

# Copia somente o módulo web e pacotes compartilhados
COPY apps/web ./apps/web
COPY packages/shared ./packages/shared

RUN pnpm install --frozen-lockfile

ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

ARG VITE_SUPABASE_URL
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL

ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY

# Compila o react e, antes dela, o pacote shared
RUN pnpm --filter @env/web... build

EXPOSE 5173

CMD ["pnpm", "--filter", "@env/web", "run", "preview"]