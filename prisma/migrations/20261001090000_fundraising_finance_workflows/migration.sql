-- Additive only. Existing fundraising tables and historical migrations are preserved.
CREATE TABLE "FundraisingTransfer" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('payout', 'refund')),
  "payoutId" TEXT UNIQUE REFERENCES "Payout"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "donationId" TEXT UNIQUE REFERENCES "Donation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amountCents" BIGINT NOT NULL CHECK ("amountCents" > 0),
  "reservedCents" BIGINT NOT NULL CHECK ("reservedCents" >= 0),
  "paymentProvider" "FundraisingPaymentProvider" NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'processing', 'succeeded', 'failed')),
  "recipientEncrypted" TEXT,
  "providerConversationId" TEXT UNIQUE,
  "providerReceipt" TEXT,
  "failureCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CHECK (("kind" = 'payout' AND "payoutId" IS NOT NULL AND "donationId" IS NULL)
    OR ("kind" = 'refund' AND "donationId" IS NOT NULL AND "payoutId" IS NULL))
);
CREATE UNIQUE INDEX "FundraisingTransfer_paymentProvider_providerReceipt_key" ON "FundraisingTransfer"("paymentProvider", "providerReceipt");
CREATE INDEX "FundraisingTransfer_status_createdAt_idx" ON "FundraisingTransfer"("status", "createdAt");
CREATE TABLE "FundraisingDispute" (
  "id" TEXT PRIMARY KEY,
  "donationId" TEXT NOT NULL UNIQUE REFERENCES "Donation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "openedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'refund_pending', 'refunded', 'rejected', 'cancelled')),
  "resolutionNote" TEXT,
  "resolvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3)
);
CREATE INDEX "FundraisingDispute_status_createdAt_idx" ON "FundraisingDispute"("status", "createdAt");
