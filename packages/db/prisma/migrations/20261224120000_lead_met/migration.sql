-- Where a contact was met, and their photo.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "metAt" TEXT;
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "photoUrl" TEXT;
