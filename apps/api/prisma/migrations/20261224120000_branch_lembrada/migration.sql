-- Fase 2, história 28 (ADR 0017): a última branch fora da base que um deploy colocou em cada
-- serviço do ambiente. A liberação pelo PR a confere depois de a base ser reimplantada. A tabela
-- já tem RLS ligado.

-- AlterTable
ALTER TABLE "environment_services" ADD COLUMN "feature_branch" TEXT;

-- Quem está agora numa feature vinda de deploy, em uso ou reservado, já é lembrado: sem isso, o
-- próximo deploy da base o esqueceria.
UPDATE "environment_services" AS es
SET "feature_branch" = es."branch"
FROM "environments" AS e, "services" AS s
WHERE es."environment_id" = e."id"
  AND es."service_id" = s."id"
  AND e."archived_at" IS NULL
  AND (
    e."usage" = 'in_use'
    OR EXISTS (
      SELECT 1 FROM "reservations" AS r
      WHERE r."environment_id" = e."id" AND r."ended_at" IS NULL
    )
  )
  AND es."branch" IS NOT NULL
  AND es."branch" <> s."base_branch"
  AND es."branch_origin" <> 'manual';
