ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "payheroMerchantReference" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Order_payheroMerchantReference_key"
  ON "Order"("payheroMerchantReference");
