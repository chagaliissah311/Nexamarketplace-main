ALTER TABLE "OrderItem" ADD COLUMN "ticketTierId" TEXT, ADD COLUMN "attendeeData" JSONB;
ALTER TABLE "Order" ADD COLUMN "marketingSource" TEXT, ADD COLUMN "marketingMedium" TEXT, ADD COLUMN "marketingCampaign" TEXT;
CREATE INDEX "Order_marketingCampaign_idx" ON "Order"("marketingCampaign");
ALTER TABLE "Coupon" ADD COLUMN "storeId" TEXT, ADD COLUMN "eventId" TEXT;
CREATE INDEX "Coupon_storeId_idx" ON "Coupon"("storeId");
CREATE INDEX "Coupon_eventId_idx" ON "Coupon"("eventId");
ALTER TABLE "Event"
  ADD COLUMN "category" TEXT,
  ADD COLUMN "heroImage" TEXT,
  ADD COLUMN "promoVideoUrl" TEXT,
  ADD COLUMN "performers" JSONB,
  ADD COLUMN "organizerName" TEXT,
  ADD COLUMN "organizerVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ageRestriction" TEXT,
  ADD COLUMN "accessibility" TEXT,
  ADD COLUMN "venueRules" TEXT,
  ADD COLUMN "venueInstructions" TEXT,
  ADD COLUMN "supportEmail" TEXT,
  ADD COLUMN "latitude" DECIMAL(10,7),
  ADD COLUMN "longitude" DECIMAL(10,7),
  ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EventTicketTier" ADD COLUMN "benefits" JSONB, ADD COLUMN "saleStartsAt" TIMESTAMP(3), ADD COLUMN "saleEndsAt" TIMESTAMP(3);
ALTER TABLE "Ticket" ADD COLUMN "attendeeName" TEXT, ADD COLUMN "attendeeEmail" TEXT, ADD COLUMN "customerLocation" TEXT, ADD COLUMN "transferredFromUserId" TEXT, ADD COLUMN "transferredAt" TIMESTAMP(3), ADD COLUMN "resentAt" TIMESTAMP(3);

CREATE TABLE "SavedEvent" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "eventId" TEXT NOT NULL, "reminderAt" TIMESTAMP(3), "reminderSentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SavedEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SavedEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SavedEvent_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SavedEvent_userId_eventId_key" ON "SavedEvent"("userId", "eventId");
CREATE INDEX "SavedEvent_eventId_idx" ON "SavedEvent"("eventId");
CREATE INDEX "SavedEvent_reminderAt_reminderSentAt_idx" ON "SavedEvent"("reminderAt", "reminderSentAt");

CREATE TABLE "OrganizerFollow" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "storeId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizerFollow_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizerFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OrganizerFollow_userId_storeId_key" ON "OrganizerFollow"("userId", "storeId");
CREATE INDEX "OrganizerFollow_storeId_idx" ON "OrganizerFollow"("storeId");

CREATE TABLE "EventCampaign" (
  "id" TEXT NOT NULL, "eventId" TEXT NOT NULL, "name" TEXT NOT NULL, "source" TEXT NOT NULL,
  "medium" TEXT NOT NULL, "campaign" TEXT NOT NULL, "promoCode" TEXT, "clicks" INTEGER NOT NULL DEFAULT 0,
  "conversions" INTEGER NOT NULL DEFAULT 0, "revenue" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "scheduledAt" TIMESTAMP(3), "status" TEXT NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "EventCampaign_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventCampaign_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EventCampaign_eventId_campaign_key" ON "EventCampaign"("eventId", "campaign");
CREATE INDEX "EventCampaign_eventId_idx" ON "EventCampaign"("eventId");
CREATE INDEX "EventCampaign_status_idx" ON "EventCampaign"("status");

CREATE TABLE "EventAuditLog" (
  "id" TEXT NOT NULL, "eventId" TEXT NOT NULL, "ticketId" TEXT, "actorId" TEXT, "action" TEXT NOT NULL,
  "details" JSONB, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventAuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventAuditLog_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventAuditLog_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "EventAuditLog_eventId_createdAt_idx" ON "EventAuditLog"("eventId", "createdAt");
CREATE INDEX "EventAuditLog_ticketId_idx" ON "EventAuditLog"("ticketId");
