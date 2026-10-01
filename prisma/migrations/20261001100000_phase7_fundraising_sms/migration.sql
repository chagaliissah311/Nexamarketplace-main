ALTER TABLE "Donation"
  ADD COLUMN "donorPhoneEncrypted" TEXT,
  ADD COLUMN "smsConsent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "campaignUpdatesConsent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "smsConfirmationSentAt" TIMESTAMP(3);