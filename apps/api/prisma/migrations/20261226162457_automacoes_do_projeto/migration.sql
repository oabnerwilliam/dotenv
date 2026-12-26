-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "auto_fill_ticket" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "auto_follow_assignee" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "auto_mark_in_use" BOOLEAN NOT NULL DEFAULT true;
