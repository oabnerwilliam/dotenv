-- CreateEnum
CREATE TYPE "environment_type" AS ENUM ('internal', 'external', 'base');

-- CreateEnum
CREATE TYPE "environment_usage" AS ENUM ('free', 'in_use');

-- CreateEnum
CREATE TYPE "origin" AS ENUM ('manual', 'github', 'jira');

-- CreateEnum
CREATE TYPE "event_type" AS ENUM ('environment_created', 'environment_archived', 'edited', 'reserved', 'released', 'expired', 'blocked', 'unblocked');

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "repository" TEXT,
    "base_branch" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "environments" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "environment_type" NOT NULL,
    "github_environment" TEXT,
    "usage" "environment_usage" NOT NULL DEFAULT 'free',
    "usage_since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usage_origin" "origin" NOT NULL DEFAULT 'manual',
    "ticket_key" TEXT,
    "ticket_title" TEXT,
    "ticket_jira_status" TEXT,
    "ticket_origin" "origin" NOT NULL DEFAULT 'manual',
    "dev_name" TEXT,
    "dev_origin" "origin" NOT NULL DEFAULT 'manual',
    "qa_name" TEXT,
    "qa_origin" "origin" NOT NULL DEFAULT 'manual',
    "version" INTEGER NOT NULL DEFAULT 0,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "environments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "environment_services" (
    "environment_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "branch" TEXT,
    "deployed_at" TIMESTAMPTZ(3),
    "branch_origin" "origin" NOT NULL DEFAULT 'manual',

    CONSTRAINT "environment_services_pkey" PRIMARY KEY ("environment_id","service_id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "environment_id" UUID NOT NULL,
    "actor_id" UUID,
    "type" "event_type" NOT NULL,
    "data" JSONB NOT NULL,
    "origin" "origin" NOT NULL DEFAULT 'manual',
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "dedupe_key" TEXT,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "environment_services_service_id_idx" ON "environment_services"("service_id");

-- CreateIndex
CREATE UNIQUE INDEX "events_dedupe_key_key" ON "events"("dedupe_key");

-- CreateIndex
CREATE INDEX "events_project_id_occurred_at_id_idx" ON "events"("project_id", "occurred_at", "id");

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environments" ADD CONSTRAINT "environments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environment_services" ADD CONSTRAINT "environment_services_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environment_services" ADD CONSTRAINT "environment_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Daqui para baixo, escrito à mão (o Prisma não gera).

-- Nome de serviço único no projeto, sem diferenciar maiúsculas; o nome é guardado como digitado.
CREATE UNIQUE INDEX "services_project_id_lower_name_key" ON "services" ("project_id", lower("name"));

-- Nome e endereço únicos entre os ambientes ativos: arquivar libera os dois.
CREATE UNIQUE INDEX "environments_project_id_lower_name_active_key"
  ON "environments" ("project_id", lower("name")) WHERE "archived_at" IS NULL;
CREATE UNIQUE INDEX "environments_project_id_slug_active_key"
  ON "environments" ("project_id", "slug") WHERE "archived_at" IS NULL;

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "environments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "environment_services" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;
