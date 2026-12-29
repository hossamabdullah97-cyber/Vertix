-- The phones the app is on, what each platform's app is told, and how often its download link is opened.
ALTER TABLE "app_push_tokens" ADD COLUMN IF NOT EXISTS "sessionId" TEXT;

CREATE TABLE "app_installs" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "userId" TEXT,
    "sessionId" TEXT,
    "model" TEXT,
    "os" TEXT,
    "version" TEXT,
    "updateAt" TIMESTAMP(3),
    "lang" TEXT,
    "opens" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_installs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "app_installs_platform_lastSeenAt_idx" ON "app_installs"("platform", "lastSeenAt");
CREATE INDEX "app_installs_userId_idx" ON "app_installs"("userId");

ALTER TABLE "app_installs" ADD CONSTRAINT "app_installs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "app_controls" (
    "platform" TEXT NOT NULL,
    "minUpdateAt" TIMESTAMP(3),
    "maintenance" JSONB,
    "notice" JSONB,
    "off" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "link" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_controls_pkey" PRIMARY KEY ("platform")
);

CREATE TABLE "app_link_days" (
    "day" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "app_link_days_pkey" PRIMARY KEY ("day", "platform")
);
