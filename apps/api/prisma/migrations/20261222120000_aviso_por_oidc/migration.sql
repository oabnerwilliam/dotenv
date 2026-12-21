-- Fase 4, história 02: repositórios que o admin autoriza a avisar o projeto pela identidade do job.

-- CreateTable
CREATE TABLE "ingest_repositories" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "external_id" TEXT,
    "owner_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3),

    CONSTRAINT "ingest_repositories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ingest_repositories_project_id_provider_external_id_idx" ON "ingest_repositories"("project_id", "provider", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "ingest_repositories_project_id_provider_name_key_key" ON "ingest_repositories"("project_id", "provider", "name_key");

-- AddForeignKey
ALTER TABLE "ingest_repositories" ADD CONSTRAINT "ingest_repositories_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingest_repositories" ADD CONSTRAINT "ingest_repositories_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "ingest_repositories" ENABLE ROW LEVEL SECURITY;
