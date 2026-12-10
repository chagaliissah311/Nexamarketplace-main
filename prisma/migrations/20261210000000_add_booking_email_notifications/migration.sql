CREATE TABLE IF NOT EXISTS "BookingEmailNotification" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "bookingType" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerMessageId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingEmailNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BookingEmailNotification_key_key"
ON "BookingEmailNotification"("key");

CREATE INDEX IF NOT EXISTS "BookingEmailNotification_bookingType_bookingId_audience_idx"
ON "BookingEmailNotification"("bookingType", "bookingId", "audience");

CREATE INDEX IF NOT EXISTS "BookingEmailNotification_status_updatedAt_idx"
ON "BookingEmailNotification"("status", "updatedAt");
