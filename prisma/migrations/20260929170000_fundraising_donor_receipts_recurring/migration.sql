-- Store monthly donor plans and link each attempted charge to its plan.
CREATE TYPE "RecurringDonationStatus" AS ENUM ('active', 'paused', 'cancelled');

CREATE TABLE "RecurringDonation" (
    "id" TEXT NOT NULL,
    "donorId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "phoneEncrypted" TEXT NOT NULL,
    "coverFees" BOOLEAN NOT NULL DEFAULT false,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "showInLeaderboard" BOOLEAN NOT NULL DEFAULT false,
    "status" "RecurringDonationStatus" NOT NULL DEFAULT 'active',
    "frequency" TEXT NOT NULL DEFAULT 'monthly',
    "nextChargeAt" TIMESTAMP(3) NOT NULL,
    "reminderSentAt" TIMESTAMP(3),
    "pendingDonationId" TEXT,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastFailureAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RecurringDonation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Donation" ADD COLUMN "recurringDonationId" TEXT;
ALTER TABLE "Donation" ADD COLUMN "receiptEmailedAt" TIMESTAMP(3);

CREATE INDEX "RecurringDonation_status_nextChargeAt_idx" ON "RecurringDonation"("status", "nextChargeAt");
CREATE INDEX "RecurringDonation_donorId_status_createdAt_idx" ON "RecurringDonation"("donorId", "status", "createdAt");
CREATE INDEX "RecurringDonation_campaignId_status_idx" ON "RecurringDonation"("campaignId", "status");
CREATE INDEX "RecurringDonation_pendingDonationId_idx" ON "RecurringDonation"("pendingDonationId");
CREATE INDEX "Donation_recurringDonationId_createdAt_idx" ON "Donation"("recurringDonationId", "createdAt");

ALTER TABLE "RecurringDonation" ADD CONSTRAINT "RecurringDonation_donorId_fkey"
FOREIGN KEY ("donorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecurringDonation" ADD CONSTRAINT "RecurringDonation_campaignId_fkey"
FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_recurringDonationId_fkey"
FOREIGN KEY ("recurringDonationId") REFERENCES "RecurringDonation"("id") ON DELETE SET NULL ON UPDATE CASCADE;