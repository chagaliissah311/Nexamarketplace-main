-- Add Pesapal as a supported order payment provider.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'PESAPAL';

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "pesapalTrackingId" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalMerchantReference" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentRedirectUrl" TEXT;

CREATE INDEX IF NOT EXISTS "Order_pesapalTrackingId_idx"
  ON "Order" ("pesapalTrackingId");
