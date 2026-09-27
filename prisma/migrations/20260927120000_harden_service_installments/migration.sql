ALTER TABLE "ServiceBooking" ADD COLUMN "workAcceptedAt" TIMESTAMP(3);
ALTER TABLE "ServiceBookingPayment" ADD COLUMN "providerReference" TEXT;
ALTER TYPE "ServiceBookingPaymentStatus" ADD VALUE 'REQUIRES_REVIEW';

-- Retain failed attempts and their references instead of overwriting payment history.
DROP INDEX "ServiceBookingPayment_bookingId_type_key";
CREATE INDEX "ServiceBookingPayment_bookingId_type_createdAt_idx" ON "ServiceBookingPayment"("bookingId", "type", "createdAt");
CREATE UNIQUE INDEX "ServiceBookingPayment_providerReference_key" ON "ServiceBookingPayment"("providerReference");
CREATE UNIQUE INDEX "ServiceBookingPayment_providerReceipt_key" ON "ServiceBookingPayment"("providerReceipt");
CREATE UNIQUE INDEX "ServiceBookingPayment_one_processing" ON "ServiceBookingPayment"("bookingId", "type") WHERE "status" = 'PROCESSING';
CREATE UNIQUE INDEX "ServiceBookingPayment_one_completed" ON "ServiceBookingPayment"("bookingId", "type") WHERE "status" = 'COMPLETED';
ALTER TABLE "ServiceBookingPayment" ADD CONSTRAINT "ServiceBookingPayment_positive_amount" CHECK ("amount" >= 10 AND "amount" = trunc("amount"));
