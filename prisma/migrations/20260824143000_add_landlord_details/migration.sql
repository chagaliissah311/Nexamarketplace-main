ALTER TABLE "LandlordVerification"
ADD COLUMN "landlordFullName" TEXT NOT NULL DEFAULT '',
ADD COLUMN "nationalIdNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN "propertyName" TEXT NOT NULL DEFAULT '',
ADD COLUMN "ownershipDetails" TEXT NOT NULL DEFAULT '';

ALTER TABLE "LandlordVerification"
ALTER COLUMN "landlordFullName" DROP DEFAULT,
ALTER COLUMN "nationalIdNumber" DROP DEFAULT,
ALTER COLUMN "propertyName" DROP DEFAULT,
ALTER COLUMN "ownershipDetails" DROP DEFAULT;
