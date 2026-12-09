-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "tickets_claim_until" TIMESTAMPTZ(3),
ADD COLUMN     "tickets_error" TEXT,
ADD COLUMN     "tickets_tried_at" TIMESTAMPTZ(3);
