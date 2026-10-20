CREATE TYPE "AccommodationType" AS ENUM ('LONG_TERM', 'SHORT_STAY', 'HOTEL');
CREATE TYPE "CancellationPolicy" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT');
CREATE TYPE "StayBookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED');

CREATE TABLE "Accommodation" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "type" "AccommodationType" NOT NULL DEFAULT 'SHORT_STAY',
    "checkInTime" TEXT,
    "checkOutTime" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Nairobi',
    "cancellationPolicy" "CancellationPolicy" NOT NULL DEFAULT 'FLEXIBLE',
    "maxGuests" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Accommodation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Accommodation_maxGuests_check" CHECK ("maxGuests" > 0)
);

CREATE TABLE "AccommodationUnit" (
    "id" TEXT NOT NULL,
    "accommodationId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Entire place',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccommodationUnit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RatePlan" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "nightlyPrice" DECIMAL(10,2) NOT NULL,
    "cleaningFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "minNights" INTEGER NOT NULL DEFAULT 1,
    "maxNights" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'KES',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RatePlan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RatePlan_nightlyPrice_check" CHECK ("nightlyPrice" >= 0),
    CONSTRAINT "RatePlan_cleaningFee_check" CHECK ("cleaningFee" >= 0),
    CONSTRAINT "RatePlan_minNights_check" CHECK ("minNights" > 0),
    CONSTRAINT "RatePlan_maxNights_check" CHECK ("maxNights" IS NULL OR "maxNights" >= "minNights"),
    CONSTRAINT "RatePlan_currency_check" CHECK ("currency" = 'KES')
);

CREATE TABLE "StayBooking" (
    "id" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "checkIn" DATE NOT NULL,
    "checkOut" DATE NOT NULL,
    "guests" INTEGER NOT NULL,
    "status" "StayBookingStatus" NOT NULL DEFAULT 'PENDING',
    "nights" INTEGER NOT NULL,
    "nightlyPriceSnapshot" DECIMAL(10,2) NOT NULL,
    "cleaningFeeSnapshot" DECIMAL(10,2) NOT NULL,
    "totalPriceSnapshot" DECIMAL(10,2) NOT NULL,
    "cancellationPolicySnapshot" "CancellationPolicy" NOT NULL DEFAULT 'FLEXIBLE',
    "currency" TEXT NOT NULL DEFAULT 'KES',
    "paymentReference" TEXT,
    "holdExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StayBooking_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StayBooking_dates_check" CHECK ("checkIn" < "checkOut"),
    CONSTRAINT "StayBooking_guests_check" CHECK ("guests" > 0),
    CONSTRAINT "StayBooking_nights_check" CHECK ("nights" > 0),
    CONSTRAINT "StayBooking_price_snapshots_check" CHECK (
      "nightlyPriceSnapshot" >= 0 AND "cleaningFeeSnapshot" >= 0 AND "totalPriceSnapshot" >= 0
    ),
    CONSTRAINT "StayBooking_currency_check" CHECK ("currency" = 'KES')
);

CREATE TABLE "AvailabilityBlock" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "checkIn" DATE NOT NULL,
    "checkOut" DATE NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AvailabilityBlock_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AvailabilityBlock_dates_check" CHECK ("checkIn" < "checkOut")
);

CREATE UNIQUE INDEX "Accommodation_productId_key" ON "Accommodation"("productId");
CREATE INDEX "Accommodation_type_idx" ON "Accommodation"("type");
CREATE INDEX "AccommodationUnit_accommodationId_isActive_idx" ON "AccommodationUnit"("accommodationId", "isActive");
CREATE UNIQUE INDEX "RatePlan_unitId_key" ON "RatePlan"("unitId");
CREATE INDEX "StayBooking_unitId_status_checkIn_checkOut_idx" ON "StayBooking"("unitId", "status", "checkIn", "checkOut");
CREATE INDEX "StayBooking_guestId_status_createdAt_idx" ON "StayBooking"("guestId", "status", "createdAt");
CREATE INDEX "AvailabilityBlock_unitId_checkIn_checkOut_idx" ON "AvailabilityBlock"("unitId", "checkIn", "checkOut");

ALTER TABLE "Accommodation" ADD CONSTRAINT "Accommodation_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccommodationUnit" ADD CONSTRAINT "AccommodationUnit_accommodationId_fkey"
  FOREIGN KEY ("accommodationId") REFERENCES "Accommodation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RatePlan" ADD CONSTRAINT "RatePlan_unitId_fkey"
  FOREIGN KEY ("unitId") REFERENCES "AccommodationUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StayBooking" ADD CONSTRAINT "StayBooking_guestId_fkey"
  FOREIGN KEY ("guestId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StayBooking" ADD CONSTRAINT "StayBooking_unitId_fkey"
  FOREIGN KEY ("unitId") REFERENCES "AccommodationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AvailabilityBlock" ADD CONSTRAINT "AvailabilityBlock_unitId_fkey"
  FOREIGN KEY ("unitId") REFERENCES "AccommodationUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Half-open date ranges make check-out on a date compatible with check-in that same day.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "StayBooking" ADD CONSTRAINT "StayBooking_no_active_overlap"
  EXCLUDE USING gist (
    "unitId" WITH =,
    daterange("checkIn", "checkOut", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED'));
