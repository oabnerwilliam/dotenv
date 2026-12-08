-- AlterTable
ALTER TABLE "environment_services" ADD COLUMN     "detected_branch" TEXT,
ADD COLUMN     "detected_commit" TEXT,
ADD COLUMN     "detected_deployed_at" TIMESTAMPTZ(3),
ADD COLUMN     "detected_origin" "origin";
