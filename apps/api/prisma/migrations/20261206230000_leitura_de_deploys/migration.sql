-- AlterTable
ALTER TABLE "services" ADD COLUMN     "deploys_claim_until" TIMESTAMPTZ(3),
ADD COLUMN     "deploys_error" TEXT,
ADD COLUMN     "deploys_synced_at" TIMESTAMPTZ(3),
ADD COLUMN     "deploys_tried_at" TIMESTAMPTZ(3);
