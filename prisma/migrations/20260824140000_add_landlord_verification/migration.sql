CREATE TABLE "LandlordVerification" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "nationalIdFrontUrl" TEXT NOT NULL,
    "nationalIdBackUrl" TEXT NOT NULL,
    "propertyPhotoUrl" TEXT NOT NULL,
    "ownershipDocumentUrl" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandlordVerification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LandlordVerification_storeId_key" ON "LandlordVerification"("storeId");
CREATE INDEX "LandlordVerification_status_idx" ON "LandlordVerification"("status");

ALTER TABLE "LandlordVerification"
ADD CONSTRAINT "LandlordVerification_storeId_fkey"
FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
