DROP INDEX IF EXISTS "Order_payheroReference_key";
DROP INDEX IF EXISTS "Order_payheroMerchantReference_key";

CREATE INDEX IF NOT EXISTS "Order_payheroReference_idx"
  ON "Order"("payheroReference");
CREATE INDEX IF NOT EXISTS "Order_payheroMerchantReference_idx"
  ON "Order"("payheroMerchantReference");
