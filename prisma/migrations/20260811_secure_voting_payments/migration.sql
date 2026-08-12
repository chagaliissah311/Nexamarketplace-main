-- Protect vote settlement from replayed receipts/callbacks and retain blocked-vote audits.

ALTER TABLE "Vote" ADD COLUMN IF NOT EXISTS "paymentExpiresAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Vote_paymentExpiresAt_idx" ON "Vote"("paymentExpiresAt");

-- Fail safely if historical data must be reconciled before enforcing payment identity.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Vote" WHERE "checkoutRequestId" IS NOT NULL
    GROUP BY "checkoutRequestId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot secure Vote.checkoutRequestId: duplicate values require reconciliation';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Vote" WHERE "paymentRef" IS NOT NULL
    GROUP BY "paymentRef" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot secure Vote.paymentRef: duplicate values require reconciliation';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Vote_checkoutRequestId_key" ON "Vote"("checkoutRequestId");
CREATE UNIQUE INDEX IF NOT EXISTS "Vote_paymentRef_key" ON "Vote"("paymentRef");

ALTER TABLE "VoteAuditLog" DROP CONSTRAINT IF EXISTS "VoteAuditLog_voteId_fkey";
ALTER TABLE "VoteAuditLog" ALTER COLUMN "voteId" DROP NOT NULL;
ALTER TABLE "VoteAuditLog"
  ADD CONSTRAINT "VoteAuditLog_voteId_fkey"
  FOREIGN KEY ("voteId") REFERENCES "Vote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
