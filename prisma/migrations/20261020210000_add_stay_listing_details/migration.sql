ALTER TABLE "Accommodation"
  ADD COLUMN "beds" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "amenities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "houseRules" TEXT;

ALTER TABLE "Accommodation"
  ADD CONSTRAINT "Accommodation_beds_positive" CHECK ("beds" > 0);

CREATE INDEX "Accommodation_amenities_idx" ON "Accommodation" USING GIN ("amenities");
CREATE INDEX "RatePlan_nightlyPrice_idx" ON "RatePlan" ("nightlyPrice");
