-- Additive-only migration. It intentionally does not alter or remove the
-- richer production tables that predate the checked-in Prisma schema.

CREATE TABLE "DisputeEvidence" (
  "id" TEXT NOT NULL,
  "disputeId" TEXT NOT NULL,
  "submittedBy" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "url" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DisputeEvidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DisputeEvidence_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "DisputeTimeline" (
  "id" TEXT NOT NULL,
  "disputeId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DisputeTimeline_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DisputeTimeline_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "VerificationProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "profileType" TEXT NOT NULL,
  "identityStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
  "payoutVerified" BOOLEAN NOT NULL DEFAULT false,
  "verifiedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VerificationProfile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VerificationProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "EventStaff" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'SCANNER',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventStaff_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventStaff_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventStaff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ServiceBooking" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "buyerId" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'INQUIRY',
  "eventDate" TIMESTAMP(3),
  "durationMinutes" INTEGER,
  "location" TEXT,
  "requirements" TEXT,
  "quotedAmount" DECIMAL(10,2),
  "depositAmount" DECIMAL(10,2),
  "currency" TEXT NOT NULL DEFAULT 'KES',
  "cancellationPolicy" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceBooking_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceBooking_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ServiceBooking_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ServiceBooking_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ServiceBooking_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ServiceMilestone" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "dueAt" TIMESTAMP(3),
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ServiceMilestone_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceMilestone_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "ServiceBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "DisputeEvidence_disputeId_createdAt_idx" ON "DisputeEvidence"("disputeId", "createdAt");
CREATE INDEX "DisputeTimeline_disputeId_createdAt_idx" ON "DisputeTimeline"("disputeId", "createdAt");
CREATE UNIQUE INDEX "VerificationProfile_userId_key" ON "VerificationProfile"("userId");
CREATE INDEX "VerificationProfile_profileType_identityStatus_idx" ON "VerificationProfile"("profileType", "identityStatus");
CREATE UNIQUE INDEX "EventStaff_eventId_userId_key" ON "EventStaff"("eventId", "userId");
CREATE INDEX "EventStaff_userId_isActive_idx" ON "EventStaff"("userId", "isActive");
CREATE UNIQUE INDEX "ServiceBooking_idempotencyKey_key" ON "ServiceBooking"("idempotencyKey");
CREATE INDEX "ServiceBooking_buyerId_status_createdAt_idx" ON "ServiceBooking"("buyerId", "status", "createdAt");
CREATE INDEX "ServiceBooking_sellerId_status_eventDate_idx" ON "ServiceBooking"("sellerId", "status", "eventDate");
CREATE INDEX "ServiceBooking_productId_eventDate_idx" ON "ServiceBooking"("productId", "eventDate");
CREATE INDEX "ServiceMilestone_bookingId_status_idx" ON "ServiceMilestone"("bookingId", "status");
CREATE INDEX "SavedSearch_userId_createdAt_idx" ON "SavedSearch"("userId", "createdAt");
