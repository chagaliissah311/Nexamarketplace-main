ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'NEXAPAY';

ALTER TABLE "Order" ADD COLUMN "nexaPayReference" TEXT;

CREATE INDEX "Order_nexaPayReference_idx" ON "Order"("nexaPayReference");
