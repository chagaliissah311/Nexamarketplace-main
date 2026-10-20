ALTER TABLE "Product"
  ADD COLUMN "availabilityReminderSentAt" TIMESTAMP(3),
  ADD COLUMN "availabilityUnconfirmed" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Product_category_availabilityUpdatedAt_idx"
  ON "Product"("category", "availabilityUpdatedAt");

CREATE TABLE "RentalAvailabilityWatch" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notifiedAt" TIMESTAMP(3),
  CONSTRAINT "RentalAvailabilityWatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RentalAvailabilityWatch_userId_productId_key"
  ON "RentalAvailabilityWatch"("userId", "productId");
CREATE INDEX "RentalAvailabilityWatch_productId_notifiedAt_idx"
  ON "RentalAvailabilityWatch"("productId", "notifiedAt");
ALTER TABLE "RentalAvailabilityWatch"
  ADD CONSTRAINT "RentalAvailabilityWatch_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "RentalAvailabilityWatch_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
