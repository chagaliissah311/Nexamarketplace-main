CREATE TABLE "FanComment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FanComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "FanComment_targetType_targetId_createdAt_idx" ON "FanComment"("targetType", "targetId", "createdAt");
CREATE INDEX "FanComment_userId_createdAt_idx" ON "FanComment"("userId", "createdAt");
ALTER TABLE "FanComment" ADD CONSTRAINT "FanComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
