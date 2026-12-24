-- Staying in touch with a lead: a few messages, days apart.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "mailOffAt" TIMESTAMP(3);

CREATE TABLE "follow_ups" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'ar',
    "steps" JSONB NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "nextAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ON',
    "reason" TEXT,
    "notifiedStep" INTEGER NOT NULL DEFAULT -1,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "follow_ups_leadId_key" ON "follow_ups"("leadId");
CREATE INDEX "follow_ups_orgId_idx" ON "follow_ups"("orgId");
CREATE INDEX "follow_ups_userId_idx" ON "follow_ups"("userId");
CREATE INDEX "follow_ups_status_nextAt_idx" ON "follow_ups"("status", "nextAt");

ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
