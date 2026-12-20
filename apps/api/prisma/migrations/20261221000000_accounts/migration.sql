-- v3: accounts, ownership, import quota ledger, AI usage counters, retention.
-- Additive only. Existing repos keep owner_id NULL; the API never serves them and the purge removes them.

-- CreateEnum
CREATE TYPE "ImportOutcome" AS ENUM ('started', 'succeeded', 'failed');

-- AlterTable
ALTER TABLE "repos" ADD COLUMN "owner_id" TEXT,
ADD COLUMN "expires_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "github_id" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_events" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "outcome" "ImportOutcome" NOT NULL DEFAULT 'started',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_days" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "usage_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_github_id_key" ON "users"("github_id");

-- CreateIndex
CREATE INDEX "import_events_subject_created_at_idx" ON "import_events"("subject", "created_at");

-- CreateIndex
CREATE INDEX "usage_days_day_idx" ON "usage_days"("day");

-- CreateIndex
CREATE UNIQUE INDEX "usage_days_subject_day_key" ON "usage_days"("subject", "day");

-- CreateIndex
CREATE INDEX "repos_owner_id_idx" ON "repos"("owner_id");

-- CreateIndex
CREATE INDEX "repos_expires_at_idx" ON "repos"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "repos_owner_id_github_url_key" ON "repos"("owner_id", "github_url");

-- AddForeignKey
ALTER TABLE "repos" ADD CONSTRAINT "repos_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
