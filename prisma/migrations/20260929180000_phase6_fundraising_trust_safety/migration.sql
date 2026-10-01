-- Separate fundraising staff authorization from marketplace buyer/vendor roles.
CREATE TYPE "FundraisingAdminRole" AS ENUM ('super_admin', 'moderator', 'finance');
ALTER TYPE "CampaignStatus" ADD VALUE 'rejected';

CREATE TABLE "FundraisingAdminMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "FundraisingAdminRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FundraisingAdminMembership_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Campaign" ADD COLUMN "moderationNote" TEXT;
ALTER TABLE "KycSubmission"
  ADD COLUMN "idNumberEncrypted" TEXT,
  ADD COLUMN "idNumberLastFour" TEXT,
  ADD COLUMN "phoneNumberEncrypted" TEXT,
  ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "idDocumentStorageKey" TEXT,
  ADD COLUMN "selfieStorageKey" TEXT,
  ADD COLUMN "beneficiaryProofStorageKey" TEXT;

CREATE UNIQUE INDEX "FundraisingAdminMembership_userId_key" ON "FundraisingAdminMembership"("userId");
CREATE INDEX "FundraisingAdminMembership_role_isActive_idx" ON "FundraisingAdminMembership"("role", "isActive");

ALTER TABLE "FundraisingAdminMembership" ADD CONSTRAINT "FundraisingAdminMembership_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FundraisingAdminMembership" ADD CONSTRAINT "FundraisingAdminMembership_grantedById_fkey"
FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;