ALTER TYPE "ServiceBookingPaymentStatus" ADD VALUE 'REFUNDED';
CREATE TYPE "ServiceBookingPaymentResolution" AS ENUM ('CREDIT_SELLER', 'REFUND_CONFIRMED');

CREATE TABLE "ServiceBookingPaymentReview" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "action" "ServiceBookingPaymentResolution" NOT NULL,
  "note" TEXT NOT NULL,
  "refundReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ServiceBookingPaymentReview_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceBookingPaymentReview_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ServiceBookingPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ServiceBookingPaymentReview_paymentId_key" ON "ServiceBookingPaymentReview"("paymentId");
CREATE UNIQUE INDEX "ServiceBookingPaymentReview_refundReference_key" ON "ServiceBookingPaymentReview"("refundReference");
CREATE INDEX "ServiceBookingPaymentReview_adminId_createdAt_idx" ON "ServiceBookingPaymentReview"("adminId", "createdAt");