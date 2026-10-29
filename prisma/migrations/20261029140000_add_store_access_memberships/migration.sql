CREATE TABLE "StoreAccess" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "grantedBy" TEXT NOT NULL,
    "revokedBy" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreAccess_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StoreAccess_userId_storeId_key" ON "StoreAccess"("userId", "storeId");
CREATE INDEX "StoreAccess_storeId_revokedAt_idx" ON "StoreAccess"("storeId", "revokedAt");
CREATE INDEX "StoreAccess_userId_revokedAt_idx" ON "StoreAccess"("userId", "revokedAt");

ALTER TABLE "StoreAccess"
    ADD CONSTRAINT "StoreAccess_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "StoreAccess_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
