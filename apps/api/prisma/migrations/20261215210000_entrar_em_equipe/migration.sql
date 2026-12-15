-- Fase 4, história 01c: a pessoa aceita ou recusa os convites e pede para entrar em equipes.

-- AlterEnum
-- O convite recusado pela pessoa convidada. Não é usado nesta migração (o Postgres não deixa usar
-- o valor novo na mesma transação em que ele nasce).
ALTER TYPE "invite_status" ADD VALUE 'declined';

-- CreateEnum
CREATE TYPE "join_request_status" AS ENUM ('pending', 'approved', 'rejected', 'canceled');

-- CreateTable
CREATE TABLE "join_requests" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "join_request_status" NOT NULL DEFAULT 'pending',
    "decided_by_id" UUID,
    "role" "role",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "join_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "join_requests_team_id_status_idx" ON "join_requests"("team_id", "status");

-- CreateIndex
CREATE INDEX "join_requests_user_id_team_id_created_at_idx" ON "join_requests"("user_id", "team_id", "created_at");

-- CreateIndex
CREATE INDEX "invites_email_status_idx" ON "invites"("email", "status");

-- AddForeignKey
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Daqui para baixo, escrito à mão (o Prisma não gera).

-- Um só pedido pendente por pessoa, em qualquer equipe: a corrida entre dois pedidos é decidida
-- pelo banco. Cancelados, recusados e aprovados não contam.
CREATE UNIQUE INDEX "join_requests_user_id_pending_key" ON "join_requests" ("user_id")
  WHERE "status" = 'pending';

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "join_requests" ENABLE ROW LEVEL SECURITY;
