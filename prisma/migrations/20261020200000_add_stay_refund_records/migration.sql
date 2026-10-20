CREATE TYPE "StayRefundStatus" AS ENUM ('REQUIRED', 'PENDING', 'COMPLETED', 'FAILED', 'MANUAL');

ALTER TABLE "StayPaymentAttempt" ADD COLUMN "paymentDestination" TEXT;

CREATE TABLE "RefundRecord" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "StayRefundStatus" NOT NULL DEFAULT 'REQUIRED',
    "providerReference" TEXT,
    "reason" TEXT NOT NULL,
    "adminNote" TEXT,
    "processedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    CONSTRAINT "RefundRecord_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "RefundRecord"
ADD CONSTRAINT "RefundRecord_amount_positive" CHECK ("amount" > 0);

CREATE UNIQUE INDEX "RefundRecord_bookingId_key" ON "RefundRecord"("bookingId");
CREATE INDEX "RefundRecord_status_createdAt_idx" ON "RefundRecord"("status", "createdAt");

ALTER TABLE "RefundRecord"
ADD CONSTRAINT "RefundRecord_bookingId_fkey"
FOREIGN KEY ("bookingId") REFERENCES "StayBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
