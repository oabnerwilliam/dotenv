-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "release_on_status" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "release_statuses" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "release_on_merge" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tracker_project_key" TEXT,
ADD COLUMN     "release_tried_at" TIMESTAMPTZ(3),
ADD COLUMN     "release_claim_until" TIMESTAMPTZ(3);
