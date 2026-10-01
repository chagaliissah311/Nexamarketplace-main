ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "beneficiaryId" TEXT;

CREATE INDEX IF NOT EXISTS "Campaign_beneficiaryId_status_idx"
ON "Campaign"("beneficiaryId", "status");

ALTER TABLE "Campaign"
ADD CONSTRAINT "Campaign_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;