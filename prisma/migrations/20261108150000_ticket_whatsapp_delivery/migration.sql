ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ticketWhatsappMessageId" TEXT,
  ADD COLUMN IF NOT EXISTS "ticketWhatsappStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "ticketWhatsappStatusUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ticketEmailFallbackSentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ticketEmailFallbackClaimedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ticketDeliveryRequestedAt" TIMESTAMP(3);

ALTER TABLE "GuestCheckout"
  ADD COLUMN IF NOT EXISTS "additionalTokenHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE UNIQUE INDEX IF NOT EXISTS "Order_ticketWhatsappMessageId_key"
  ON "Order"("ticketWhatsappMessageId");

CREATE INDEX IF NOT EXISTS "Order_ticketWhatsappFallback_idx"
  ON "Order"("whatsappOptIn", "ticketWhatsappStatus", "ticketWhatsappStatusUpdatedAt");

CREATE INDEX IF NOT EXISTS "Order_ticketDeliveryRequestedAt_idx"
  ON "Order"("ticketDeliveryRequestedAt");
