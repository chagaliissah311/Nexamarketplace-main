CREATE TYPE "AmbassadorStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');
CREATE TYPE "AttributionSource" AS ENUM ('LINK', 'PROMO_CODE');
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'REVERSED');
CREATE TYPE "CommissionAdjustmentType" AS ENUM ('REDUCTION', 'REVERSAL', 'CLAWBACK');

ALTER TABLE "Order"
  ADD COLUMN "ambassadorId" TEXT,
  ADD COLUMN "referralCodeUsed" TEXT,
  ADD COLUMN "attributionSource" "AttributionSource",
  ADD COLUMN "commissionRateSnapshot" DECIMAL(5,2);

ALTER TABLE "Event"
  ADD COLUMN "ambassadorDiscountRate" DECIMAL(5,2) NOT NULL DEFAULT 0.00;

CREATE TABLE "Ambassador" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "referralCode" TEXT NOT NULL,
  "promoCode" TEXT,
  "status" "AmbassadorStatus" NOT NULL DEFAULT 'PENDING',
  "commissionRate" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Ambassador_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventAmbassador" (
  "id" TEXT NOT NULL,
  "ambassadorId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "status" "AmbassadorStatus" NOT NULL DEFAULT 'PENDING',
  "commissionRate" DECIMAL(5,2),
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "suspendedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventAmbassador_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Commission" (
  "id" TEXT NOT NULL,
  "ambassadorId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "ticketCount" INTEGER NOT NULL,
  "grossAmount" BIGINT NOT NULL,
  "commissionAmount" BIGINT NOT NULL,
  "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paidAt" TIMESTAMP(3),
  "paidReference" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommissionAdjustment" (
  "id" TEXT NOT NULL,
  "commissionId" TEXT NOT NULL,
  "refundId" TEXT,
  "type" "CommissionAdjustmentType" NOT NULL,
  "ticketCountDelta" INTEGER NOT NULL,
  "grossAmountDelta" BIGINT NOT NULL,
  "commissionAmountDelta" BIGINT NOT NULL,
  "reason" TEXT NOT NULL,
  "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommissionAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReferralClick" (
  "id" TEXT NOT NULL,
  "ambassadorId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "clickedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ipHash" TEXT NOT NULL,
  "userAgentHash" TEXT NOT NULL,
  CONSTRAINT "ReferralClick_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AmbassadorAuditLog" (
  "id" TEXT NOT NULL,
  "ambassadorId" TEXT NOT NULL,
  "eventId" TEXT,
  "commissionId" TEXT,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AmbassadorAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Ambassador_userId_key" ON "Ambassador"("userId");
CREATE UNIQUE INDEX "Ambassador_referralCode_key" ON "Ambassador"("referralCode");
CREATE UNIQUE INDEX "Ambassador_promoCode_key" ON "Ambassador"("promoCode");
CREATE INDEX "Ambassador_status_createdAt_idx" ON "Ambassador"("status", "createdAt");

CREATE UNIQUE INDEX "EventAmbassador_ambassadorId_eventId_key" ON "EventAmbassador"("ambassadorId", "eventId");
CREATE INDEX "EventAmbassador_ambassadorId_status_idx" ON "EventAmbassador"("ambassadorId", "status");
CREATE INDEX "EventAmbassador_eventId_status_idx" ON "EventAmbassador"("eventId", "status");

CREATE UNIQUE INDEX "Commission_orderId_key" ON "Commission"("orderId");
CREATE INDEX "Commission_ambassadorId_status_idx" ON "Commission"("ambassadorId", "status");
CREATE INDEX "Commission_eventId_status_idx" ON "Commission"("eventId", "status");
CREATE INDEX "Commission_status_createdAt_idx" ON "Commission"("status", "createdAt");

CREATE UNIQUE INDEX "CommissionAdjustment_refundId_key" ON "CommissionAdjustment"("refundId");
CREATE INDEX "CommissionAdjustment_commissionId_createdAt_idx" ON "CommissionAdjustment"("commissionId", "createdAt");

CREATE INDEX "ReferralClick_ambassadorId_clickedAt_idx" ON "ReferralClick"("ambassadorId", "clickedAt");
CREATE INDEX "ReferralClick_eventId_clickedAt_idx" ON "ReferralClick"("eventId", "clickedAt");

CREATE INDEX "AmbassadorAuditLog_ambassadorId_createdAt_idx" ON "AmbassadorAuditLog"("ambassadorId", "createdAt");
CREATE INDEX "AmbassadorAuditLog_eventId_createdAt_idx" ON "AmbassadorAuditLog"("eventId", "createdAt");
CREATE INDEX "AmbassadorAuditLog_commissionId_createdAt_idx" ON "AmbassadorAuditLog"("commissionId", "createdAt");

CREATE INDEX "Order_ambassadorId_idx" ON "Order"("ambassadorId");

ALTER TABLE "Ambassador"
  ADD CONSTRAINT "Ambassador_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventAmbassador"
  ADD CONSTRAINT "EventAmbassador_ambassadorId_fkey"
  FOREIGN KEY ("ambassadorId") REFERENCES "Ambassador"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "EventAmbassador_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Commission"
  ADD CONSTRAINT "Commission_ambassadorId_fkey"
  FOREIGN KEY ("ambassadorId") REFERENCES "Ambassador"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Commission_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Commission_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CommissionAdjustment"
  ADD CONSTRAINT "CommissionAdjustment_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "Commission"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "CommissionAdjustment_refundId_fkey"
  FOREIGN KEY ("refundId") REFERENCES "Refund"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ReferralClick"
  ADD CONSTRAINT "ReferralClick_ambassadorId_fkey"
  FOREIGN KEY ("ambassadorId") REFERENCES "Ambassador"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ReferralClick_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AmbassadorAuditLog"
  ADD CONSTRAINT "AmbassadorAuditLog_ambassadorId_fkey"
  FOREIGN KEY ("ambassadorId") REFERENCES "Ambassador"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AmbassadorAuditLog_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "AmbassadorAuditLog_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "Commission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_ambassadorId_fkey"
  FOREIGN KEY ("ambassadorId") REFERENCES "Ambassador"("id") ON DELETE SET NULL ON UPDATE CASCADE;
