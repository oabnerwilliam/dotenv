-- CreateEnum
CREATE TYPE "block_reason" AS ENUM ('db_migration', 'broken_deploy', 'infra', 'other');

-- CreateTable
CREATE TABLE "blocks" (
    "id" UUID NOT NULL,
    "environment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reason" "block_reason" NOT NULL,
    "description" TEXT NOT NULL,
    "forecast" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "blocks_environment_id_created_at_idx" ON "blocks"("environment_id", "created_at");

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- No máximo um bloqueio aberto por ambiente: o segundo viola o índice, e o banco decide a corrida
-- mesmo que o código erre.
CREATE UNIQUE INDEX "blocks_one_open_per_environment"
  ON "blocks"("environment_id") WHERE "ended_at" IS NULL;

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "blocks" ENABLE ROW LEVEL SECURITY;
