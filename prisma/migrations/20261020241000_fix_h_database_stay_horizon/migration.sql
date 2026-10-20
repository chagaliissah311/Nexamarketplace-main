CREATE OR REPLACE FUNCTION "enforce_stay_date_range_limit"() RETURNS trigger AS $$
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
  IF NEW."checkIn" > CURRENT_DATE + INTERVAL '2 years'
      OR NEW."checkOut" > CURRENT_DATE + INTERVAL '2 years' THEN
    RAISE EXCEPTION 'stay dates cannot be more than two years in the future'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
