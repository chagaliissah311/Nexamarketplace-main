-- Add landlord-managed long-term inventory without inferring counts for existing listings.
ALTER TABLE "Product"
  ADD COLUMN "totalUnits" INTEGER,
  ADD COLUMN "availableUnits" INTEGER,
  ADD COLUMN "availabilityUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "availabilityPaused" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Product"
  ADD CONSTRAINT "Product_rental_unit_counts_check"
  CHECK (
    ("totalUnits" IS NULL AND "availableUnits" IS NULL)
    OR (
      "totalUnits" IS NOT NULL
      AND "totalUnits" > 0
      AND "availableUnits" IS NOT NULL
      AND "availableUnits" >= 0
      AND "availableUnits" <= "totalUnits"
    )
  );

CREATE INDEX "Product_category_isAvailable_availabilityPaused_createdAt_idx"
  ON "Product"("category", "isAvailable", "availabilityPaused", "createdAt");
