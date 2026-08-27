CREATE TABLE "VerificationAudit" (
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
CREATE INDEX "VerificationAudit_verificationId_createdAt_idx" ON "VerificationAudit"("verificationId", "createdAt");
CREATE INDEX "VerificationAudit_actorId_createdAt_idx" ON "VerificationAudit"("actorId", "createdAt");
