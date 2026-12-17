ALTER TABLE "Order"
  ADD COLUMN "eventContestantId" TEXT,
  ADD COLUMN "contestantReferralCodeUsed" TEXT;

CREATE TABLE "EventContestant" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "auditionApplicationId" TEXT,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "referralCode" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventContestant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventContestant_auditionApplicationId_key"
  ON "EventContestant"("auditionApplicationId");
CREATE UNIQUE INDEX "EventContestant_referralCode_key"
  ON "EventContestant"("referralCode");
CREATE INDEX "EventContestant_eventId_isActive_createdAt_idx"
  ON "EventContestant"("eventId", "isActive", "createdAt");
CREATE INDEX "EventContestant_email_idx"
  ON "EventContestant"("email");
CREATE INDEX "Order_eventContestantId_idx"
  ON "Order"("eventContestantId");

ALTER TABLE "EventContestant"
  ADD CONSTRAINT "EventContestant_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "EventContestant_auditionApplicationId_fkey"
  FOREIGN KEY ("auditionApplicationId") REFERENCES "AuditionApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_eventContestantId_fkey"
  FOREIGN KEY ("eventContestantId") REFERENCES "EventContestant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
