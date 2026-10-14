ALTER TYPE "FundraisingPaymentProvider" ADD VALUE IF NOT EXISTS 'payhero';

ALTER TABLE "ContributionOrder"
  ADD COLUMN IF NOT EXISTS "payheroReference" TEXT,
  ADD COLUMN IF NOT EXISTS "payheroMerchantReference" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "ContributionOrder_payheroReference_key"
  ON "ContributionOrder"("payheroReference");
CREATE UNIQUE INDEX IF NOT EXISTS "ContributionOrder_payheroMerchantReference_key"
  ON "ContributionOrder"("payheroMerchantReference");
