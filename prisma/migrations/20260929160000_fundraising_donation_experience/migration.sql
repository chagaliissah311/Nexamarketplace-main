-- Persist fee quotes, fee coverage, donor messages, and leaderboard consent.
ALTER TABLE "Donation"
  ADD COLUMN IF NOT EXISTS "chargeAmountCents" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "platformFeeCents" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "providerFeeCents" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "beneficiaryAmountCents" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "donorMessage" VARCHAR(280),
  ADD COLUMN IF NOT EXISTS "coverFees" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "showInLeaderboard" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Donation"
SET "chargeAmountCents" = "amountCents",
    "beneficiaryAmountCents" = "amountCents"
WHERE "chargeAmountCents" = 0;