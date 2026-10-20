-- Existing stay rates could allow up to 365 nights; clamp limits
-- that are no longer representable by the service's 90-night maximum.
UPDATE "RatePlan"
SET "minNights" = LEAST("minNights", 90),
    "maxNights" = CASE WHEN "maxNights" > 90 THEN 90 ELSE "maxNights" END
WHERE "minNights" > 90 OR "maxNights" > 90;

CREATE FUNCTION "enforce_stay_date_range_limit"() RETURNS trigger AS $$
BEGIN
  IF TG_TABLE_NAME = 'StayBooking'
      AND (to_jsonb(NEW)->>'status') NOT IN ('PENDING', 'CONFIRMED') THEN
    RETURN NEW;
  END IF;
  IF NEW."checkOut" <= NEW."checkIn" THEN
    RAISE EXCEPTION 'stay check-out must be after check-in'
      USING ERRCODE = '22023';
  END IF;
  IF NEW."checkOut" - NEW."checkIn" > 90 THEN
    RAISE EXCEPTION 'stay cannot exceed 90 nights'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- These guards sort before the capacity triggers so invalid ranges never enter their per-night loops.
CREATE TRIGGER "00_StayBooking_date_range_limit"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut", "rooms", "status" ON "StayBooking"
  FOR EACH ROW EXECUTE FUNCTION "enforce_stay_date_range_limit"();
CREATE TRIGGER "00_AvailabilityBlock_date_range_limit"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut", "quantity" ON "AvailabilityBlock"
  FOR EACH ROW EXECUTE FUNCTION "enforce_stay_date_range_limit"();

CREATE FUNCTION "guard_stay_allocation_range_before_quantity_reduction"() RETURNS trigger AS $$
BEGIN
  IF NEW."quantity" >= OLD."quantity" THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM "StayBooking" b
    WHERE b."unitId" = NEW."id" AND b."status" IN ('PENDING', 'CONFIRMED')
      AND b."checkOut" - b."checkIn" > 90
    UNION ALL
    SELECT 1 FROM "AvailabilityBlock" ab
    WHERE ab."unitId" = NEW."id" AND ab."checkOut" - ab."checkIn" > 90
  ) THEN
    RAISE EXCEPTION 'cannot reduce room quantity while an allocation exceeds 90 nights'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "00_AccommodationUnit_allocation_range_limit"
  BEFORE UPDATE OF "quantity" ON "AccommodationUnit"
  FOR EACH ROW EXECUTE FUNCTION "guard_stay_allocation_range_before_quantity_reduction"();

CREATE FUNCTION "enforce_rate_plan_stay_length_limit"() RETURNS trigger AS $$
BEGIN
  IF NEW."minNights" > 90 OR (NEW."maxNights" IS NOT NULL AND NEW."maxNights" > 90) THEN
    RAISE EXCEPTION 'rate plan stay limits cannot exceed 90 nights'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "RatePlan_stay_length_limit"
  BEFORE INSERT OR UPDATE OF "minNights", "maxNights" ON "RatePlan"
  FOR EACH ROW EXECUTE FUNCTION "enforce_rate_plan_stay_length_limit"();
