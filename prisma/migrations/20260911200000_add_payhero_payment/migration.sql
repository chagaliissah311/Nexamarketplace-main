ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'PAYHERO';

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "payheroReference" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "payheroCallbackProcessedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Order_payheroReference_key" ON "Order"("payheroReference");
