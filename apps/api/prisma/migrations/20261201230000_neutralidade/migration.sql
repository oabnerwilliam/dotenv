-- Neutralidade de ferramentas (fase 2, história 01): tira o nome de marca do modelo.
-- Só renomeia; nenhum dado se perde.

-- A origem passa a dizer o tipo da fonte. `github` vira `code`, `jira` vira `tracker`
-- e entra `pipeline` (ainda sem quem grave).
ALTER TYPE "origin" RENAME VALUE 'github' TO 'code';
ALTER TYPE "origin" RENAME VALUE 'jira' TO 'tracker';
ALTER TYPE "origin" ADD VALUE 'pipeline';

-- O nome do ambiente como o pipeline (ou a plataforma) o chama.
ALTER TABLE "environments" RENAME COLUMN "github_environment" TO "pipeline_environment";

-- O status do ticket, com o nome exato que a plataforma usa.
ALTER TABLE "environments" RENAME COLUMN "ticket_jira_status" TO "ticket_status";

-- O histórico guarda o nome do campo dentro do JSON de cada edição.
UPDATE "events"
SET "data" = replace("data"::text, '"ticketJiraStatus"', '"ticketStatus"')::jsonb
WHERE "data"::text LIKE '%"ticketJiraStatus"%';
