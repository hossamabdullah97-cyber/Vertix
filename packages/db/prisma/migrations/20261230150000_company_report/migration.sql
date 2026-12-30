-- What the company report asks for: why a deal was lost, and what an occasion cost.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "lostReason" TEXT;
ALTER TABLE "occasions" ADD COLUMN IF NOT EXISTS "cost" INTEGER;
ALTER TABLE "pipeline_stages" ADD COLUMN IF NOT EXISTS "isLost" BOOLEAN NOT NULL DEFAULT false;
-- The stock stage, and one renamed plainly, are known by name this once.
UPDATE "pipeline_stages" SET "isLost" = true WHERE NOT "isWon" AND ("name" ILIKE '%lost%' OR "name" LIKE '%خسار%' OR "name" LIKE '%خاسر%');
