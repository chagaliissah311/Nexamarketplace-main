-- Migration: Add payment TTL and fraud detection fields
-- Date: 2026-06-19
-- Purpose: Phase 1 blocker - Payment timeout, amount verification

-- 1. Add payment timing fields to Order table
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentInitiatedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentExpiresAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "mpesaAmountMismatch" DECIMAL(10,2);

-- 2. Create index for TTL cleanup queries
CREATE INDEX IF NOT EXISTS "idx_Order_paymentExpiresAt" ON "Order"("paymentExpiresAt");

-- 3. Create index for fraud detection
CREATE INDEX IF NOT EXISTS "idx_Order_mpesaAmountMismatch" ON "Order"("mpesaAmountMismatch") WHERE "mpesaAmountMismatch" IS NOT NULL;

-- 4. Add REQUIRES_REVIEW and EXPIRED statuses (if they don't exist)
-- Note: Enum modification - may need to be done through ORM if using Postgres enums
-- The application code will handle these new status values
