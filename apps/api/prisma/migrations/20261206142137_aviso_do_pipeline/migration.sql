-- CreateTable
CREATE TABLE "ingest_tokens" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3),

    CONSTRAINT "ingest_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deploy_observations" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "environment_id" UUID,
    "service_id" UUID,
    "environment_name" TEXT NOT NULL,
    "service_name" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "commit" TEXT,
    "deployed_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "origin" NOT NULL DEFAULT 'pipeline',
    "dedupe_key" TEXT NOT NULL,

    CONSTRAINT "deploy_observations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ingest_tokens_project_id_key" ON "ingest_tokens"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "ingest_tokens_token_hash_key" ON "ingest_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "deploy_observations_dedupe_key_key" ON "deploy_observations"("dedupe_key");

-- CreateIndex
CREATE INDEX "deploy_observations_project_id_received_at_id_idx" ON "deploy_observations"("project_id", "received_at", "id");

-- AddForeignKey
ALTER TABLE "ingest_tokens" ADD CONSTRAINT "ingest_tokens_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingest_tokens" ADD CONSTRAINT "ingest_tokens_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deploy_observations" ADD CONSTRAINT "deploy_observations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deploy_observations" ADD CONSTRAINT "deploy_observations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deploy_observations" ADD CONSTRAINT "deploy_observations_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deploy_observations" ADD CONSTRAINT "deploy_observations_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "ingest_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "deploy_observations" ENABLE ROW LEVEL SECURITY;
