CREATE TABLE IF NOT EXISTS "ServiceBooking" (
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

CREATE TABLE IF NOT EXISTS "ServiceMilestone" (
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

CREATE UNIQUE INDEX IF NOT EXISTS "ServiceBooking_idempotencyKey_key" ON "ServiceBooking"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "ServiceBooking_buyerId_status_createdAt_idx" ON "ServiceBooking"("buyerId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "ServiceBooking_sellerId_status_eventDate_idx" ON "ServiceBooking"("sellerId", "status", "eventDate");
CREATE INDEX IF NOT EXISTS "ServiceBooking_productId_eventDate_idx" ON "ServiceBooking"("productId", "eventDate");
CREATE INDEX IF NOT EXISTS "ServiceMilestone_bookingId_status_idx" ON "ServiceMilestone"("bookingId", "status");

ALTER TABLE "ServiceBooking"
  ADD COLUMN IF NOT EXISTS "depositAmount" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'KES';

CREATE TYPE "ServiceBookingPaymentType" AS ENUM ('DEPOSIT', 'BALANCE');
CREATE TYPE "ServiceBookingPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "ServiceBookingPayment" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "type" "ServiceBookingPaymentType" NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "status" "ServiceBookingPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "payheroReference" TEXT,
  "providerReceipt" TEXT,
  "providerPhone" TEXT,
  "initiatedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "callbackProcessedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceBookingPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceBookingPayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "ServiceBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ServiceBookingPayment_payheroReference_key" ON "ServiceBookingPayment"("payheroReference");
CREATE UNIQUE INDEX "ServiceBookingPayment_bookingId_type_key" ON "ServiceBookingPayment"("bookingId", "type");
CREATE INDEX "ServiceBookingPayment_bookingId_status_idx" ON "ServiceBookingPayment"("bookingId", "status");