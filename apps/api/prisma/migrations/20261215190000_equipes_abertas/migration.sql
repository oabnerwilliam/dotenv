-- Fase 4, história 01b: qualquer pessoa pode criar a própria equipe, então o app deixa de ter
-- "uma equipe só". Sai a marca `singleton` e o índice único parcial que a impunha.
-- Explícito, antes de a coluna sair: o Prisma não conhece este índice e não o citaria.
DROP INDEX "teams_singleton_key";

-- AlterTable
-- `discoverable`: a equipe nasce oculta da busca (01c), inclusive a que já existe.
-- `created_by_id`: quem criou, para o limite por conta. Fica nulo na equipe que já existe, que
-- não conta no limite.
ALTER TABLE "teams" DROP COLUMN "singleton",
ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "discoverable" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "teams_created_by_id_idx" ON "teams"("created_by_id");

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
