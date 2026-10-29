CREATE TABLE "GuestCheckout" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuestCheckout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GuestCheckout_requestId_key" ON "GuestCheckout"("requestId");
CREATE UNIQUE INDEX "GuestCheckout_tokenHash_key" ON "GuestCheckout"("tokenHash");
CREATE INDEX "GuestCheckout_expiresAt_idx" ON "GuestCheckout"("expiresAt");

ALTER TABLE "Order"
    ALTER COLUMN "userId" DROP NOT NULL,
    ADD COLUMN "guestCheckoutId" TEXT;

CREATE INDEX "Order_guestCheckoutId_idx" ON "Order"("guestCheckoutId");
ALTER TABLE "Order"
    ADD CONSTRAINT "Order_guestCheckoutId_fkey"
    FOREIGN KEY ("guestCheckoutId") REFERENCES "GuestCheckout"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Refund"
    ALTER COLUMN "userId" DROP NOT NULL;

ALTER TABLE "EventWaitlistEntry"
    ALTER COLUMN "userId" DROP NOT NULL;
