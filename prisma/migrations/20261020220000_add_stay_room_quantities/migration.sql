-- Safe defaults preserve the existing one-reservation-per-unit behavior.
ALTER TABLE "AccommodationUnit" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "StayBooking" ADD COLUMN "rooms" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "AvailabilityBlock" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "AccommodationUnit" ADD CONSTRAINT "AccommodationUnit_quantity_check" CHECK ("quantity" >= 1);
ALTER TABLE "StayBooking" ADD CONSTRAINT "StayBooking_rooms_check" CHECK ("rooms" >= 1);
ALTER TABLE "AvailabilityBlock" ADD CONSTRAINT "AvailabilityBlock_quantity_check" CHECK ("quantity" >= 1);

-- The earlier exclusion rule encoded quantity=1. Replace it with locked,
-- capacity-aware checks on every affected active booking or block write.
ALTER TABLE "StayBooking" DROP CONSTRAINT "StayBooking_no_active_overlap";
DROP TRIGGER "StayBooking_block_guard" ON "StayBooking";
DROP TRIGGER "AvailabilityBlock_booking_guard" ON "AvailabilityBlock";
DROP FUNCTION "guard_stay_booking_against_blocks"();
DROP FUNCTION "guard_availability_block_against_stays"();

CREATE FUNCTION "guard_stay_booking_capacity"() RETURNS trigger AS $$
DECLARE
  capacity INTEGER;
  night DATE;
  allocated INTEGER;
BEGIN
  IF NEW."status" NOT IN ('PENDING', 'CONFIRMED') THEN RETURN NEW; END IF;
  SELECT "quantity" INTO capacity FROM "AccommodationUnit" WHERE "id" = NEW."unitId" FOR UPDATE;
  IF capacity IS NULL THEN RAISE EXCEPTION 'stay unit not found'; END IF;
  FOR night IN SELECT d::date FROM generate_series(NEW."checkIn", NEW."checkOut" - 1, interval '1 day') AS d LOOP
    SELECT COALESCE(SUM(b."rooms"), 0) INTO allocated
      FROM "StayBooking" b
      WHERE b."unitId" = NEW."unitId" AND b."id" <> NEW."id"
        AND b."status" IN ('PENDING', 'CONFIRMED') AND b."checkIn" <= night AND b."checkOut" > night;
    allocated := allocated + NEW."rooms";
    SELECT allocated + COALESCE(SUM(ab."quantity"), 0) INTO allocated
      FROM "AvailabilityBlock" ab
      WHERE ab."unitId" = NEW."unitId" AND ab."checkIn" <= night AND ab."checkOut" > night;
    IF allocated > capacity THEN
      RAISE EXCEPTION 'stay room capacity exceeded' USING ERRCODE = '23P01', CONSTRAINT = 'StayBooking_room_capacity';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "guard_availability_block_capacity"() RETURNS trigger AS $$
DECLARE
  capacity INTEGER;
  night DATE;
  allocated INTEGER;
BEGIN
  SELECT "quantity" INTO capacity FROM "AccommodationUnit" WHERE "id" = NEW."unitId" FOR UPDATE;
  IF capacity IS NULL THEN RAISE EXCEPTION 'stay unit not found'; END IF;
  FOR night IN SELECT d::date FROM generate_series(NEW."checkIn", NEW."checkOut" - 1, interval '1 day') AS d LOOP
    SELECT COALESCE(SUM(b."rooms"), 0) INTO allocated
      FROM "StayBooking" b
      WHERE b."unitId" = NEW."unitId" AND b."status" IN ('PENDING', 'CONFIRMED')
        AND b."checkIn" <= night AND b."checkOut" > night;
    SELECT allocated + COALESCE(SUM(ab."quantity"), 0) INTO allocated
      FROM "AvailabilityBlock" ab
      WHERE ab."unitId" = NEW."unitId" AND ab."id" <> NEW."id"
        AND ab."checkIn" <= night AND ab."checkOut" > night;
    allocated := allocated + NEW."quantity";
    IF allocated > capacity THEN
      RAISE EXCEPTION 'stay room capacity exceeded' USING ERRCODE = '23P01', CONSTRAINT = 'AvailabilityBlock_room_capacity';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StayBooking_capacity_guard"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut", "rooms", "status" ON "StayBooking"
  FOR EACH ROW EXECUTE FUNCTION "guard_stay_booking_capacity"();
CREATE TRIGGER "AvailabilityBlock_capacity_guard"
  BEFORE INSERT OR UPDATE OF "unitId", "checkIn", "checkOut", "quantity" ON "AvailabilityBlock"
  FOR EACH ROW EXECUTE FUNCTION "guard_availability_block_capacity"();

-- Prevent a host or direct database writer from reducing inventory below
-- already-booked or blocked room counts.
CREATE FUNCTION "guard_accommodation_unit_quantity"() RETURNS trigger AS $$
DECLARE
  night DATE;
  allocated INTEGER;
BEGIN
  IF NEW."quantity" >= OLD."quantity" THEN RETURN NEW; END IF;
  FOR night IN
    SELECT DISTINCT dates.day::date
    FROM (
      SELECT b."checkIn" AS first_day, b."checkOut" AS last_day
        FROM "StayBooking" b WHERE b."unitId" = NEW."id" AND b."status" IN ('PENDING', 'CONFIRMED')
      UNION ALL
      SELECT ab."checkIn", ab."checkOut" FROM "AvailabilityBlock" ab WHERE ab."unitId" = NEW."id"
    ) ranges
    CROSS JOIN LATERAL generate_series(ranges.first_day, ranges.last_day - 1, interval '1 day') dates(day)
  LOOP
    SELECT COALESCE((SELECT SUM(b."rooms") FROM "StayBooking" b
      WHERE b."unitId" = NEW."id" AND b."status" IN ('PENDING', 'CONFIRMED')
        AND b."checkIn" <= night AND b."checkOut" > night), 0)
      + COALESCE((SELECT SUM(ab."quantity") FROM "AvailabilityBlock" ab
      WHERE ab."unitId" = NEW."id" AND ab."checkIn" <= night AND ab."checkOut" > night), 0)
      INTO allocated;
    IF allocated > NEW."quantity" THEN
      RAISE EXCEPTION 'cannot lower room quantity below existing allocations'
        USING ERRCODE = '23P01', CONSTRAINT = 'AccommodationUnit_allocated_capacity';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AccommodationUnit_quantity_guard"
  BEFORE UPDATE OF "quantity" ON "AccommodationUnit"
  FOR EACH ROW EXECUTE FUNCTION "guard_accommodation_unit_quantity"();
