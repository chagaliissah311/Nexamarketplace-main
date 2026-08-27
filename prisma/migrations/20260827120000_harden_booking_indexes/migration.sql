CREATE INDEX IF NOT EXISTS "BookingSlot_productId_status_startDate_endDate_idx"
ON "BookingSlot"("productId", "status", "startDate", "endDate");

CREATE INDEX IF NOT EXISTS "BookingSlot_buyerId_createdAt_idx"
ON "BookingSlot"("buyerId", "createdAt");
