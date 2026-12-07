-- CreateEnum
CREATE TYPE "reservation_end_reason" AS ENUM ('released', 'expired');

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "environment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,
    "end_reason" "reservation_end_reason",

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reservations_environment_id_created_at_idx" ON "reservations"("environment_id", "created_at");

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- No máximo uma reserva aberta por ambiente: a segunda tentativa viola o índice, e o banco decide
-- a corrida mesmo que o código erre.
CREATE UNIQUE INDEX "reservations_one_open_per_environment"
  ON "reservations"("environment_id") WHERE "ended_at" IS NULL;

-- RLS ligado e sem políticas: só a API, que conecta como dona das tabelas, lê e escreve.
ALTER TABLE "reservations" ENABLE ROW LEVEL SECURITY;
