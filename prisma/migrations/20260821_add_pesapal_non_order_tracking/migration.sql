ALTER TABLE "ContributionOrder"
  ADD COLUMN IF NOT EXISTS "mpesaPhone" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalTrackingId" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalMerchantReference" TEXT;

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "paymentPhone" TEXT;

ALTER TABLE "Vote"
  ADD COLUMN IF NOT EXISTS "pesapalTrackingId" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalMerchantReference" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "ContributionOrder_pesapalTrackingId_key"
  ON "ContributionOrder" ("pesapalTrackingId");

CREATE UNIQUE INDEX IF NOT EXISTS "Vote_pesapalTrackingId_key"
  ON "Vote" ("pesapalTrackingId");
