-- Add contribution/education portal tables
-- This migration should be applied after confirming database connectivity

CREATE TABLE IF NOT EXISTS "ContributorProfile" (
  "id"            TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"        TEXT      NOT NULL UNIQUE,
  "role"          TEXT      NOT NULL,
  "institution"   TEXT,
  "department"    TEXT,
  "studentId"     TEXT,
  "staffId"       TEXT,
  "verified"      BOOLEAN   NOT NULL DEFAULT false,
  "verifiedAt"    TIMESTAMP,
  "verifiedBy"    TEXT,
  "commissionRate" DECIMAL  NOT NULL DEFAULT 0.50,
  "totalEarnings" DECIMAL   NOT NULL DEFAULT 0.00,
  "totalDownloads" INTEGER   NOT NULL DEFAULT 0,
  "createdAt"     TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt"     TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributorApplication" (
  "id"               TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"           TEXT      NOT NULL UNIQUE,
  "role"             TEXT      NOT NULL,
  "institution"      TEXT,
  "department"       TEXT,
  "studentId"        TEXT,
  "staffId"          TEXT,
  "idNumber"         TEXT,
  "idDocument"       TEXT,
  "status"           TEXT      NOT NULL DEFAULT 'PENDING',
  "reviewedBy"       TEXT,
  "reviewedAt"       TIMESTAMP,
  "rejectionReason"  TEXT,
  "createdAt"        TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt"        TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "Contribution" (
  "id"               TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "contributorId"    TEXT      NOT NULL,
  "title"            TEXT      NOT NULL,
  "description"      TEXT,
  "courseCode"       TEXT,
  "courseName"       TEXT,
  "institution"      TEXT,
  "semester"         TEXT,
  "year"             TEXT,
  "fileName"         TEXT      NOT NULL,
  "fileSize"         INTEGER,
  "fileUrl"          TEXT      NOT NULL,
  "fileId"           TEXT,
  "watermarkPdfUrl"  TEXT,
  "watermarkFileId"  TEXT,
  "price"            DECIMAL   NOT NULL DEFAULT 0.00,
  "isFree"           BOOLEAN   NOT NULL DEFAULT false,
  "status"           TEXT      NOT NULL DEFAULT 'PENDING',
  "rejectionReason"  TEXT,
  "downloads"        INTEGER   NOT NULL DEFAULT 0,
  "revenue"          DECIMAL   NOT NULL DEFAULT 0.00,
  "currentVersion"   INTEGER   NOT NULL DEFAULT 1,
  "isArchived"       BOOLEAN   NOT NULL DEFAULT false,
  "createdAt"        TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt"        TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributionVersion" (
  "id"             TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "contributionId" TEXT      NOT NULL,
  "version"        INTEGER   NOT NULL,
  "fileName"       TEXT      NOT NULL,
  "fileSize"       INTEGER,
  "fileUrl"        TEXT      NOT NULL,
  "fileId"         TEXT,
  "changelog"      TEXT,
  "createdAt"      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributionDownload" (
  "id"                 TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "contributionId"     TEXT      NOT NULL,
  "userId"             TEXT,
  "ipHash"             TEXT,
  "userAgent"          TEXT,
  "amountPaid"         DECIMAL   NOT NULL DEFAULT 0.00,
  "contributorEarning" DECIMAL   NOT NULL DEFAULT 0.00,
  "paymentMethod"      TEXT,
  "orderId"            TEXT,
  "createdAt"          TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributionOrder" (
  "id"                TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "contributionId"    TEXT      NOT NULL,
  "userId"            TEXT      NOT NULL,
  "amount"            DECIMAL   NOT NULL,
  "contributorEarning" DECIMAL   NOT NULL,
  "platformFee"       DECIMAL   NOT NULL DEFAULT 0.00,
  "paymentMethod"     TEXT      NOT NULL,
  "checkoutRequestId" TEXT,
  "mpesaReceipt"      TEXT,
  "isPaid"            BOOLEAN   NOT NULL DEFAULT false,
  "createdAt"         TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt"         TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributorPayout" (
  "id"           TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"       TEXT      NOT NULL,
  "amount"       DECIMAL   NOT NULL,
  "fee"          DECIMAL   NOT NULL DEFAULT 0.00,
  "netAmount"    DECIMAL   NOT NULL,
  "mpesaReceipt" TEXT,
  "status"       TEXT      NOT NULL DEFAULT 'PENDING',
  "failureReason" TEXT,
  "createdAt"    TIMESTAMP NOT NULL DEFAULT now(),
  "completedAt"  TIMESTAMP,
  "updatedAt"    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ContributorReport" (
  "id"             TEXT      NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "contributionId" TEXT      NOT NULL,
  "reportedBy"     TEXT      NOT NULL,
  "reason"         TEXT      NOT NULL,
  "status"         TEXT      NOT NULL DEFAULT 'open',
  "resolvedAt"     TIMESTAMP,
  "createdAt"      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "ContributorProfile_userId_idx" ON "ContributorProfile"("userId");
CREATE INDEX IF NOT EXISTS "ContributorProfile_verified_idx" ON "ContributorProfile"("verified");
CREATE INDEX IF NOT EXISTS "ContributorApplication_userId_idx" ON "ContributorApplication"("userId");
CREATE INDEX IF NOT EXISTS "ContributorApplication_status_idx" ON "ContributorApplication"("status");
CREATE INDEX IF NOT EXISTS "Contribution_contributorId_idx" ON "Contribution"("contributorId");
CREATE INDEX IF NOT EXISTS "Contribution_status_idx" ON "Contribution"("status");
CREATE INDEX IF NOT EXISTS "Contribution_courseCode_idx" ON "Contribution"("courseCode");
CREATE INDEX IF NOT EXISTS "Contribution_createdAt_idx" ON "Contribution"("createdAt");
CREATE INDEX IF NOT EXISTS "ContributionVersion_contributionId_idx" ON "ContributionVersion"("contributionId");
CREATE INDEX IF NOT EXISTS "ContributionDownload_contributionId_idx" ON "ContributionDownload"("contributionId");
CREATE INDEX IF NOT EXISTS "ContributionDownload_userId_idx" ON "ContributionDownload"("userId");
CREATE INDEX IF NOT EXISTS "ContributionOrder_contributionId_idx" ON "ContributionOrder"("contributionId");
CREATE INDEX IF NOT EXISTS "ContributionOrder_userId_idx" ON "ContributionOrder"("userId");
CREATE INDEX IF NOT EXISTS "ContributorPayout_userId_idx" ON "ContributorPayout"("userId");
CREATE INDEX IF NOT EXISTS "ContributorPayout_status_idx" ON "ContributorPayout"("status");
CREATE INDEX IF NOT EXISTS "ContributorReport_contributionId_idx" ON "ContributorReport"("contributionId");
