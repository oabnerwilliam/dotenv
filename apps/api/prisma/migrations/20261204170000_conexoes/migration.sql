-- Conexões da equipe com plataformas de código e de tarefas (fase 2, história 02).

-- CreateEnum
CREATE TYPE "connection_kind" AS ENUM ('code', 'tracker');

-- CreateEnum
CREATE TYPE "connection_state" AS ENUM ('unchecked', 'ok', 'invalid_credential', 'no_access', 'rate_limited');

-- CreateEnum
CREATE TYPE "credential_type" AS ENUM ('token');

-- CreateTable
CREATE TABLE "connections" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "kind" "connection_kind" NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT,
    "credential_type" "credential_type" NOT NULL DEFAULT 'token',
    "credential_cipher" TEXT NOT NULL,
    "state" "connection_state" NOT NULL DEFAULT 'unchecked',
    "last_checked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "connections_team_id_idx" ON "connections"("team_id");

-- AddForeignKey
ALTER TABLE "connections" ADD CONSTRAINT "connections_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Nome único na equipe sem diferenciar maiúsculas (o Prisma não declara índice em expressão).
CREATE UNIQUE INDEX "connections_team_id_lower_name_key" ON "connections"("team_id", lower("name"));

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "connections" ENABLE ROW LEVEL SECURITY;
