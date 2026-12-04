-- Projeto escolhe as conexões da equipe e o serviço aponta para um repositório estruturado
-- (fase 2, história 03). Sem dados reais: o texto livre `repository` é descartado.

-- AlterTable
ALTER TABLE "projects" ADD COLUMN "code_connection_id" UUID,
ADD COLUMN "tracker_connection_id" UUID;

-- AlterTable
ALTER TABLE "services" DROP COLUMN "repository",
ADD COLUMN "repository_external_id" TEXT,
ADD COLUMN "repository_url" TEXT;

-- CreateIndex
CREATE INDEX "projects_code_connection_id_idx" ON "projects"("code_connection_id");

-- CreateIndex
CREATE INDEX "projects_tracker_connection_id_idx" ON "projects"("tracker_connection_id");

-- AddForeignKey: sem cascata, uma conexão em uso não pode ser removida.
ALTER TABLE "projects" ADD CONSTRAINT "projects_code_connection_id_fkey" FOREIGN KEY ("code_connection_id") REFERENCES "connections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_tracker_connection_id_fkey" FOREIGN KEY ("tracker_connection_id") REFERENCES "connections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
