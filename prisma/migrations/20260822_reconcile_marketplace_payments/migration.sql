ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'PESAPAL';

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "paymentPhone" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalTrackingId" TEXT,
  ADD COLUMN IF NOT EXISTS "pesapalMerchantReference" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentRedirectUrl" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Order_pesapalTrackingId_key"
  ON "Order" ("pesapalTrackingId")
  WHERE "pesapalTrackingId" IS NOT NULL;

DO $$ BEGIN
  CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Refund" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "reason" TEXT,
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Refund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE,
  CONSTRAINT "Refund_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "Refund_orderId_idx" ON "Refund" ("orderId");
CREATE INDEX IF NOT EXISTS "Refund_userId_idx" ON "Refund" ("userId");