-- Fase 2, história 25: a dispensa do aviso de deploy em ambiente reservado ("Foi engano").

-- AlterEnum
ALTER TYPE "event_type" ADD VALUE 'deploy_notice_dismissed';

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN "deploy_notice_dismissed_at" TIMESTAMPTZ(3);
