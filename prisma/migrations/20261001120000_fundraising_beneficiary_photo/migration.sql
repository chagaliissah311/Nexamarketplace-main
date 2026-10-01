-- Public, consented beneficiary photos are separate from private KYC documents.
ALTER TABLE "Campaign" ADD COLUMN "beneficiaryPhotoUrl" TEXT;
