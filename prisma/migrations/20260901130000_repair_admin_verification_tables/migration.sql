-- Repair production drift where the original migration history was recorded
-- but these two tables were not present in the public schema.
CREATE TABLE IF NOT EXISTS "LandlordVerification" (
  "id" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "nationalIdFrontUrl" TEXT NOT NULL,
  "nationalIdBackUrl" TEXT NOT NULL,
  "propertyPhotoUrl" TEXT NOT NULL,
  "ownershipDocumentUrl" TEXT NOT NULL,
  "landlordFullName" TEXT NOT NULL,
  "nationalIdNumber" TEXT NOT NULL,
  "propertyName" TEXT NOT NULL,
  "ownershipDetails" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LandlordVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LandlordVerification_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "LandlordVerification_storeId_key" ON "LandlordVerification"("storeId");
CREATE INDEX IF NOT EXISTS "LandlordVerification_status_idx" ON "LandlordVerification"("status");

CREATE TABLE IF NOT EXISTS "VerificationAudit" (
  "id" TEXT NOT NULL,
  "verificationId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "fromStatus" TEXT NOT NULL,
  "toStatus" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VerificationAudit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VerificationAudit_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "VerificationProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "VerificationAudit_verificationId_createdAt_idx" ON "VerificationAudit"("verificationId", "createdAt");
CREATE INDEX IF NOT EXISTS "VerificationAudit_actorId_createdAt_idx" ON "VerificationAudit"("actorId", "createdAt");
