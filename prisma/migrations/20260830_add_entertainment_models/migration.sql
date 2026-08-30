-- Add entertainment and ticketing models
-- Adds Event, EventSession, EventTicketTier, Ticket, EventCheckIn, EventWaitlistEntry, and AccessGrant models
-- Note: EventStaff is already created in the marketplace_trust_foundation migration

CREATE TABLE "Event" (
  "id" TEXT NOT NULL,
  "productId" TEXT,
  "storeId" TEXT,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "venue" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "ticketingEnabled" BOOLEAN NOT NULL DEFAULT true,
  "allowWaitlist" BOOLEAN NOT NULL DEFAULT false,
  "allowCancellation" BOOLEAN NOT NULL DEFAULT true,
  "cancellationPolicy" TEXT,
  "refundPolicy" TEXT,
  "reminderEnabled" BOOLEAN NOT NULL DEFAULT true,
  "calendarIntegration" BOOLEAN NOT NULL DEFAULT true,
  "checkInMode" TEXT NOT NULL DEFAULT 'qr',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Event_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Event_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Event_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "EventSession" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3),
  "capacity" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "EventTicketTier" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "price" DECIMAL(10,2) NOT NULL,
  "capacity" INTEGER,
  "soldCount" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventTicketTier_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventTicketTier_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Ticket" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "tierId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "ticketCode" TEXT NOT NULL,
  "price" DECIMAL(10,2) NOT NULL,
  "seatLabel" TEXT,
  "qrCode" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Ticket_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Ticket_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "EventTicketTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Ticket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Ticket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "EventCheckIn" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "checkedInBy" TEXT,
  "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventCheckIn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventCheckIn_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventCheckIn_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "EventWaitlistEntry" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'WAITING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventWaitlistEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventWaitlistEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventWaitlistEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AccessGrant" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "entitlementType" TEXT NOT NULL,
  "grantKey" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "accessLimit" INTEGER NOT NULL DEFAULT 1,
  "unlockedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AccessGrant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AccessGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AccessGrant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Create indexes
CREATE UNIQUE INDEX "Event_productId_key" ON "Event"("productId");
CREATE UNIQUE INDEX "Event_slug_key" ON "Event"("slug");
CREATE INDEX "Event_storeId_idx" ON "Event"("storeId");
CREATE INDEX "Event_status_idx" ON "Event"("status");
CREATE INDEX "Event_startsAt_idx" ON "Event"("startsAt");

CREATE INDEX "EventSession_eventId_idx" ON "EventSession"("eventId");

CREATE INDEX "EventTicketTier_eventId_idx" ON "EventTicketTier"("eventId");
CREATE INDEX "EventTicketTier_isActive_idx" ON "EventTicketTier"("isActive");

CREATE UNIQUE INDEX "Ticket_ticketCode_key" ON "Ticket"("ticketCode");
CREATE INDEX "Ticket_eventId_idx" ON "Ticket"("eventId");
CREATE INDEX "Ticket_tierId_idx" ON "Ticket"("tierId");
CREATE INDEX "Ticket_orderId_idx" ON "Ticket"("orderId");
CREATE INDEX "Ticket_userId_idx" ON "Ticket"("userId");
CREATE INDEX "Ticket_status_idx" ON "Ticket"("status");

CREATE UNIQUE INDEX "EventCheckIn_ticketId_key" ON "EventCheckIn"("ticketId");
CREATE INDEX "EventCheckIn_eventId_idx" ON "EventCheckIn"("eventId");
CREATE INDEX "EventCheckIn_ticketId_idx" ON "EventCheckIn"("ticketId");

CREATE INDEX "EventWaitlistEntry_eventId_idx" ON "EventWaitlistEntry"("eventId");
CREATE INDEX "EventWaitlistEntry_userId_idx" ON "EventWaitlistEntry"("userId");
CREATE INDEX "EventWaitlistEntry_status_idx" ON "EventWaitlistEntry"("status");

CREATE UNIQUE INDEX "AccessGrant_grantKey_key" ON "AccessGrant"("grantKey");
CREATE INDEX "AccessGrant_userId_idx" ON "AccessGrant"("userId");
CREATE INDEX "AccessGrant_productId_idx" ON "AccessGrant"("productId");
CREATE INDEX "AccessGrant_expiresAt_idx" ON "AccessGrant"("expiresAt");

