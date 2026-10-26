ALTER TYPE "CommissionAdjustmentType" ADD VALUE 'RESTORATION';

ALTER TABLE "Refund"
  ADD COLUMN "ticketIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "providerReference" TEXT,
  ADD COLUMN "processedBy" TEXT,
  ADD COLUMN "processedAt" TIMESTAMP(3),
  ADD COLUMN "failureReason" TEXT;
