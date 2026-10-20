-- Keep pending payment reviews blocking while operators investigate a payment.
ALTER TABLE "StayBooking"
  ADD COLUMN "paymentReviewRequired" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "StayBooking_status_holdExpiresAt_idx"
  ON "StayBooking"("status", "holdExpiresAt");

CREATE TYPE "StayPaymentProvider" AS ENUM ('MPESA', 'PESAPAL');
CREATE TYPE "StayPaymentAttemptStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'REVIEW');

CREATE TABLE "StayPaymentAttempt" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "provider" "StayPaymentProvider" NOT NULL,
  "reference" TEXT NOT NULL,
  "providerReference" TEXT,
  "status" "StayPaymentAttemptStatus" NOT NULL DEFAULT 'INITIATED',
  "verifiedAmount" DECIMAL(10,2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "lastCheckedAt" TIMESTAMP(3),
  CONSTRAINT "StayPaymentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UnmatchedPayment" (
  "id" TEXT NOT NULL,
  "provider" "StayPaymentProvider" NOT NULL,
  "providerReference" TEXT NOT NULL,
  "merchantRequestId" TEXT,
  "resultCode" TEXT,
  "callbackAmount" DECIMAL(10,2),
  "callbackReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "matchedAt" TIMESTAMP(3),
  "attemptId" TEXT,
  CONSTRAINT "UnmatchedPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StayPaymentAttempt_reference_key" ON "StayPaymentAttempt"("reference");
CREATE UNIQUE INDEX "StayPaymentAttempt_providerReference_key" ON "StayPaymentAttempt"("providerReference");
CREATE INDEX "StayPaymentAttempt_status_createdAt_idx" ON "StayPaymentAttempt"("status", "createdAt");
CREATE INDEX "StayPaymentAttempt_bookingId_createdAt_idx" ON "StayPaymentAttempt"("bookingId", "createdAt");
CREATE UNIQUE INDEX "UnmatchedPayment_provider_providerReference_key" ON "UnmatchedPayment"("provider", "providerReference");
CREATE INDEX "UnmatchedPayment_matchedAt_callbackReceivedAt_idx" ON "UnmatchedPayment"("matchedAt", "callbackReceivedAt");

ALTER TABLE "StayPaymentAttempt"
  ADD CONSTRAINT "StayPaymentAttempt_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "StayBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnmatchedPayment"
  ADD CONSTRAINT "UnmatchedPayment_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "StayPaymentAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Both write paths take the same unit-row lock before checking the other table.
-- This serializes a block insert against a booking insert, closing the cross-table race.
CREATE FUNCTION "guard_stay_booking_against_blocks"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" IN ('PENDING', 'CONFIRMED') THEN
    PERFORM 1 FROM "AccommodationUnit" WHERE "id" = NEW."unitId" FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM "AvailabilityBlock" b
      WHERE b."unitId" = NEW."unitId"
        AND daterange(b."checkIn", b."checkOut", '[)') && daterange(NEW."checkIn", NEW."checkOut", '[)')
    ) THEN
      RAISE EXCEPTION 'stay booking overlaps an availability block'
        USING ERRCODE = '23P01', CONSTRAINT = 'StayBooking_no_block_overlap';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "guard_availability_block_against_stays"() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "AccommodationUnit" WHERE "id" = NEW."unitId" FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM "StayBooking" b
    WHERE b."unitId" = NEW."unitId"
      AND b."status" IN ('PENDING', 'CONFIRMED')
      AND daterange(b."checkIn", b."checkOut", '[)') && daterange(NEW."checkIn", NEW."checkOut", '[)')
  ) THEN
    RAISE EXCEPTION 'availability block overlaps an active stay booking'
      USING ERRCODE = '23P01', CONSTRAINT = 'AvailabilityBlock_no_active_stay_overlap';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StayBooking_block_guard"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut", "status" ON "StayBooking"
  FOR EACH ROW EXECUTE FUNCTION "guard_stay_booking_against_blocks"();
CREATE TRIGGER "AvailabilityBlock_booking_guard"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut" ON "AvailabilityBlock"
  FOR EACH ROW EXECUTE FUNCTION "guard_availability_block_against_stays"();
