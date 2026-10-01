ALTER TABLE "KycSubmission"
  ADD COLUMN "phoneManuallyVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "phoneManuallyVerifiedById" TEXT;

ALTER TABLE "KycSubmission"
  ADD CONSTRAINT "KycSubmission_phoneManuallyVerifiedById_fkey"
  FOREIGN KEY ("phoneManuallyVerifiedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;